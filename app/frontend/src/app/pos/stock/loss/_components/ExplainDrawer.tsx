"use client";

import type { InventoryUnit } from "@bar/contracts";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import { useExplainForm } from "../_hooks/useExplainForm";
import type { ExplainTarget } from "../_lib/loss-detail";
import { formatAmount } from "../../_lib/open-copy";
import { EffectLine } from "./EffectLine";
import { LossDrawer } from "./LossDrawer";
import { QtyField } from "./QtyField";
import { ReasonFields } from "./ReasonFields";

interface ExplainDrawerProps {
  target: ExplainTarget;
  name: string;
  unit: InventoryUnit;
  container: string;
  averageCost: string | null | undefined;
  onClose: () => void;
}

// P-7: a known cause for part of one container's loss; stock does not change.
export function ExplainDrawer({ target, name, unit, container, averageCost, onClose }: Readonly<ExplainDrawerProps>) {
  const form = useExplainForm(target, { unexplained: target.unexplained, unit, container, averageCost, name }, onClose);
  const word = UNIT_WORDS[unit];
  const show = (error: string | null) => (form.feedback.tried ? error : null);

  return (
    <LossDrawer
      title={`ใส่เหตุผล · ${name} ${target.label}`}
      sub={`หายไม่ทราบเหตุ ${formatAmount(target.unexplained)} ${word} · ${target.window}`}
      saveLabel="บันทึกเหตุผล"
      pending={form.pending}
      formError={form.feedback.formError}
      onSave={form.save}
      onClose={onClose}
    >
      <QtyField
        label="จำนวนที่รู้สาเหตุ"
        suffix={word}
        value={form.draft.qty}
        error={form.feedback.qtyError ?? show(form.check.errors.qty)}
        onChange={(qty) => form.set({ qty })}
      />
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
