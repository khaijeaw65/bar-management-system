"use client";

import type { PublicVenue } from "@bar/contracts";
import { Button } from "@heroui/react";
import type { RefObject } from "react";
import { TurnstileWidget, type TurnstileHandle } from "@/components/turnstile/TurnstileWidget";
import type { RequestForm as RequestFormState } from "../../_hooks/useRequestForm";
import type { RequestScope } from "../../_lib/request-form";
import { ConsentRow } from "./ConsentRow";
import { FormTextField } from "./FormTextField";
import { GuestFields } from "./GuestFields";
import { RequestRefusal } from "./RequestRefusal";
import { TableWhen } from "./TableWhen";
import { WholeBarCalendar } from "./WholeBarCalendar";
import { WholeBarTimes } from "./WholeBarTimes";

interface RequestFormProps {
  scope: RequestScope;
  form: RequestFormState;
  venue: PublicVenue;
  widget: RefObject<TurnstileHandle | null>;
}

/** `method="post"` + preventDefault: a submit before hydration never puts the fields in a query string (P-11). */
export function RequestForm({ scope, form, venue, widget }: Readonly<RequestFormProps>) {
  const { values, errors, change } = form;
  return (
    <form method="post" noValidate onSubmit={form.submit} className="flex flex-col gap-4 rounded-card border border-line-hairline bg-surface-card p-4 md:p-6">
      {scope === "whole_bar" ? (
        <WholeBarCalendar
          today={form.today}
          horizonMonths={venue.bookingHorizonMonths}
          selected={values.date}
          error={errors.date}
          onPick={(date) => change({ date })}
        />
      ) : null}
      <GuestFields values={values} errors={errors} onChange={change} />
      {scope === "seats" ? (
        <TableWhen values={values} errors={errors} onChange={change} />
      ) : (
        <WholeBarTimes values={values} errors={errors} onChange={change} />
      )}
      <FormTextField
        label={scope === "seats" ? "หมายเหตุ" : "โอกาส / รายละเอียด"}
        value={values.note}
        error={errors.note}
        multiline
        onChange={(note) => change({ note })}
      />
      <ConsentRow checked={values.consent} error={errors.consent} privacyNotice={venue.privacyNotice} onChange={(consent) => change({ consent })} />
      <TurnstileWidget ref={widget} onToken={form.onToken} onStatus={form.onWidgetStatus} lineOaUrl={venue.lineOaUrl} />
      {errors.token ? <p className="text-small text-text-danger">{errors.token}</p> : null}
      <p className="text-small text-text-muted">ยังไม่ต้องจ่ายเงิน — ร้านส่ง QR มัดจำทางแชทถ้าต้องใช้</p>
      <RequestRefusal summary={form.summary} refusal={form.refusal} />
      <Button type="submit" variant="primary" className="min-h-11" isDisabled={form.isSending || !form.canSend}>
        {form.isSending ? "กำลังส่ง…" : "ส่งคำขอ"}
      </Button>
    </form>
  );
}
