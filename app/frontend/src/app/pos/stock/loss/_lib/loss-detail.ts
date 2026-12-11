import type { StockListItem, StockLossDetail, StockLossOpen, StockLossRow } from "@bar/contracts";
import { isPositiveQty, lossPct, subtractQty, sumQty, valueOf } from "@/lib/stock/loss";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import { formatDateRange, formatShortDateTime } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";
import { formatAmount } from "../../_lib/open-copy";
import type { LossBadge } from "./loss-copy";
import { REASON_LABELS } from "./reasons";

// BRIEF-106 P-5. The API's opens come newest first; each one measures the container the next older open opened
// (BRIEF-094 P-2), and its explanations hang on it. Rows are shown oldest first.
export interface ExplainTarget {
  openId: string;
  /** "ขวดที่ 3" */
  label: string;
  unexplained: string;
  /** "14 พ.ย. 23:10 → 15 พ.ย. 19:02" or "เปิดครั้งก่อน → …" */
  window: string;
}

export interface ContainerRowView {
  key: string;
  name: string;
  opened: string;
  until: string;
  used: string;
  unexplained: string;
  danger: boolean;
  badges: LossBadge[];
  explain: ExplainTarget | null;
}

export interface LossDetailView {
  container: string;
  unit: string;
  periodLine: string;
  sumOpened: string;
  sumMissing: string;
  alert: { title: string; body: string } | null;
  rows: ContainerRowView[];
  explained: string[];
  overrides: string[];
}

interface DetailInput {
  detail: StockLossDetail;
  row: StockLossRow | undefined;
  stock: StockListItem | undefined;
  range: { from: string; to: string };
  showOpenNow: boolean;
  threshold: string;
}

const who = (staff: StockLossOpen["openedBy"]) => staff.displayName ?? "—";
const unexplainedOf = (open: StockLossOpen) => subtractQty(open.missing, sumQty(open.explanations.map((entry) => entry.qty)));
const OVERRIDE_WORDS = { open: "รอตรวจ", met: "ตรงแล้ว", unmet: "ไม่ตรง" } as const;

function measuredRow(open: StockLossOpen, older: StockLossOpen | undefined, index: number, container: string, unit: string): ContainerRowView {
  const label = `${container}ที่ ${index + 1}`;
  const opened = older ? `เปิด ${formatShortDateTime(older.openedAt)} · ${who(older.openedBy)}` : "เปิดครั้งก่อน";
  const rest = unexplainedOf(open);
  const canExplain = !open.soldBeyond && isPositiveQty(rest);
  return {
    key: open.id,
    name: label,
    opened,
    until: `→ ${formatShortDateTime(open.openedAt)}`,
    used: `${formatAmount(open.used)} ${unit}`,
    unexplained: open.soldBeyond ? "—" : `${formatAmount(rest)} ${unit} · ${lossPct(rest, open.size) ?? 0}%`,
    danger: open.overThreshold,
    badges: [
      ...(open.overThreshold ? [{ tone: "danger" as const, label: "เกินเกณฑ์" }] : []),
      ...(open.soldBeyond ? [{ tone: "warning" as const, label: "อาจลืมกดเปิดของใหม่" }] : []),
      ...open.explanations.map((entry) => ({ tone: "neutral" as const, label: `${REASON_LABELS[entry.reason]} ${formatAmount(entry.qty)} ${unit}` })),
    ],
    explain: canExplain
      ? { openId: open.id, label, unexplained: rest, window: `${older ? formatShortDateTime(older.openedAt) : "เปิดครั้งก่อน"} → ${formatShortDateTime(open.openedAt)}` }
      : null,
  };
}

function openNowRow(newest: StockLossOpen, stock: StockListItem | undefined, container: string, unit: string): ContainerRowView[] {
  if (!stock?.sinceOpen) return [];
  return [
    {
      key: "open-now",
      name: `${container}ที่เปิดอยู่`,
      opened: `เปิด ${formatShortDateTime(newest.openedAt)} · ${who(newest.openedBy)}`,
      until: "ยังเปิดอยู่",
      used: `${formatAmount(stock.sinceOpen.used)} ${unit}`,
      unexplained: "—",
      danger: false,
      badges: [{ tone: "neutral", label: "กำลังใช้" }],
      explain: null,
    },
  ];
}

function soldBeyondAlert(opens: readonly StockLossOpen[], container: string, unit: string): LossDetailView["alert"] {
  const beyond = opens.find((open) => open.soldBeyond);
  if (!beyond) return null;
  return {
    title: "อาจลืมกด เปิดของใหม่",
    body:
      `ใช้ไป ${formatAmount(beyond.used)} ${unit} หลังเปิดครั้งเดียว (${container}ละ ${formatAmount(beyond.size)} ${unit}) — ` +
      `คำนวณของหายของช่วงนี้ไม่ได้ · บอกบาร์ให้กดทุกครั้งที่เปิด${container}`,
  };
}

export function lossDetailView({ detail, row, stock, range, showOpenNow, threshold }: DetailInput): LossDetailView {
  const { item } = detail;
  const container = item.containerName ?? "ภาชนะ";
  const unit = UNIT_WORDS[item.unit];
  const oldest = [...detail.opens].reverse();
  const measured = oldest.map((open, index) => measuredRow(open, oldest[index - 1], index, container, unit));
  const newest = detail.opens[0];
  const unexplained = sumQty(detail.opens.filter((open) => !open.soldBeyond).map(unexplainedOf));
  const pct = lossPct(unexplained, sumQty(detail.opens.map((open) => open.size)));
  const size = item.containerName && item.containerSize ? ` · ${item.containerName} ${formatAmount(item.containerSize)} ${unit}` : "";
  const labelOf = (openId: string) => measured.find((entry) => entry.key === openId)?.name ?? container;
  return {
    container,
    unit,
    periodLine: `${formatDateRange(range.from, range.to)}${size} · เกณฑ์ ${threshold}%`,
    sumOpened: `เปิด ${detail.opens.length} ${container} · ใช้ไป ${formatAmount(sumQty(detail.opens.map((open) => open.used)))} ${unit}`,
    sumMissing: `หายไม่ทราบเหตุ ${formatAmount(unexplained)} ${unit} (${pct ?? 0}%) · ${formatTHB(row?.unaccountedValue ?? "0.00")}`,
    alert: soldBeyondAlert(detail.opens, container, unit),
    rows: [...measured, ...(showOpenNow && newest ? openNowRow(newest, stock, container, unit) : [])],
    explained: oldest.flatMap((open) =>
      open.explanations.map((entry) =>
        [
          `${labelOf(open.id)} · ${REASON_LABELS[entry.reason]} ${formatAmount(entry.qty)} ${unit}`,
          `≈${formatTHB(valueOf(entry.qty, stock?.averageCost))}`,
          `${who(entry.createdBy)} ${formatShortDateTime(entry.createdAt)}`,
          ...(entry.note ? [entry.note] : []),
        ].join(" · "),
      ),
    ),
    overrides: detail.overrides.map(
      (entry) => `ยังมีของ · ${OVERRIDE_WORDS[entry.status]} · ${entry.claimedQty ? `${formatAmount(entry.claimedQty)} ${unit}` : "ไม่ระบุจำนวน"}`,
    ),
  };
}
