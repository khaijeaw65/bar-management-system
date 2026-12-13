import type { PublicTicketSale, PublicVenue } from "@bar/contracts";
import { Button } from "@heroui/react";
import { QrCode } from "lucide-react";
import type { RefObject } from "react";
import { TurnstileWidget, type TurnstileHandle } from "@/components/turnstile/TurnstileWidget";
import { scaleMoney } from "@/lib/utils/money";
import type { BuyTicket } from "../_hooks/useBuyTicket";
import { BuyFields } from "./BuyFields";
import { ConsentField } from "./ConsentField";
import { QtyRow } from "./QtyRow";

interface BuyFormProps {
  form: BuyTicket;
  sale: PublicTicketSale;
  unitPrice: string;
  /** Null until the venue has loaded: no privacy link or LINE text yet. */
  venue: PublicVenue | null;
  widget: RefObject<TurnstileHandle | null>;
}

export function BuyForm({ form, sale, unitPrice, venue, widget }: Readonly<BuyFormProps>) {
  const { values, errors, change } = form;
  return (
    <form
      aria-label="ซื้อตั๋ว"
      noValidate
      onSubmit={form.submit}
      className="flex flex-col gap-3 rounded-card border border-line-hairline bg-surface-card p-4"
    >
      <h2 className="text-title text-text-body">ซื้อตั๋ว</h2>
      <BuyFields values={values} errors={errors} onChange={change} />
      <QtyRow
        qty={values.qty}
        max={form.maxQty}
        maxPerOrder={sale.maxPerOrder}
        maxPerPhone={sale.maxPerPhone}
        total={scaleMoney(unitPrice, values.qty)}
        onChange={(qty) => change({ qty })}
      />
      <ConsentField
        checked={values.consent}
        invalid={errors.consent === true}
        privacyNotice={venue?.privacyNotice ?? null}
        onChange={(consent) => change({ consent })}
      />
      <TurnstileWidget ref={widget} onToken={form.onToken} onStatus={form.onWidgetStatus} lineOaUrl={venue?.lineOaUrl} />
      {errors.token ? <p className="text-small text-text-danger">ติ๊กยืนยันว่าไม่ใช่บอท</p> : null}
      <SubmitRow form={form} />
    </form>
  );
}

function SubmitRow({ form }: Readonly<{ form: BuyTicket }>) {
  return (
    <>
      <Button type="submit" variant="primary" className="w-full" isPending={form.isSending} isDisabled={!form.canSend || form.blocked}>
        <QrCode aria-hidden className="size-4" />
        {form.isSending ? "กำลังถือที่…" : "ไปชำระเงิน"}
      </Button>
      <p className="text-small text-text-muted">กดแล้วระบบถือที่ให้ 15 นาทีระหว่างชำระเงิน</p>
    </>
  );
}
