"use client";

import { Button, ListBox, Popover } from "@heroui/react";
import { ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils/cn";

export interface PickerOption {
  id: string;
  label: string;
}

interface PickerProps {
  label: string;
  /** The chosen option's text, or null before a choice. */
  value: string | null;
  options: readonly PickerOption[];
  placeholder?: string;
  error?: string | null;
  isDisabled?: boolean;
  /** The label shows above the button; a line inside a card names itself instead. */
  hideLabel?: boolean;
  /** An action button ("+ เพิ่มรายการ"): the label is the button's text and no value is shown. */
  asAction?: boolean;
  onPick: (id: string) => void;
}

// A button that reads "label · value" and opens a list (HeroUI Select names its button value-first, so a screen
// reader would hear the value before the field it belongs to).
export function Picker({
  label,
  value,
  options,
  placeholder = "ยังไม่ได้เลือก",
  error,
  isDisabled,
  hideLabel,
  asAction,
  onPick,
}: Readonly<PickerProps>) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {hideLabel || asAction ? null : (
        <span aria-hidden className="text-label text-text-muted">
          {label}
        </span>
      )}
      {/* The Button is DialogTrigger's own trigger: Popover.Trigger would wrap it in a second role="button". */}
      <Popover isOpen={open} onOpenChange={setOpen}>
        {asAction ? (
          <Button
            variant="ghost"
            size="sm"
            isDisabled={isDisabled}
            aria-haspopup="listbox"
          >
            <Plus aria-hidden size={16} />
            {label}
          </Button>
        ) : (
          <Button
            variant="secondary"
            isDisabled={isDisabled}
            aria-haspopup="listbox"
            aria-invalid={Boolean(error)}
            className={cn(
              "w-full justify-between",
              error && "border-danger-border",
            )}
          >
            <span className="sr-only">{label} </span>
            <span
              className={cn(
                "min-w-0 truncate",
                value === null && "text-text-muted",
              )}
            >
              {value ?? placeholder}
            </span>
            <ChevronDown aria-hidden size={16} className="shrink-0" />
          </Button>
        )}
        <Popover.Content>
          <Popover.Dialog
            aria-label={label}
            className="max-h-80 min-w-60 overflow-y-auto p-1"
          >
            <ListBox
              aria-label={label}
              onAction={(key) => {
                setOpen(false);
                onPick(String(key));
              }}
            >
              {options.map((option) => (
                <ListBox.Item
                  key={option.id}
                  id={option.id}
                  textValue={option.label}
                >
                  {option.label}
                </ListBox.Item>
              ))}
            </ListBox>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
      {error ? <p className="text-small text-text-danger">{error}</p> : null}
    </div>
  );
}
