import { Button } from "@heroui/react";
import { Lock, Package, Receipt, TriangleAlert, type LucideIcon } from "lucide-react";
import { InfoLine } from "./InfoLine";
import { ShiftDialogFrame } from "./ShiftDialogFrame";

interface CloseConfirmDialogProps {
  clock: string;
  lines: string[];
  isClosing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

function iconOf(line: string): LucideIcon {
  if (line.startsWith("ยังไม่ตรวจ")) return TriangleAlert;
  if (line.startsWith("บิลค้าง")) return Receipt;
  return Package;
}

// ·10 / ·11 / ·12 (a sheet at 390): what stays open is listed, nothing blocks; no staff line (P-6).
export function CloseConfirmDialog({ clock, lines, isClosing, onConfirm, onCancel }: Readonly<CloseConfirmDialogProps>) {
  const actions = (
    <>
      <Button variant="secondary" className="min-h-11" isDisabled={isClosing} onPress={onCancel}>
        ยังไม่ปิด
      </Button>
      <Button className="min-h-11" isPending={isClosing} isDisabled={isClosing} onPress={onConfirm}>
        <Lock aria-hidden size={16} />
        {isClosing ? "กำลังปิดกะ…" : "ปิดกะ"}
      </Button>
    </>
  );
  return (
    <ShiftDialogFrame label="ปิดกะ" heading={`ปิดกะ ${clock}?`} actions={actions} onClose={onCancel}>
      <p className="text-body-md text-text-muted">ปิดแล้วสรุปถูกล็อก แก้ไขไม่ได้</p>
      <div className="flex flex-col gap-1.5">
        {lines.map((line) => (
          <InfoLine key={line} icon={iconOf(line)} text={line} tone={line.startsWith("ติ๊ก") ? "warning" : "neutral"} />
        ))}
      </div>
    </ShiftDialogFrame>
  );
}
