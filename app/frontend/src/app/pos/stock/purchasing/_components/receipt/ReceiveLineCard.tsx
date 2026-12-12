import { formatTHB } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { FormField } from "../FormField";
import { ToneBadge } from "../ToneBadge";
import { baseWord, unitLabel } from "../../_lib/labels";
import { priceDelta } from "../../_lib/money";
import { receiveFlag, totalOf, type LineErrors, type ReceiveLine } from "../../_lib/receipt-form";
import { containersPerPurchase } from "../../_lib/units";

interface ReceiveLineCardProps {
  line: ReceiveLine;
  errors: LineErrors;
  disabled: boolean;
  onChange: (patch: Partial<Pick<ReceiveLine, "got" | "price">>) => void;
}

function flagOf(line: ReceiveLine) {
  const flag = receiveFlag(line);
  if (flag === null) return null;
  if (flag.kind === "full") return { label: "ครบ", tone: "success" as const, short: false };
  return { label: `${flag.kind === "short" ? "ขาด" : "เกินที่สั่ง"} ${flag.diff} ${unitLabel(line)}`, tone: "warning" as const, short: flag.kind === "short" };
}

// receive·1–3 line: ordered, got, price per purchase unit (+ delta), total + flag. A card at 390, a row ≥ md.
export function ReceiveLineCard({ line, errors, disabled, onChange }: Readonly<ReceiveLineCardProps>) {
  const flag = flagOf(line);
  const delta = priceDelta(line.price, line.expected);
  const total = totalOf(line);
  const perCount = line.purchaseUnit ? containersPerPurchase(line) : null;
  const per = perCount ? `${line.purchaseUnit} = ${perCount} ${baseWord(line)}` : null;

  return (
    <li className={cn("grid grid-cols-2 gap-3 border-b border-line-hairline px-3.5 py-3 md:grid-cols-5 md:items-start", flag?.short && "bg-warning-bg")}>
      <div className="col-span-2 flex min-w-0 flex-col gap-0.5 md:col-span-1">
        <span className="truncate text-body-strong">{line.name}</span>
        {per ? <span className="truncate text-small text-text-muted">{per}</span> : null}
      </div>
      <div className="flex flex-col gap-0.5 md:pt-2">
        <span className="text-small text-text-muted md:sr-only">สั่ง</span>
        <span className="tabular-nums">{`${line.ordered} ${unitLabel(line)}`}</span>
      </div>
      <FormField label={`ได้รับ ${line.name}`} hideLabel numeric suffix={unitLabel(line)} value={line.got} error={errors.got} isDisabled={disabled} onChange={(got) => onChange({ got })} />
      <div className="flex flex-col gap-1">
        <FormField label={`ราคา ${line.name}`} hideLabel numeric prefix="฿" value={line.price} error={errors.price} isDisabled={disabled} onChange={(price) => onChange({ price })} />
        {delta ? <span className="text-small text-warning-fg">{`${delta.sign}${formatTHB(delta.amount)} จากราคาที่สั่ง`}</span> : null}
      </div>
      <div className="flex flex-col items-end gap-1 md:pt-2">
        <span className="text-body-strong tabular-nums">{total === null ? "—" : formatTHB(total)}</span>
        {flag ? <ToneBadge tone={flag.tone} label={flag.label} /> : null}
      </div>
    </li>
  );
}
