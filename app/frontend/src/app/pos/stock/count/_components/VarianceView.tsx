"use client";

import type { StockCountVariance, StockListItem } from "@bar/contracts";
import { Alert, Button } from "@heroui/react";
import { formatSignedBaht } from "@/lib/stock/signed";
import { formatInstantClock } from "@/lib/utils/business-date";
import { StockBadge } from "../../_components/StockBadge";
import { useCountConfirm } from "../_hooks/useCountConfirm";
import { confirmLabel, differingLines, varianceRows } from "../_lib/variance-view";
import { CountFooter } from "./CountFooter";
import { VarianceCards } from "./VarianceCards";
import { VarianceTable } from "./VarianceTable";

interface VarianceViewProps {
  variance: StockCountVariance;
  items: StockListItem[];
  phone: boolean;
}

// count · 1280 ·4–5 / phone · 390 variance (P-8). No แก้ยอดนับ (Q1): a wrong count is fixed later with ปรับยอด.
export function VarianceView({ variance, items, phone }: Readonly<VarianceViewProps>) {
  const confirm = useCountConfirm(variance.id);
  const differing = differingLines(variance);
  const table = {
    rows: varianceRows(variance, items),
    differing,
    total: formatSignedBaht(variance.totalDifferenceValue),
    totalNegative: variance.totalDifferenceValue.startsWith("-"),
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="text-subhead">นับสต็อก · ผลต่าง</h2>
        <StockBadge tone="success" label={`ส่งแล้ว ${variance.lines.length} รายการ`} />
      </div>
      <Alert status="accent" role="alert">
        <Alert.Content>
          <Alert.Title>ยอดในระบบ ณ เวลาส่ง {formatInstantClock(variance.submittedAt)}</Alert.Title>
          <Alert.Description>ยืนยันแล้วระบบปรับคงเหลือให้ตรงกับที่นับ · ส่วนต่างที่ขาดนับรวมใน ของหาย (นับขาด)</Alert.Description>
        </Alert.Content>
      </Alert>
      {phone ? <VarianceCards {...table} /> : <VarianceTable {...table} />}
      <CountFooter note="ยืนยัน = บันทึกการนับ 1 รายการต่อสินค้า (แก้ภายหลังด้วย ปรับยอด)">
        <Button fullWidth variant="primary" className="col-span-2" isDisabled={confirm.pending} isPending={confirm.pending} onPress={confirm.confirm}>
          {confirm.pending ? "กำลังปรับยอด…" : confirmLabel(differing)}
        </Button>
      </CountFooter>
    </div>
  );
}
