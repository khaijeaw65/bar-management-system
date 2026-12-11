import { cn } from "@/lib/utils/cn";

interface ChoiceRadiosProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  inline?: boolean;
}

// Native radios inside their labels, as SeatFormDialog and VoidCompModal: the input itself takes the click.
export function ChoiceRadios<T extends string>({ legend, name, value, options, onChange, inline = false }: Readonly<ChoiceRadiosProps<T>>) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label text-text-muted">{legend}</legend>
      <div className={cn("flex gap-2", inline ? "flex-row gap-5" : "flex-col")}>
        {options.map((option) => (
          <label key={option.value} className="flex cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="size-4 accent-accent"
            />
            <span className="text-body">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
