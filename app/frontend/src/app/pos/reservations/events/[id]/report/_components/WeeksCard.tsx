import { Card } from "@heroui/react";
import { cn } from "@/lib/utils/cn";
import type { WeekRow } from "../_lib/report-view";

export function WeeksCard({ title, window, rows }: Readonly<{ title: string; window: string; rows: WeekRow[] }>) {
  return (
    <Card className="min-w-0 md:flex-1">
      <Card.Header>
        <h2 className="text-body-strong">{title}</h2>
        <p className="text-small text-text-muted">{window}</p>
      </Card.Header>
      <Card.Content>
        <table aria-label="สัปดาห์ฐานเทียบ" className="w-full">
          <tbody>
            {rows.map((row) => (
              <tr key={row.date} className="border-t border-line-hairline">
                <th scope="row" className="py-1.5 pr-2 text-left font-normal">{row.label}</th>
                <td className={cn("py-1.5 text-right whitespace-nowrap tabular-nums", row.isSkipped && "text-text-faint")}>{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card.Content>
    </Card>
  );
}
