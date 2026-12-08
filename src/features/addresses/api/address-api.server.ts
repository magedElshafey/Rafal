import "server-only";

import type { Locale } from "next-intl";
import { getStoreRoute } from "@/i18n/routing";
import { AddressContractError } from "./parse-address-dto";
import type { AddressDto } from "./address-dto";

function assertCountry(address: AddressDto, locale: Locale) {
  if ((process.env.RAFAL_MULTI_COUNTRY === "1" || address.country_code !== undefined) &&
    address.country_code !== getStoreRoute(locale).country) throw new AddressContractError("country_code", "the current country");
}

import {
  parseAddressListResponse,
  parseAddressResponse,
  parseDeleteAddressResponse,
} from "@/features/addresses/api/parse-address-dto";
import type {
  CreateAddressDto,
  UpdateAddressDto,
} from "@/features/addresses/api/address-dto";
import {
  mapCreateAddressInput,
  mapUpdateAddressInput,
} from "@/features/addresses/api/address-mapper";
import {
  ADDRESS_PAGE_SIZE,
  type CreateAddressInput,
  type UpdateAddressInput,
} from "@/features/addresses/types/address.types";
import { serverApi } from "@/lib/api/server-api";

function authHeaders(locale: Locale, accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Accept-Language": locale,
  };
}

export async function getAddressPageDto(
  locale: Locale,
  accessToken: string,
  page: number,
) {
  const payload = await serverApi.request<unknown>({ locale,
    path: "/addresses",
    headers: authHeaders(locale, accessToken),
    query: { page, per_page: ADDRESS_PAGE_SIZE },
  });
  const response = parseAddressListResponse(payload);
  response.data.forEach(address => assertCountry(address, locale));
  return response;
}

export async function createAddressDto(
  locale: Locale,
  accessToken: string,
  input: CreateAddressInput,
) {
  const payload = await serverApi.request<unknown, CreateAddressDto>({ locale,
    path: "/addresses",
    method: "POST",
    headers: authHeaders(locale, accessToken),
    body: { ...mapCreateAddressInput(input), ...(process.env.RAFAL_MULTI_COUNTRY === "1" ? { country_code: getStoreRoute(locale).country } : {}) },
  });
  const response = parseAddressResponse(payload);
  assertCountry(response.data, locale);
  return response;
}

export async function updateAddressDto(
  locale: Locale,
  accessToken: string,
  addressId: number,
  input: UpdateAddressInput,
) {
  const payload = await serverApi.request<unknown, UpdateAddressDto>({ locale,
    path: `/addresses/${addressId}`,
    method: "PUT",
    headers: authHeaders(locale, accessToken),
    body: { ...mapUpdateAddressInput(input), ...(process.env.RAFAL_MULTI_COUNTRY === "1" ? { country_code: getStoreRoute(locale).country } : {}) },
  });
  const response = parseAddressResponse(payload);
  assertCountry(response.data, locale);
  return response;
}

export async function deleteAddressDto(
  locale: Locale,
  accessToken: string,
  addressId: number,
) {
  const payload = await serverApi.request<unknown>({ locale,
    path: `/addresses/${addressId}`,
    method: "DELETE",
    headers: authHeaders(locale, accessToken),
  });
  return parseDeleteAddressResponse(payload);
}
