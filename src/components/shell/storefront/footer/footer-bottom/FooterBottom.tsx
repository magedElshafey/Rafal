import { Container } from "@/components/ui/container";
import { AppImage } from "@/components/ui/app-image";
import type { PublicSettings } from "@/features/settings/types/public-settings.types";
import type { ReactNode } from "react";

interface FooterBottomProps {
  copyright: string;
  paymentMethods: string;
  paymentLogos: ReactNode;
  settings?: PublicSettings | null;
  registrationLabel: string;
  vatLabel: string;
  verificationLabel: string;
}

export default function FooterBottom({
  copyright,
  paymentMethods,
  paymentLogos,
  settings,
  registrationLabel,
  vatLabel,
  verificationLabel,
}: FooterBottomProps) {
  return (
    <div className="border-t border-gray-800">
      <Container className="flex flex-col gap-2 py-4 type-body-sm text-gray-400 md:flex-row md:items-center md:justify-between xl:px-[var(--footer-desktop-padding-inline)]">
        {paymentMethods && <div className="space-y-2"><p>{paymentMethods}</p>{paymentLogos}</div>}
        {(settings?.commercialRegistrationNumber || settings?.vatRegistrationNumber || settings?.businessCenterUrl) &&
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {settings.commercialRegistrationNumber && <p>{registrationLabel}: <bdi>{settings.commercialRegistrationNumber}</bdi></p>}
            {settings.vatRegistrationNumber && <p>{vatLabel}: <bdi>{settings.vatRegistrationNumber}</bdi></p>}
            {settings.businessCenterUrl && <a href={settings.businessCenterUrl} target="_blank" rel="noopener noreferrer" aria-label={verificationLabel} className="underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2">
              {settings.businessCenterBadgeUrl ? <AppImage src={settings.businessCenterBadgeUrl} alt={verificationLabel} unoptimized aspectRatio="3 / 1" frameClassName="w-24 bg-transparent" fit="contain" sizes="96px" /> : verificationLabel}
            </a>}
          </div>}
        <p>{copyright}</p>
      </Container>
    </div>
  );
}
