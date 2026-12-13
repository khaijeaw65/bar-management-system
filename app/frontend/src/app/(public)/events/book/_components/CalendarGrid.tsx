import { cn } from "@/lib/utils/cn";
import type { CalendarCell } from "../../_lib/calendar";

const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

interface CalendarGridProps {
  cells: CalendarCell[];
  selected: string | null;
  /** Taken nights are unknown until the month arrives: nothing is pickable meanwhile. */
  isLoading: boolean;
  onPick: (date: string) => void;
}

/** Sunday-first month; struck "Private" nights and past days are disabled buttons (board `CM`). */
export function CalendarGrid({ cells, selected, isLoading, onPick }: Readonly<CalendarGridProps>) {
  return (
    <div className="grid grid-cols-7 gap-1" aria-busy={isLoading}>
      {WEEKDAYS.map((day) => (
        <span key={day} className="py-1 text-center text-label text-text-faint">
          {day}
        </span>
      ))}
      {cells.map((cell) =>
        cell.kind === "blank" ? (
          <span key={cell.key} />
        ) : (
          <button
            key={cell.key}
            type="button"
            aria-label={cell.label}
            aria-pressed={cell.date === selected}
            disabled={isLoading || cell.past || cell.taken}
            onClick={() => onPick(cell.date)}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center rounded-ds-sm border border-line text-body tabular-nums text-text-body",
              (cell.past || isLoading) && "border-transparent text-text-faint",
              cell.taken && "border-transparent bg-surface-raised text-text-faint",
              cell.date === selected && "border-accent bg-accent text-text-on-accent",
            )}
          >
            <span className={cn(cell.taken && "line-through")}>{cell.day}</span>
            {cell.taken ? <span className="text-label">Private</span> : null}
          </button>
        ),
      )}
    </div>
  );
}
