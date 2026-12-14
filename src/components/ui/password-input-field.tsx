"use client";

import { forwardRef, useState } from "react";
import { EyeSlashIcon } from "@phosphor-icons/react/dist/ssr/EyeSlash";

import { EyeIcon } from "@/components/ui/icons";
import { InputField, type InputFieldProps } from "@/components/ui/input";

export interface PasswordInputFieldProps extends Omit<InputFieldProps, "type" | "endAdornment"> {
  showPasswordLabel: string;
  hidePasswordLabel: string;
}

export const PasswordInputField = forwardRef<HTMLInputElement, PasswordInputFieldProps>(
  ({ showPasswordLabel, hidePasswordLabel, disabled, ...props }, ref) => {
    const [visible, setVisible] = useState(false);

    return <InputField
      {...props}
      ref={ref}
      disabled={disabled}
      type={visible ? "text" : "password"}
      endAdornment={<button
        type="button"
        disabled={disabled}
        aria-label={visible ? hidePasswordLabel : showPasswordLabel}
        aria-pressed={visible}
        aria-controls={props.id}
        onClick={() => setVisible((current) => !current)}
        className="absolute end-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-gray-400"
      >
        {visible ? <EyeSlashIcon aria-hidden="true" className="size-4" /> : <EyeIcon aria-hidden="true" className="size-4" />}
      </button>}
    />;
  },
);

PasswordInputField.displayName = "PasswordInputField";
