import { TicketReportScreen } from "./_components/TicketReportScreen";

export default async function TicketReportPage({ params }: Readonly<PageProps<"/pos/reservations/events/[id]/tickets">>) {
  const { id } = await params;
  return <TicketReportScreen id={id} />;
}
