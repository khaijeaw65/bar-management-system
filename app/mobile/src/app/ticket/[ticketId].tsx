import { useLocalSearchParams } from 'expo-router';
import { TicketDetailView } from '../../components/order/TicketDetailView';

/** Stack route over the tabs: `/ticket/:ticketId?orderId=…` (brief §7). */
export default function TicketDetailScreen() {
  const { ticketId, orderId } = useLocalSearchParams<{ ticketId: string; orderId: string }>();
  return <TicketDetailView ticketId={ticketId} orderId={orderId} />;
}
