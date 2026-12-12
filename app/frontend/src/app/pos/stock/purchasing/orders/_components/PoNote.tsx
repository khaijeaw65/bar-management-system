import { Label, TextArea, TextField } from "@heroui/react";

export function PoNote({ value, readOnly, onChange }: Readonly<{ value: string; readOnly: boolean; onChange: (note: string) => void }>) {
  return (
    <TextField value={value} isDisabled={readOnly} onChange={onChange} className="flex max-w-160 flex-col gap-1.5">
      <Label>ข้อความถึงผู้ขาย (ไม่บังคับ)</Label>
      <TextArea rows={2} />
    </TextField>
  );
}
