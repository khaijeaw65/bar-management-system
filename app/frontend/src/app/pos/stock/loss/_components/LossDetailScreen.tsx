"use client";

import { useState } from "react";
import { useIsPhone } from "../../_hooks/useIsPhone";
import { useLossDetail } from "../_hooks/useLossDetail";
import type { ExplainTarget } from "../_lib/loss-detail";
import { AdjustDrawer } from "./AdjustDrawer";
import { DetailBody } from "./DetailBody";
import { DetailHeader } from "./DetailHeader";
import { ExplainDrawer } from "./ExplainDrawer";
import { StockError, StockSkeleton } from "../../_components/StockStates";
import { NotFound } from "./NotFound";

type Drawer = { kind: "explain"; target: ExplainTarget } | { kind: "adjust" } | null;

// P-5: the item's containers in the period; ใส่เหตุผล (P-7) and ปรับยอด (P-8) open drawers over it.
export function LossDetailScreen({ id }: Readonly<{ id: string }>) {
  const loss = useLossDetail(id);
  const phone = useIsPhone();
  const [drawer, setDrawer] = useState<Drawer>(null);
  const item = loss.detail.data?.item ?? null;
  const close = () => setDrawer(null);

  if (loss.notFound) return <NotFound search={loss.search} />;
  return (
    <div className="flex flex-col gap-4">
      <DetailHeader name={item?.name ?? null} search={loss.search} onAdjust={item ? () => setDrawer({ kind: "adjust" }) : null} />
      {loss.isError ? <StockError title="โหลดรายละเอียดของหายไม่สำเร็จ" onRetry={loss.retry} /> : null}
      {!loss.isError && (loss.isPending || !loss.view) ? <StockSkeleton label="กำลังโหลดรายงานของหาย" /> : null}
      {!loss.isError && loss.view ? (
        <DetailBody view={loss.view} phone={phone} onExplain={(target) => setDrawer({ kind: "explain", target })} />
      ) : null}
      {item && loss.view && drawer?.kind === "explain" ? (
        <ExplainDrawer
          target={drawer.target}
          name={item.name}
          unit={item.unit}
          container={loss.view.container}
          averageCost={loss.stock?.averageCost}
          onClose={close}
        />
      ) : null}
      {item && drawer?.kind === "adjust" ? (
        <AdjustDrawer
          id={id}
          name={item.name}
          unit={item.unit}
          container={item.containerName && item.containerSize ? { name: item.containerName, size: item.containerSize } : null}
          stock={loss.stock}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
