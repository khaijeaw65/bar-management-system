import { UuidSchema } from '@bar/contracts';
import { useLocalSearchParams } from 'expo-router';
import { z } from 'zod';
import { TicketDetailUnavailable } from '../../components/order/TicketDetailUnavailable';
import { TicketDetailView } from '../../components/order/TicketDetailView';

/** Route params are untrusted input (a stale or hand-made link): both must be ids before anything is fetched. */
const DetailParamsSchema = z.object({ ticketId: UuidSchema, orderId: UuidSchema });

/** Stack route over the tabs: `/ticket/:ticketId?orderId=…` (brief §7). */
export default function TicketDetailScreen() {
  const params = DetailParamsSchema.safeParse(useLocalSearchParams());
  if (!params.success) return <TicketDetailUnavailable />;
  return <TicketDetailView ticketId={params.data.ticketId} orderId={params.data.orderId} />;
}
