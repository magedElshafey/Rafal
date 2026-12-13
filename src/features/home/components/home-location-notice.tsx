"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations, type Locale } from "next-intl";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { InfoNotice } from "@/components/ui/info-notice";
import { MapPinIcon } from "@/components/ui/icons";
import { getPickerCities } from "@/features/location/actions/store-preference";
import { getStoreRoute } from "@/i18n/routing";

export function HomeLocationNotice({ locale, directoryEnabled }: { locale: Locale; directoryEnabled: boolean }) {
  const t = useTranslations("Home.locationNotice");
  const store = useTranslations("Common.storePicker");
  const { country, language } = getStoreRoute(locale);
  const cities = useQuery({
    queryKey: ["location", "store-cities", country, language],
    queryFn: () => getPickerCities(country, language),
    enabled: directoryEnabled,
    retry: false,
  });
  if (directoryEnabled && cities.isPending) return null;
  const failed = directoryEnabled && cities.isError;
  const empty = directoryEnabled && cities.data?.length === 0;
  return (
    <Container>
      <InfoNotice
        title={failed || empty ? store("deliveryLocations") : t("title")}
        icon={<MapPinIcon size={20} />}
        description={failed ? <>
          {store("directoryError")}{" "}
          <Button variant="outline" disabled={cities.isFetching} onClick={() => void cities.refetch()}>{store("retry")}</Button>
        </> : empty ? store("noDeliveryCities") : t("description")}
      />
    </Container>
  );
}
