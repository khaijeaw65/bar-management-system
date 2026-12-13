import { ETicketScreen } from "./_components/ETicketScreen";

export default async function PublicETicketPage({ params }: Readonly<PageProps<"/events/[id]/tickets/[token]">>) {
  const { token } = await params;
  return <ETicketScreen token={token} />;
}
