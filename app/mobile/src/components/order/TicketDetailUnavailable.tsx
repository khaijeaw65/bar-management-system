import { View } from 'react-native';
import { DetailBackBar } from './DetailBackBar';
import { DetailLoadState } from './DetailLoadState';

/** A link without a valid ticket / order id: nothing to fetch or retry, only the way back. */
export function TicketDetailUnavailable() {
  return (
    <View className="flex-1 bg-bg-app">
      <DetailBackBar />
      <DetailLoadState isError />
    </View>
  );
}
