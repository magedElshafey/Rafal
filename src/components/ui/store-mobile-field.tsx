import { PhoneInputField, type PhoneInputFieldProps } from "./input";
import { NativeSelect } from "./native-select";
import { useContext } from "react";
import { useLocale } from "next-intl";
import { CountryFlag } from "./country-flag";
import { StoreDirectoryContext } from "@/components/providers/store-directory-provider";
import { normalizeStoreMobile } from "@/lib/phone/store-mobile";
import { getStoreRoute, type CountryCode } from "@/i18n/routing";

type Props = Omit<PhoneInputFieldProps, "countryCode" | "countryFlag"> & {
  country?: CountryCode;
  countries?: readonly { code: CountryCode; label: string }[];
  onCountryChange?: (country: CountryCode) => void;
  countryLabel?: string;
};

export function StoreMobileField({ country, countries, onCountryChange, countryLabel, ...props }: Props) {
  const phone = String(props.value ?? "");
  const stores = useContext(StoreDirectoryContext);
  const route = getStoreRoute(useLocale());
  const explicit = phone.replace(/^00/, "+");
  const selected = stores.find(store => store.code === (country ?? route.country));
  const matched = props.readOnly || countries ? stores.find(store => explicit.startsWith(store.dialCode)) : undefined;
  const code = matched?.code ?? selected?.code ?? route.country;
  const dialCode = matched?.dialCode ?? selected?.dialCode ?? (code === "SA" ? "+966" : "");
  const unknownIdentity = props.readOnly && explicit.startsWith("+") && (!dialCode || !explicit.startsWith(dialCode));
  const knownPrefix = explicit.startsWith(dialCode) && dialCode !== "";
  const value = props.readOnly ? normalizeStoreMobile(String(props.value ?? "")) : null;
  const displayed = value ?? String(props.value ?? "");
  return <PhoneInputField {...props}
    value={knownPrefix ? displayed.replace(/^00/, "+").slice(dialCode.length) : displayed}
    onChange={props.onChange ? event => {
      const raw = event.target.value;
      const phone = !raw || /^(?:\+|00)/.test(raw) ? raw : dialCode + (code === "SA" || code === "AE" ? raw.replace(/^0/, "") : raw);
      props.onChange?.({ ...event, target: { ...event.target, value: phone } });
    } : undefined}
    autoComplete={props.readOnly ? "tel" : "tel-national"}
    countryCode={unknownIdentity ? "" : dialCode}
    countryFlag={unknownIdentity ? null : <CountryFlag country={code} />}
    countryControl={!props.readOnly && countries && countries.length > 1 && onCountryChange ? <NativeSelect
      aria-label={countryLabel} value={code} disabled={props.disabled}
      className="w-28 border-0 ps-2 pe-6 shadow-none"
      onChange={(event) => {
        const next = countries.find(({ code }) => code === event.target.value);
        if (next) onCountryChange(next.code);
      }}>
      {countries.map(({ code, label }) => <option key={code} value={code}>{label} {stores.find(store => store.code === code)?.dialCode}</option>)}
    </NativeSelect> : undefined}
  />;
}
