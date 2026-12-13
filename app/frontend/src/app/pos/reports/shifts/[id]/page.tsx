import { ShiftSummary } from "../_components/ShiftSummary";

// BRIEF-133: รายงาน › ประวัติกะ › กะ <date> — the locked closed summary and the owner's review (shift:manage, P-2).
export default async function ShiftSummaryPage({ params }: PageProps<"/pos/reports/shifts/[id]">) {
  const { id } = await params;
  return <ShiftSummary id={id} />;
}
