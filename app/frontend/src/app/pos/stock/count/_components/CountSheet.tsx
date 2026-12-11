"use client";

import type { StockCountDraft } from "@bar/contracts";
import { Alert, Button } from "@heroui/react";
import { EyeOff } from "lucide-react";
import { useCountSheet } from "../_hooks/useCountSheet";
import type { SheetRow } from "../_lib/count-sheet";
import { CountCards } from "./CountCards";
import { CountFooter } from "./CountFooter";
import { CountHeader } from "./CountHeader";
import { CountTable } from "./CountTable";

const BLIND = "นับแบบไม่เห็นยอดในระบบ — นับของจริงแล้วกรอก ยอดในระบบจะขึ้นหลังกด ส่งยอดนับ";

interface CountSheetProps {
  rows: SheetRow[];
  draft: StockCountDraft | null;
  today: string;
  phone: boolean;
}

// count · 1280 ·1–3 / phone · 390 count draft: the blind sheet. Nothing is sent until บันทึกร่าง or ส่งยอดนับ (P-6).
export function CountSheet({ rows, draft, today, phone }: Readonly<CountSheetProps>) {
  const sheet = useCountSheet(rows, draft);
  const nothingTyped = sheet.check.filled === 0;

  return (
    <div className="flex flex-col gap-3">
      <CountHeader today={today} filled={sheet.check.filled} rows={rows.length} draft={draft} savedAt={sheet.savedAt} />
      {sheet.alert ? (
        <Alert status="danger" role="alert">
          <Alert.Content>
            <Alert.Title>{sheet.alert.title}</Alert.Title>
            <Alert.Description>{sheet.alert.body}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      <p className="flex items-center gap-2 rounded-card bg-info-bg px-3 py-2 text-small text-info-fg">
        <EyeOff aria-hidden className="size-4 shrink-0" />
        {BLIND}
      </p>
      {phone ? <CountCards rows={rows} sheet={sheet} /> : <CountTable rows={rows} sheet={sheet} />}
      <CountFooter note="ยังไม่เห็นยอดในระบบจนกว่าจะส่ง">
        <Button fullWidth variant="secondary" isDisabled={nothingTyped || sheet.pending} onPress={sheet.saveDraft}>
          บันทึกร่าง
        </Button>
        <Button fullWidth variant="primary" isDisabled={nothingTyped || sheet.pending} isPending={sheet.pending} onPress={sheet.submit}>
          ส่งยอดนับ
        </Button>
      </CountFooter>
    </div>
  );
}
