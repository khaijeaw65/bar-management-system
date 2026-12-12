"use client";

import type { InventoryUnit, StockListItem } from "@bar/contracts";
import { formatStock, UNIT_WORDS } from "@/lib/stock/quantity";
import { useAdjustForm } from "../_hooks/useAdjustForm";
import { ChoiceRadios } from "./ChoiceRadios";
import { EffectLine } from "./EffectLine";
import { LossDrawer } from "./LossDrawer";
import { QtyField } from "./QtyField";
import { ReasonFields } from "./ReasonFields";

const DIRECTIONS = [
  { value: "out", label: "ลด" },
  { value: "in", label: "เพิ่ม" },
] as const;

interface AdjustDrawerProps {
  id: string;
  name: string;
  unit: InventoryUnit;
  container: { name: string; size: string } | null;
  stock: StockListItem | undefined;
  onClose: () => void;
}

// P-8: a correction for unopened stock (a whole bottle broke); typed in containers + เศษ, sent in base units.
export function AdjustDrawer({ id, name, unit, container, stock, onClose }: Readonly<AdjustDrawerProps>) {
  const form = useAdjustForm(id, { unit, container, stock, name }, onClose);
  const word = UNIT_WORDS[unit];
  const show = (error: string | null) => (form.feedback.tried ? error : null);

  return (
    <LossDrawer
      title={`ปรับยอด · ${name}`}
      sub={`คงเหลือ ${stock ? formatStock(stock) : "—"} · ใช้กับของที่ยังไม่ได้เปิด เช่น ขวดแตกทั้งขวด`}
      saveLabel="บันทึก"
      pending={form.pending}
      formError={form.feedback.formError}
      onSave={form.save}
      onClose={onClose}
    >
      <ChoiceRadios
        legend="ทิศทาง"
        name="direction"
        inline
        value={form.draft.direction}
        options={DIRECTIONS}
        onChange={(direction) => form.set({ direction })}
      />
      <div className={container ? "grid grid-cols-2 gap-2.5" : "grid gap-2.5"}>
        {container ? (
          <QtyField label="จำนวน" suffix={container.name} value={form.draft.containers} error={show(form.check.errors.qty)} onChange={(containers) => form.set({ containers })} />
        ) : null}
        <QtyField
          label={container ? "เศษ" : "จำนวน"}
          suffix={word}
          value={form.draft.rest}
          error={container ? show(form.check.errors.rest) : show(form.check.errors.qty)}
          onChange={(rest) => form.set({ rest })}
        />
      </div>
      <ReasonFields
        reason={form.draft.reason}
        note={form.draft.note}
        noteError={show(form.check.errors.note)}
        onReason={(reason) => form.set({ reason })}
        onNote={(note) => form.set({ note })}
      />
      <EffectLine text={form.check.effect} />
    </LossDrawer>
  );
}
