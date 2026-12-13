import type { EventEditorState } from "../../_hooks/useEventEditor";
import { useNow } from "../../_hooks/useNow";
import type { EventDraft } from "../../_lib/form";
import { earlyBirdOver, earlyBirdUntilOf, saleHint } from "../../_lib/sale";
import { EarlyBirdField } from "./EarlyBirdField";
import { EditorTextField } from "./EditorTextField";

type TextKey = "price" | "earlyPrice" | "capacity" | "maxPerOrder" | "maxPerPhone";

// cms·4 / ·5 / ·17: the ขายตั๋ว section, two columns where the dialog is wide enough, one on a phone.
export function TicketSaleFields({ editor }: Readonly<{ editor: EventEditorState }>) {
  const { draft, errors, capacityError, saved, update } = editor;
  const now = useNow();

  const text = (key: TextKey, label: string, suffix?: string, error = errors[key]) => (
    <EditorTextField
      label={label}
      suffix={suffix}
      variant="primary"
      value={draft[key]}
      error={error}
      onChange={(value) => update({ [key]: value } satisfies Partial<EventDraft>)}
    />
  );

  return (
    <section aria-label="ขายตั๋ว" className="flex flex-col gap-2.5 rounded-card border border-line bg-surface-raised p-3">
      <h3 className="text-subhead">ขายตั๋ว</h3>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {text("price", "ราคา", "บาท")}
        {text("earlyPrice", "ราคา early bird", "บาท")}
        <EarlyBirdField
          value={draft.earlyUntil}
          over={earlyBirdOver(earlyBirdUntilOf(draft.earlyUntil), now)}
          error={errors.earlyUntil}
          onChange={(earlyUntil) => update({ earlyUntil })}
        />
        {text("capacity", "จำนวนที่นั่ง", undefined, errors.capacity ?? capacityError)}
        {text("maxPerOrder", "สูงสุดต่อครั้ง")}
        {text("maxPerPhone", "สูงสุดต่อเบอร์")}
      </div>
      <p className="text-small text-text-muted">{saleHint(saved)}</p>
    </section>
  );
}
