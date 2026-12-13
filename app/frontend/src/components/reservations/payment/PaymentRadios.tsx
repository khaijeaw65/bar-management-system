import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

interface PaymentRadiosProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; icon?: ReactNode }>;
  onChange: (value: T) => void;
  inline?: boolean;
}

// Native radios inside their labels (ChoiceRadios / ArriveChooser precedent): the input itself takes the click.
export function PaymentRadios<T extends string>({ legend, name, value, options, onChange, inline = false }: Readonly<PaymentRadiosProps<T>>) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-label text-text-muted">{legend}</legend>
      <div className={cn("flex", inline ? "flex-row flex-wrap gap-x-5" : "flex-col")}>
        {options.map((option) => (
          <label key={option.value} className="flex min-h-11 cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="size-4 accent-accent"
            />
            {option.icon}
            <span className="text-body">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
