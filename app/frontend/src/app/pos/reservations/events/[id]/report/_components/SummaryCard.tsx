import { Card } from "@heroui/react";
import { cn } from "@/lib/utils/cn";
import type { SumRow } from "../_lib/report-view";

export function SummaryCard({ rows }: Readonly<{ rows: SumRow[] }>) {
  return (
    <Card className="min-w-0 md:flex-1">
      <Card.Header>
        <h2 className="text-body-strong">สรุป</h2>
        <p className="text-small text-text-muted">ยอดช่วงงาน − ฐาน − ค่านักดนตรี</p>
      </Card.Header>
      <Card.Content>
        <table aria-label="สรุป" className="w-full">
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className={cn("border-t border-line-hairline", row.isTotal && "font-bold")}>
                <th scope="row" className={cn("py-1.5 pr-2 text-left", !row.isTotal && "font-normal")}>{row.label}</th>
                <td className="py-1.5 text-right whitespace-nowrap tabular-nums">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card.Content>
    </Card>
  );
}
