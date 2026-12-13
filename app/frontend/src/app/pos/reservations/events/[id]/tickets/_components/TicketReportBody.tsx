import type { TicketReport } from "@bar/contracts";
import { Alert } from "@heroui/react";
import { ReportTile } from "../../report/_components/ReportTile";
import { buyerRows, holdLines, ticketTiles } from "../_lib/ticket-report";
import { BuyersTable } from "./BuyersTable";
import { HoldsCard } from "./HoldsCard";
import { NoSales } from "./NoSales";

function NotStarted() {
  return (
    <Alert status="accent">
      <Alert.Content>
        <Alert.Title>งานยังไม่เริ่ม</Alert.Title>
        <Alert.Description>เช็กอินเริ่มนับเมื่อพนักงานตรวจตั๋วที่ประตู</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}

export function TicketReportBody({ report, before }: Readonly<{ report: TicketReport; before: boolean }>) {
  return (
    <>
      {before ? <NotStarted /> : null}
      <ul aria-label="ตัวเลขตั๋ว" className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {ticketTiles(report, before).map((tile) => (
          <ReportTile key={tile.label} tile={tile} />
        ))}
      </ul>
      {report.sold === 0 ? (
        <NoSales />
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <BuyersTable rows={buyerRows(report)} />
          <HoldsCard lines={holdLines(report)} />
        </div>
      )}
    </>
  );
}
