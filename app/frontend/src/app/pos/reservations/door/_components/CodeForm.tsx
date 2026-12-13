"use client";

import { Button, FieldError, Input, Label, TextField } from "@heroui/react";
import { ScanLine } from "lucide-react";
import type { RefObject } from "react";

interface CodeFormProps {
  code: string;
  error: string | null;
  pending: boolean;
  disabled: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onType: (value: string) => void;
  onSubmit: (value: string) => void;
}

// door·1: large for dim light; Enter or ตรวจ.
export function CodeForm({ code, error, pending, disabled, inputRef, onType, onSubmit }: Readonly<CodeFormProps>) {
  return (
    <form
      className="flex flex-wrap items-end gap-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(code);
      }}
    >
      <TextField
        value={code}
        onChange={onType}
        isInvalid={error !== null}
        isDisabled={disabled}
        isReadOnly={pending}
        autoComplete="off"
        className="min-w-0 flex-1 basis-50"
      >
        <Label>รหัสตั๋ว</Label>
        <Input ref={inputRef} placeholder="เช่น K7Q2MD" spellCheck={false} className="h-14 text-title tracking-caps tabular-nums" />
        {error === null ? null : <FieldError>{error}</FieldError>}
      </TextField>
      <Button type="submit" size="lg" isDisabled={pending || disabled}>
        <ScanLine aria-hidden size={18} />
        {pending ? "กำลังตรวจ…" : "ตรวจ"}
      </Button>
    </form>
  );
}
