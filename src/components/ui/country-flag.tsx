import { SaudiFlagIcon } from "./icons";

export function CountryFlag({ country }: { country: string }) {
  if (country === "SA") return <SaudiFlagIcon aria-hidden="true" className="h-4 w-6 shrink-0" />;
  const flag = Array.from(country, letter => String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65)).join("");
  return <span aria-hidden="true" className="inline-flex w-6 shrink-0 justify-center">{flag}</span>;
}
