"use client";

import { useState } from "react";
import { StockSubNav } from "../../_components/StockSubNav";
import { useIsPhone } from "../../_hooks/useIsPhone";
import { useStockOverrides } from "../../_hooks/useStockOverrides";
import { CheckDialog } from "./CheckDialog";
import { OverridesBody } from "./OverridesBody";

const INTRO =
  "พนักงานกด ยังมีของ ตอนระบบปิดขายเพราะยอดเป็น 0 · ระบบตามดูจากการเปิดของใหม่หรือการนับครั้งถัดไป · ไม่ตรง = รวมใน ของหาย";

// CD-17 override: the claims the bar made against an automatic "หมด", each checked once by the owner (P-4, P-5).
export function OverridesScreen() {
  const overrides = useStockOverrides();
  const phone = useIsPhone();
  const [checking, setChecking] = useState<string | null>(null);
  const target = overrides.data ? overrides.data.items.find((row) => row.id === checking) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <StockSubNav current="overrides" />
      <h1 className="sr-only">ยังมีของ</h1>
      <p className="text-small text-text-muted">{INTRO}</p>
      <OverridesBody query={overrides} phone={phone} onCheck={setChecking} />
      {target ? <CheckDialog row={target} onClose={() => setChecking(null)} /> : null}
    </div>
  );
}
