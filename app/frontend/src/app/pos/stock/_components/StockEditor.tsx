"use client";

import type { StockListItem } from "@bar/contracts";
import { LeaveDialog } from "@/components/ui/LeaveDialog";
import { useLeaveGuard } from "@/hooks/useLeaveGuard";
import { useStockArchive } from "../_hooks/useStockArchive";
import { useStockDraft } from "../_hooks/useStockDraft";
import { useStockSave } from "../_hooks/useStockSave";
import { ArchiveDialog } from "./editor/ArchiveDialog";
import { EditorFooter } from "./editor/EditorFooter";
import { EditorHeader } from "./editor/EditorHeader";
import { StockEditorForm } from "./editor/StockEditorForm";

// `item` undefined = a new item (P-8: an edit takes its item from the list query).
export function StockEditor({ item }: Readonly<{ item?: StockListItem }>) {
  const state = useStockDraft(item);
  const save = useStockSave({ item, base: state.base, draft: state.draft, onUnitLocked: () => state.patch({ unit: state.base.unit }) });
  const archive = useStockArchive(item);
  const guard = useLeaveGuard(state.dirty);

  return (
    <form
      noValidate
      aria-label={item ? `แก้ไข ${item.name}` : "เพิ่มรายการสต็อก"}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.submit();
      }}
    >
      <EditorHeader title={item ? item.name : "เพิ่มรายการสต็อก"} dirty={state.dirty} onBack={() => guard.go("/pos/stock")} />
      <StockEditorForm item={item} draft={state.draft} errors={save.errors} unitLocked={save.unitLocked} onChange={state.patch} />
      <EditorFooter isNew={!item} pending={save.pending} onArchive={archive.ask} onCancel={() => guard.go("/pos/stock")} />
      {archive.confirming && item ? (
        <ArchiveDialog name={item.name} pending={archive.pending} onConfirm={archive.confirm} onCancel={archive.cancel} />
      ) : null}
      {guard.target ? <LeaveDialog onStay={guard.stay} onLeave={guard.leave} /> : null}
    </form>
  );
}
