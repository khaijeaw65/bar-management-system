import { cn } from "@/lib/utils/cn";

interface RadioRowProps<T extends string> {
  label: string;
  name: string;
  value: T;
  disabled: boolean;
  options: ReadonlyArray<{ value: T; label: string; description?: string }>;
  onChange: (value: T) => void;
}

// Native radios in their labels (the ChoiceRadios pattern), grouped as a named radiogroup.
export function RadioRow<T extends string>({ label, name, value, disabled, options, onChange }: Readonly<RadioRowProps<T>>) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2">
      <span aria-hidden className="text-label text-text-muted">{label}</span>
      {options.map((option) => (
        <label key={option.value} className={cn("flex cursor-pointer items-start gap-2.5", disabled && "cursor-default opacity-60")}>
          <input type="radio" name={name} value={option.value} checked={value === option.value} disabled={disabled} onChange={() => onChange(option.value)} className="mt-1 size-4 accent-accent" />
          <span className="flex flex-col">
            <span className="text-body">{option.label}</span>
            {option.description ? <span className="text-small text-text-muted">{option.description}</span> : null}
          </span>
        </label>
      ))}
    </div>
  );
}
