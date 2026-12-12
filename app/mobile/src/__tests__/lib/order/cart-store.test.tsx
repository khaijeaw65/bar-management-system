import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { render, screen, fireEvent, cleanup } from '@testing-library/react-native';
import { CartProvider, useVisitCart } from '../../../lib/order/cart-store';
import type { NewCartLine } from '../../../lib/order/cart';

const visitA = 'aa000000-0000-4000-8000-000000000001';
const visitB = 'bb000000-0000-4000-8000-000000000002';

const beer: NewCartLine = {
  itemId: 'd0000001-0000-4000-8000-000000000001',
  itemName: 'ช้างดราฟต์',
  variantId: 'd1000001-0000-4000-8000-000000000001',
  variantName: 'แก้ว',
  modifierOptionIds: [],
  modifierNames: [],
  orderedByName: null,
  notes: null,
  quantity: 2,
  unitPrice: '120.00',
};

function CartProbe({ visitId }: { visitId: string }) {
  const cart = useVisitCart(visitId);
  return (
    <View>
      <Text testID="line-count">{cart.lines.length}</Text>
      <Text testID="total">{cart.summary.total}</Text>
      <Pressable testID="add-beer" onPress={() => cart.add(beer)} />
      <Pressable testID="add-named" onPress={() => cart.add({ ...beer, orderedByName: 'เอ', quantity: 1 })} />
    </View>
  );
}

function Harness({ visitId, show }: { visitId: string; show: boolean }) {
  return <CartProvider>{show ? <CartProbe key={visitId} visitId={visitId} /> : null}</CartProvider>;
}

describe('CartProvider — one cart per visit (AC-9)', () => {
  afterEach(cleanup);

  it('keeps visit A across unmount, visit B starts empty', async () => {
    const view = await render(<Harness visitId={visitA} show />);
    await fireEvent.press(screen.getByTestId('add-beer'));
    await fireEvent.press(screen.getByTestId('add-named'));
    expect(screen.getByTestId('line-count').props.children).toBe(2);
    expect(screen.getByTestId('total').props.children).toBe('360.00');

    // back to the queue: the menu screen unmounts
    await view.rerender(<Harness visitId={visitA} show={false} />);
    expect(screen.queryByTestId('line-count')).toBeNull();

    // open T5
    await view.rerender(<Harness visitId={visitB} show />);
    expect(screen.getByTestId('line-count').props.children).toBe(0);
    expect(screen.getByTestId('total').props.children).toBe('0.00');

    // back, then T3 again
    await view.rerender(<Harness visitId={visitB} show={false} />);
    await view.rerender(<Harness visitId={visitA} show />);
    expect(screen.getByTestId('line-count').props.children).toBe(2);
    expect(screen.getByTestId('total').props.children).toBe('360.00');
  });
});
