"use client";

import { FieldError, Input, TextField } from "@heroui/react";
import { useCategoryName } from "../../_hooks/useCategoryName";

interface RenameFieldProps {
  name: string;
  onRename: (next: string) => Promise<unknown>;
  onDone: () => void;
}

// Enter or leaving the field saves, Esc cancels (the menu categories pattern).
export function RenameField({ name, onRename, onDone }: Readonly<RenameFieldProps>) {
  const field = useCategoryName(
    name,
    async (next) => {
      await onRename(next);
      onDone();
    },
    onDone,
  );

  return (
    <TextField
      autoFocus
      variant="secondary"
      aria-label={`ชื่อหมวด ${name}`}
      value={field.value}
      isInvalid={field.error !== null}
      onChange={field.change}
      onBlur={field.submit}
      onKeyDown={(event) => {
        if (event.key === "Enter") field.submit();
        if (event.key === "Escape") onDone();
      }}
    >
      <Input />
      {field.error ? <FieldError>{field.error}</FieldError> : null}
    </TextField>
  );
}
