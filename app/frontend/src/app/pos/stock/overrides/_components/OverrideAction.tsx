import { Button } from "@heroui/react";
import type { OverrideView } from "../_lib/override-copy";

// P-4: an unchecked claim offers ตรวจแล้ว; a checked one says who checked it and when.
export function OverrideAction({ view, onCheck }: Readonly<{ view: OverrideView; onCheck: () => void }>) {
  if (view.checked !== null) return <span className="text-small text-text-muted">{view.checked}</span>;
  return (
    <Button size="sm" variant="secondary" onPress={onCheck}>
      ตรวจแล้ว
    </Button>
  );
}
