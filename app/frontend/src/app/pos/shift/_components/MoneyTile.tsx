import { cn } from "@/lib/utils/cn";

interface MoneyTileProps {
  label: string;
  value: string;
  note: string | null;
  tone?: "neutral" | "alert";
}

// The board's StatTile: label, amount from the API (formatTHB), an optional note line.
export function MoneyTile({ label, value, note, tone = "neutral" }: Readonly<MoneyTileProps>) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-card border border-line bg-surface-raised p-3.5">
      <span className="truncate text-small text-text-muted">{label}</span>
      <span className="truncate text-subhead tabular-nums">{value}</span>
      {note ? <span className={cn("truncate text-small", tone === "alert" ? "text-warning-fg" : "text-text-faint")}>{note}</span> : null}
    </div>
  );
}
