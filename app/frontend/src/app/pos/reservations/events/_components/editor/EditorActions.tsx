import { Button } from "@heroui/react";
import { Globe, Save } from "lucide-react";

interface EditorActionsProps {
  published: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (publish: boolean) => void;
}

export function EditorActions({ published, busy, onClose, onSubmit }: Readonly<EditorActionsProps>) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" className="min-h-11 flex-1" onPress={onClose}>ยกเลิก</Button>
      {published ? (
        <Button className="min-h-11 flex-1" isDisabled={busy} onPress={() => onSubmit(false)}>
          <Save aria-hidden size={16} />
          บันทึก
        </Button>
      ) : (
        <>
          <Button variant="secondary" className="min-h-11 flex-1" isDisabled={busy} onPress={() => onSubmit(false)}>
            <Save aria-hidden size={16} />
            บันทึกร่าง
          </Button>
          <Button className="min-h-11 flex-1" isDisabled={busy} onPress={() => onSubmit(true)}>
            <Globe aria-hidden size={16} />
            เผยแพร่
          </Button>
        </>
      )}
    </div>
  );
}
