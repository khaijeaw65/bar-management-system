import { ReportScreen } from "./_components/ReportScreen";

export default async function EventReportPage({ params }: Readonly<PageProps<"/pos/reservations/events/[id]/report">>) {
  const { id } = await params;
  return <ReportScreen id={id} />;
}
