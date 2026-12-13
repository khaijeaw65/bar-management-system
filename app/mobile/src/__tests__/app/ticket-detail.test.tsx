import React from 'react';
import { screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react-native';
import type { Ticket } from '@bar/contracts';
import OrdersScreen from '../../app/(tabs)/orders';
import TicketDetailScreen from '../../app/ticket/[ticketId]';
import { ApiError } from '../../lib/api/client';
import { formatClock } from '../../lib/utils';
import { FIXTURE_AT, getFreshMockTickets, getTicketDetailFixtures } from '../../mocks/tickets';
import {
  fixture,
  getCalls,
  getSpy,
  newClient,
  orderOf,
  posts,
  renderWith,
  resetTransport,
  transport,
} from '../../../test/detailHarness';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: { ticketId?: string; orderId?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  useLocalSearchParams: () => mockParams,
  // useRouter: OrdersScreen mounts the order FAB, whose seat sheet navigates (BRIEF-074).
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

jest.mock('lucide-react-native', () => ({ ChevronLeft: () => null }));

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

const openParams = (t: Ticket) => ({ pathname: '/ticket/[ticketId]', params: { ticketId: t.id, orderId: t.orderId } });

async function renderDetail(t: Pick<Ticket, 'id' | 'orderId'>, cached: boolean) {
  mockParams = { ticketId: t.id, orderId: t.orderId };
  await renderWith(<TicketDetailScreen />, newClient(cached ? transport.queue : undefined));
}

/** The charge ticket of an order: no station, never in the queue. */
const chargeOf = (t: Ticket): Ticket => ({
  ...t,
  id: 'a0000001-0000-4000-8000-000000000090',
  station: null,
  status: 'sent',
  items: [],
  sentAt: FIXTURE_AT,
});

describe('BRIEF-060 §6 — ticket detail (AC 1 – 4)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    mockPush.mockClear();
    mockBack.mockClear();
    mockShow.mockClear();
    resetTransport();
  });

  afterEach(() => {
    cleanup();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
  });

  it('AC 1: tapping the #0044 card outside its button pushes detail with ticketId + orderId', async () => {
    const t44 = fixture(44);
    transport.queue = { items: [t44] };
    await renderWith(<OrdersScreen />, newClient());
    await waitFor(() => expect(screen.getByTestId('order-card')).toBeTruthy());
    fireEvent.press(screen.getByTestId('order-card'));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(openParams(t44));
  });

  it('AC 1: detail for #0044 from the queue cache — "#0044", "3 รายการ · 4 ชิ้น", 4 lines in order, โมฮิโต้ struck', async () => {
    const t44 = fixture(44);
    transport.queue = { items: [t44] };
    await renderDetail(t44, true);
    await waitFor(() => expect(screen.getByText('#0044')).toBeTruthy());
    expect(screen.getByText('3 รายการ · 4 ชิ้น')).toBeTruthy();
    const lines = screen.getAllByTestId(/^detail-line-/).map((n) => n.props.testID);
    expect(lines).toEqual(t44.items.map((i) => `detail-line-${i.id}`));
    const mojito = t44.items.find((i) => i.name === 'โมฮิโต้');
    if (!mojito) throw new Error('fixture โมฮิโต้');
    expect(screen.getByTestId(`cancelled-line-${mojito.id}`)).toBeTruthy();
    expect(getCalls(`/orders/${t44.orderId}`)).toBe(0);
  });

  it('AC 1: split order #0042 — the bar ticket shows its station "บาร์" on the seat line', async () => {
    const bar = getFreshSplit('bar');
    const food = getFreshSplit('food');
    transport.queue = { items: [bar, food] };
    await renderDetail(bar, true);
    await waitFor(() => expect(screen.getByText('#0042')).toBeTruthy());
    expect(screen.getByText(/· บาร์$/)).toBeTruthy();
  });

  it('AC 2: empty cache → one GET /orders/:id (with a charge ticket), #0044 shown, no GET /tickets', async () => {
    const t44 = fixture(44);
    transport.orders.set(t44.orderId, orderOf(t44, chargeOf(t44)));
    await renderDetail(t44, false);
    await waitFor(() => expect(screen.getByText('#0044')).toBeTruthy());
    expect(getCalls(`/orders/${t44.orderId}`)).toBe(1);
    expect(getCalls('/tickets')).toBe(0);
  });

  it('AC 2: first GET /orders rejects with a network error → Alert, "ลองอีกครั้ง" → ticket after the second GET', async () => {
    const t44 = fixture(44);
    let fail = true;
    transport.onGetOrder = () => {
      if (fail) throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
      return orderOf(t44, chargeOf(t44));
    };
    await renderDetail(t44, false);
    await waitFor(() => expect(screen.getByText('โหลดออเดอร์ไม่สำเร็จ')).toBeTruthy());
    fail = false;
    fireEvent.press(screen.getByText('ลองอีกครั้ง'));
    await waitFor(() => expect(screen.getByText('#0044')).toBeTruthy());
    expect(getCalls(`/orders/${t44.orderId}`)).toBe(2);
  });

  it('AC 2: no orderId → not-found Alert, 0 requests', async () => {
    mockParams = { ticketId: fixture(44).id };
    await renderWith(<TicketDetailScreen />, newClient());
    expect(screen.getByText('โหลดออเดอร์ไม่สำเร็จ')).toBeTruthy();
    expect(getSpy).not.toHaveBeenCalled();
  });

  it('AC 3: POS cancel "ยกเลิกโดย POS {HH:MM} น. · ลูกค้าเปลี่ยนใจ"; reason null → no " · " suffix; both struck', async () => {
    const { posCancelled } = getTicketDetailFixtures();
    const time = formatClock(FIXTURE_AT);
    transport.queue = { items: [posCancelled] };
    await renderDetail(posCancelled, true);
    await waitFor(() => expect(screen.getByText(`ยกเลิกโดย POS ${time} น. · ลูกค้าเปลี่ยนใจ`)).toBeTruthy());
    expect(screen.getByText(`ยกเลิกโดย POS ${time} น.`)).toBeTruthy();
    for (const line of posCancelled.items.filter((l) => l.cancellation)) {
      expect(screen.getByTestId(`cancelled-line-${line.id}`)).toBeTruthy();
    }
  });

  it('AC 3: system cancel → "ยกเลิก 1× ไฮเนเก้น · ของหมด (อัตโนมัติ)", struck', async () => {
    const { soldOut } = getTicketDetailFixtures();
    transport.queue = { items: [soldOut] };
    await renderDetail(soldOut, true);
    await waitFor(() => expect(screen.getByText('ยกเลิก 1× ไฮเนเก้น · ของหมด (อัตโนมัติ)')).toBeTruthy());
    const heineken = soldOut.items.find((l) => l.cancellation);
    if (!heineken) throw new Error('fixture ไฮเนเก้น');
    expect(screen.getByTestId(`cancelled-line-${heineken.id}`)).toBeTruthy();
  });

  it('AC 4: sent #0044 (order path) → "เสิร์ฟเมื่อ {HH:MM} น. · ไม่มีการทำงานต่อ", no buttons', async () => {
    const { sent } = getTicketDetailFixtures();
    transport.orders.set(sent.orderId, orderOf(sent));
    await renderDetail(sent, false);
    await waitFor(() =>
      expect(screen.getByText(`เสิร์ฟเมื่อ ${formatClock(FIXTURE_AT)} น. · ไม่มีการทำงานต่อ`)).toBeTruthy(),
    );
    expect(screen.queryByTestId('detail-action')).toBeNull();
    expect(screen.queryByTestId('detail-report-issue')).toBeNull();
  });

  it('AC 4: no orders:update_status → read-only detail string, no buttons', async () => {
    const t44 = fixture(44);
    transport.queue = { items: [t44] };
    transport.perms = { ...transport.perms, permissions: ['orders:read', 'venue:read'] };
    await renderDetail(t44, true);
    await waitFor(() => expect(screen.getByText('บัญชีนี้ดูได้อย่างเดียว — ให้ผู้จัดการตรวจสิทธิ์')).toBeTruthy());
    expect(screen.queryByTestId('detail-action')).toBeNull();
    expect(screen.queryByTestId('detail-report-issue')).toBeNull();
  });

  it('AC 4: "เสิร์ฟแล้ว" pressed in detail → router.back and the served Toast (H4)', async () => {
    const t44 = fixture(44);
    transport.queue = { items: [t44] };
    transport.onPost = async () => ({ ...t44, status: 'sent', sentAt: FIXTURE_AT });
    await renderDetail(t44, true);
    fireEvent.press(await screen.findByTestId('detail-action'));
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(posts().map((p) => p.url)).toEqual([`/tickets/${t44.id}/send`]);
    expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' }));
  });

  it('back bar returns to the queue', async () => {
    const t44 = fixture(44);
    transport.queue = { items: [t44] };
    await renderDetail(t44, true);
    fireEvent.press(await screen.findByTestId('detail-back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(within(screen.getByTestId('detail-status')).getByText('กำลังเตรียม · บีม')).toBeTruthy();
  });
});

/** #0042 is split across bar (…01) and food (…02). */
function getFreshSplit(station: 'bar' | 'food'): Ticket {
  const t = getFreshMockTickets().items.find((x) => x.orderNumber === 42 && x.station === station);
  if (!t) throw new Error(`#0042 ${station} missing`);
  return t;
}
