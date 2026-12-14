import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

import { Field, FieldFeedback, FieldLabel } from "@/components/ui/field";
import { formControlStyles } from "@/components/ui/form-control-styles";
import { cn } from "@/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, disabled, invalid, ...props }, ref) => (
    <input
      ref={ref}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      className={cn(
        formControlStyles,
        "h-11",
        className,
      )}
      {...props}
    />
  ),
);

Input.displayName = "Input";

export interface InputFieldProps extends Omit<InputProps, "aria-describedby"> {
  id: string;
  label: ReactNode;
  helperText?: ReactNode;
  error?: ReactNode;
  descriptionId?: string;
  feedbackMessages?: readonly string[];
  endAdornment?: ReactNode;
}

export const InputField = forwardRef<HTMLInputElement, InputFieldProps>(
  (
    { className, descriptionId, endAdornment, error, feedbackMessages, helperText, id, label, ...props },
    ref,
  ) => {
    const message = error ?? helperText;
    const messageId = message
      ? (descriptionId ?? `${id}-description`)
      : undefined;

    return (
      <Field>
        <FieldLabel
          htmlFor={id}
          className={cn(error && "text-destructive")}
        >
          {label}
        </FieldLabel>
        {endAdornment ? <div dir={props.dir} className="relative">
          <Input ref={ref} id={id} invalid={Boolean(error)} aria-describedby={messageId} className={cn("pe-12", className)} {...props} />
          {endAdornment}
        </div> : <Input ref={ref} id={id} invalid={Boolean(error)} aria-describedby={messageId} className={className} {...props} />}
        <FieldFeedback
          id={messageId}
          reserve={[...(typeof helperText === "string" ? [helperText] : []), ...(feedbackMessages ?? [])]}
          style={!error ? { color: "var(--color-gray-600)" } : undefined}
        >{message}</FieldFeedback>
      </Field>
    );
  },
);

InputField.displayName = "InputField";

export interface PhoneInputFieldProps extends Omit<
  InputProps,
  "aria-describedby" | "children" | "dir" | "type"
> {
  id: string;
  label: ReactNode;
  countryCode: ReactNode;
  countryFlag: ReactNode;
  countryControl?: ReactNode;
  error?: ReactNode;
  descriptionId?: string;
  feedbackMessages?: readonly string[];
}

export const PhoneInputField = forwardRef<
  HTMLInputElement,
  PhoneInputFieldProps
>(
  (
    {
      className,
      countryCode,
      countryFlag,
      countryControl,
      descriptionId,
      disabled,
      error,
      feedbackMessages,
      id,
      label,
      ...props
    },
    ref,
  ) => {
    const messageId = error
      ? (descriptionId ?? `${id}-description`)
      : undefined;

    return (
      <div className="flex w-full flex-col gap-1.5">
        <label
          htmlFor={id}
          className={cn(
            "type-label text-gray-600",
            error && "text-destructive",
          )}
        >
          {label}
        </label>
        <div
          dir="ltr"
          className={cn(
            "flex h-11 w-full items-center overflow-hidden rounded-md border border-gray-200 bg-gray-0",
            "focus-within:border-gold-500 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
            error && "border-destructive focus-within:border-destructive",
            disabled && "cursor-not-allowed bg-gray-100 text-gray-400",
          )}
        >
          {countryControl ?? <span className="flex h-full w-[var(--phone-input-prefix-width)] shrink-0 items-center gap-1 px-2.5 ps-3">
            <span
              aria-hidden="true"
              className="flex h-[var(--phone-input-flag-height)] w-[var(--phone-input-flag-width)] shrink-0"
            >
              {countryFlag}
            </span>
            <bdi className="type-body font-normal text-gray-1000">
              {countryCode}
            </bdi>
          </span>}
          <span
            aria-hidden="true"
            className="h-[var(--phone-input-divider-height)] w-px shrink-0 bg-gray-200"
          />
          <input
            ref={ref}
            id={id}
            type="tel"
            inputMode="tel"
            disabled={disabled}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={messageId}
            className={cn(
              "h-full min-w-0 flex-1 bg-transparent px-2.5 type-body text-gray-1000 outline-none placeholder:text-gray-400 disabled:cursor-not-allowed disabled:text-gray-400",
              className,
            )}
            {...props}
          />
        </div>
        <FieldFeedback id={messageId} reserve={feedbackMessages}>
          {error}
        </FieldFeedback>
      </div>
    );
  },
);

PhoneInputField.displayName = "PhoneInputField";
