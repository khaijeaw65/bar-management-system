"use client";

import { Button, FieldError, Input, Label, TextField } from "@heroui/react";
import { Plus } from "lucide-react";
import { useCategoryName } from "../../_hooks/useCategoryName";

export function AddCategory({ onAdd }: Readonly<{ onAdd: (name: string) => Promise<unknown> }>) {
  // An empty box is not "unchanged": the contract refuses it first.
  const field = useCategoryName("", onAdd, () => undefined);

  return (
    <div className="flex items-start gap-2">
      <TextField
        variant="secondary"
        className="min-w-0 flex-1"
        value={field.value}
        isInvalid={field.error !== null}
        onChange={field.change}
        onKeyDown={(event) => {
          if (event.key === "Enter") field.submit();
        }}
      >
        <Label>หมวดใหม่</Label>
        <Input />
        {field.error ? <FieldError>{field.error}</FieldError> : null}
      </TextField>
      <Button variant="secondary" className="mt-6" onPress={field.submit}>
        <Plus aria-hidden size={16} />
        เพิ่ม
      </Button>
    </div>
  );
}
