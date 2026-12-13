import { PnlEntryLink } from "./_components/PnlEntryLink";
import { ReportsTabs } from "./_components/ReportsTabs";
import { ShiftHistoryLink } from "./_components/ShiftHistoryLink";

export default function ReportsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">รายงาน</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ShiftHistoryLink />
          <PnlEntryLink />
        </div>
      </div>
      <ReportsTabs />
    </section>
  );
}
