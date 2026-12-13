"use client";

import { ImageUp, LoaderCircle } from "lucide-react";
import { useEffect, type DragEvent } from "react";
import type { PaymentSheetState } from "@/hooks/usePaymentSheet";
import { SLIP_REFUSAL_BODY } from "@/lib/reservations/payment";
import { PaymentAlert } from "./PaymentAlert";

const PROMPT = "วางรูปสลิป หรือแตะเพื่อเลือก";

/** P-5: a pasted image anywhere while the slip tab is open becomes the slip. */
function usePastedImage(pick: (file: Blob) => void) {
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = Array.from(event.clipboardData?.files ?? []).find((entry) => entry.type.startsWith("image/"));
      if (file) pick(file);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [pick]);
}

// bk checking / SLIP_ALREADY_USED (P-5): click, paste or drop a slip image; refusals clear it and stay on this tab.
export function SlipTab({ sheet }: Readonly<{ sheet: PaymentSheetState }>) {
  const { image, refusal } = sheet.slip;
  usePastedImage(sheet.pick);
  const drop = (event: DragEvent) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) sheet.pick(file);
  };

  return (
    <div className="flex flex-col gap-3">
      <label
        className="flex h-30 cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-card border border-dashed border-line text-text-muted"
        onDragOver={(event) => event.preventDefault()}
        onDrop={drop}
      >
        <input
          type="file"
          accept="image/*"
          aria-label={PROMPT}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) sheet.pick(file);
            event.target.value = "";
          }}
        />
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local data URL of the chosen slip, not optimisable
          <img src={`data:image/jpeg;base64,${image}`} alt="รูปสลิปที่เลือก" className="h-full object-contain" />
        ) : (
          <>
            <ImageUp aria-hidden size={24} />
            <span>{PROMPT}</span>
          </>
        )}
      </label>
      {refusal ? <PaymentAlert title={refusal} body={SLIP_REFUSAL_BODY} /> : null}
      {sheet.checking ? (
        <p className="flex items-center gap-2 text-small text-text-muted">
          <LoaderCircle aria-hidden size={16} className="animate-spin" />
          กำลังตรวจสลิป…
        </p>
      ) : null}
    </div>
  );
}
