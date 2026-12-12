import { Info } from "lucide-react";
import { EditorSection } from "./EditorSection";

export function UntrackedNote() {
  return (
    <EditorSection title="ไม่นับสต็อก">
      <div className="flex gap-2 text-small text-text-muted">
        <Info size={16} aria-hidden className="shrink-0" />
        <span>หมวด C ไม่มีคงเหลือ ไม่ตัดตอนขาย และไม่ปิดขายอัตโนมัติ · ยังใส่ในสูตรให้บาร์เห็นว่าใช้อะไรได้</span>
      </div>
    </EditorSection>
  );
}
