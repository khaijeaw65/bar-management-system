"use client";

import { FieldError, Label, ListBox, Select } from "@heroui/react";

interface FinanceSelectProps {
  label: string;
  value: string | null;
  options: ReadonlyArray<{ value: string; label: string }>;
  error?: string | null;
  placeholder?: string;
  className?: string;
  /** The label stays for screen readers only (the period picker). */
  hideLabel?: boolean;
  onChange: (value: string) => void;
}

/** A labelled single Select (SeatSelect.tsx pattern): month, category and first-month pickers. */
export function FinanceSelect({ label, value, options, error, placeholder, className, hideLabel, onChange }: Readonly<FinanceSelectProps>) {
  return (
    <Select
      className={className}
      placeholder={placeholder}
      selectedKey={value}
      isInvalid={Boolean(error)}
      onSelectionChange={(key) => key !== null && onChange(String(key))}
    >
      <Label className={hideLabel ? "sr-only" : undefined}>{label}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      {error ? <FieldError>{error}</FieldError> : null}
      <Select.Popover>
        <ListBox>
          {options.map((option) => (
            <ListBox.Item key={option.value} id={option.value} textValue={option.label}>
              {option.label}
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
