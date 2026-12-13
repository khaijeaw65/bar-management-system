import React from 'react';
import { cleanup, render, screen } from '@testing-library/react-native';
import { HeroUINativeProvider } from 'heroui-native';
import { JoinDialog } from '../../../components/order-entry/JoinDialog';
import { openAnswer } from '../../../../test/open-visit';

function offer() {
  const { visit } = openAnswer({ attached: true, guestLabel: 'เอ', openedByName: 'POS-แคชเชียร์' });
  return { seat: { id: visit.tableSeatId, label: 'C3' }, visit };
}

function dialog(current: ReturnType<typeof offer> | null) {
  return (
    <HeroUINativeProvider>
      <JoinDialog offer={current} onJoin={jest.fn()} onChooseOther={jest.fn()} />
    </HeroUINativeProvider>
  );
}

describe('JoinDialog while closing (audit #4)', () => {
  afterEach(cleanup);

  it('shows no half-filled content once the offer is gone', async () => {
    const view = await render(dialog(offer()));
    expect(await screen.findByText('C3 เพิ่งถูกเปิดไปแล้ว')).toBeTruthy();

    await view.rerender(dialog(null));

    expect(screen.queryByText(/เพิ่งถูกเปิดไปแล้ว/)).toBeNull();
    expect(screen.queryByText(/สั่งเข้าโต๊ะเดิม/)).toBeNull();
  });
});
