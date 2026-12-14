import { forwardRef, type SelectHTMLAttributes } from "react";
import { CircleNotchIcon } from "@phosphor-icons/react/dist/ssr/CircleNotch";

import { formControlStyles } from "@/components/ui/form-control-styles";
import { ChevronDownIcon } from "@/components/ui/icons/interface-icons";
import { cn } from "@/lib/utils";

export interface NativeSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
  loading?: boolean;
}

export const NativeSelect = forwardRef<HTMLSelectElement, NativeSelectProps>(
  ({ className, dir, invalid, loading = false, multiple, size, ...props }, ref) => {
    const listbox = multiple || (size !== undefined && size > 1);

    return (
      <span dir={dir} className="relative block min-w-0">
        <select
          ref={ref}
          dir={dir}
          multiple={multiple}
          size={size}
          aria-invalid={invalid || undefined}
          aria-busy={loading || undefined}
          className={cn(
            formControlStyles,
            "peer appearance-none text-start",
            listbox ? "h-auto py-3" : "h-11 pe-10",
            className,
          )}
          {...props}
        />
        {!listbox ? <span aria-hidden="true" className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-600 peer-disabled:text-gray-400">
          <ChevronDownIcon size={16} className={cn("absolute inset-0 transition-opacity duration-[var(--motion-duration-fast)] motion-reduce:transition-none", loading && "opacity-0")} />
          <CircleNotchIcon className={cn("absolute inset-0 size-4 transition-opacity duration-[var(--motion-duration-fast)] motion-reduce:transition-none", loading ? "animate-spin motion-reduce:animate-none" : "opacity-0")} />
        </span> : null}
      </span>
    );
  },
);

NativeSelect.displayName = "NativeSelect";
