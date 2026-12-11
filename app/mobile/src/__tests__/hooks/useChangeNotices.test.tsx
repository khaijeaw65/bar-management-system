import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Ticket, TicketList } from '@bar/contracts';
import { useChangeNotices } from '../../hooks/useChangeNotices';
import { QUEUE_KEY } from '../../hooks/useTicketQueue';
import { getFreshMockTickets } from '../../mocks/tickets';

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

const t44 = getFreshMockTickets().items.find((t) => t.orderNumber === 44);
if (!t44) throw new Error('fixture #44');

const soldOut = (t: Ticket): Ticket => ({
  ...t,
  items: t.items.map((l, i) =>
    i === 0
      ? {
          ...l,
          cancelledAt: '2026-12-11T14:00:00.000Z',
          cancellation: {
            at: '2026-12-11T14:00:00.000Z',
            reason: 'out_of_stock',
            by: null,
            system: true,
            approvedBy: null,
            selfApproved: false,
          },
        }
      : l,
  ),
});

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderHook(() => useChangeNotices(), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  const refetchWith = async (data: TicketList) => {
    await act(async () => {
      await client.fetchQuery({ queryKey: QUEUE_KEY, queryFn: async () => data, staleTime: 0 });
    });
  };
  return { client, refetchWith };
}

describe('useChangeNotices (BRIEF-060)', () => {
  beforeEach(() => mockShow.mockClear());

  it('first load is silent; a refetch with a newly sold-out line shows one warning Toast; the same refetch again shows none', async () => {
    const { refetchWith } = setup();
    await refetchWith({ items: [t44] });
    expect(mockShow).not.toHaveBeenCalled();

    await refetchWith({ items: [soldOut(t44)] });
    expect(mockShow).toHaveBeenCalledTimes(1);
    expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ variant: 'warning', label: 'จินโทนิค หมด — ยกเลิกอัตโนมัติ 1 รายการ' }));

    await refetchWith({ items: [soldOut(t44)] });
    expect(mockShow).toHaveBeenCalledTimes(1);
  });

  it("the phone's own cache write moves the baseline without a Toast", async () => {
    const { client, refetchWith } = setup();
    await refetchWith({ items: [t44] });
    act(() => {
      client.setQueryData<TicketList>(QUEUE_KEY, { items: [soldOut(t44)] });
    });
    await refetchWith({ items: [soldOut(t44)] });
    expect(mockShow).not.toHaveBeenCalled();
  });
});
