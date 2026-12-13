import { TicketScreen } from "./_components/TicketScreen";

export default async function PublicTicketsPage({ params }: Readonly<PageProps<"/events/[id]/tickets">>) {
  const { id } = await params;
  return <TicketScreen eventId={id} />;
}
