import { PhoneInputField, type PhoneInputFieldProps } from "./input";
import { NativeSelect } from "./native-select";
import { SaudiFlagIcon } from "./icons";
import { mobileCallingCodes, mobileCountry, normalizeStoreMobile } from "@/lib/phone/store-mobile";
import type { CountryCode } from "@/i18n/routing";

type Props = Omit<PhoneInputFieldProps, "countryCode" | "countryFlag"> & {
  country?: CountryCode;
  countries?: readonly { code: CountryCode; label: string }[];
  onCountryChange?: (country: CountryCode) => void;
  countryLabel?: string;
};

export function StoreMobileField({ country, countries, onCountryChange, countryLabel, ...props }: Props) {
  const phone = String(props.value ?? "");
  const code = mobileCountry(phone, country ?? "SA");
  const value = props.readOnly ? normalizeStoreMobile(String(props.value ?? "")) : null;
  const displayed = value ?? String(props.value ?? "");
  return <PhoneInputField {...props}
    value={displayed.replace(/^(?:\+|00)(?:966|971)/, "")}
    onChange={props.onChange ? event => {
      const raw = event.target.value;
      const phone = normalizeStoreMobile(raw, code) ?? (!raw || /^(?:\+|00)/.test(raw) ? raw : `${mobileCallingCodes[code]}${raw.replace(/^0/, "")}`);
      props.onChange?.({ ...event, target: { ...event.target, value: phone } });
    } : undefined}
    autoComplete={props.readOnly ? "tel" : "tel-national"}
    countryCode={mobileCallingCodes[code]}
    countryFlag={code === "SA" ? <SaudiFlagIcon className="size-full" /> : <svg aria-hidden="true" viewBox="0 0 24 16" className="size-full"><path fill="#00732f" d="M0 0h24v16H0z" /><path fill="#fff" d="M0 5h24v6H0z" /><path fill="#000" d="M0 11h24v5H0z" /><path fill="#f00" d="M0 0h6v16H0z" /></svg>}
    countryControl={!props.readOnly && countries && countries.length > 1 && onCountryChange ? <NativeSelect
      aria-label={countryLabel} value={code} disabled={props.disabled}
      className="w-28 border-0 ps-2 pe-6 shadow-none"
      onChange={(event) => {
        const next = countries.find(({ code }) => code === event.target.value);
        if (next) onCountryChange(next.code);
      }}>
      {countries.map(({ code, label }) => <option key={code} value={code}>{label} {mobileCallingCodes[code]}</option>)}
    </NativeSelect> : undefined}
  />;
}
