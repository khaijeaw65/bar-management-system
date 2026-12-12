"use client";

import { StockSubNav } from "../../_components/StockSubNav";
import { useIsPhone } from "../../_hooks/useIsPhone";
import { useCountData } from "../_hooks/useCountData";
import { CountBody } from "./CountBody";

// CD-17 count · 1280 / phone · 390: the blind count, then its variance and the confirm (P-6 … P-8).
export function CountScreen() {
  const data = useCountData();
  const phone = useIsPhone();

  return (
    <div className="flex flex-col gap-4">
      <StockSubNav current="count" />
      <h1 className="sr-only">นับสต็อก</h1>
      <CountBody data={data} phone={phone} />
    </div>
  );
}
