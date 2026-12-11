import React from 'react';
import { screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react-native';
import type { Ticket } from '@bar/contracts';
import OrdersScreen from '../../app/(tabs)/orders';
import TicketDetailScreen from '../../app/ticket/[ticketId]';
import { ApiError } from '../../lib/api/client';
import {
  at,
  fixture,
  getCalls,
  getSpy,
  newClient,
  orderOf,
  posts,
  renderWith,
  resetTransport,
  staffBeam,
  transport,
} from '../../../test/detailHarness';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: { ticketId?: string; orderId?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('lucide-react-native', () => ({ ChevronLeft: () => null }));

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

const openParams = (t: Ticket) => ({ pathname: '/ticket/[ticketId]', params: { ticketId: t.id, orderId: t.orderId } });

async function renderDetail(t: Ticket, cached: boolean) {
  mockParams = { ticketId: t.id, orderId: t.orderId };
  const client = newClient(cached ? transport.queue : undefined);
  await renderWith(<TicketDetailScreen />, client);
}

/** #0044 T3: 4 lines in entry order, the 3rd cancelled by the POS at 20:41 (guest changed). */
function ticket44(): Ticket {
  const t = fixture(44);
  return {
    ...t,
    items: t.items.map((line) =>
      line.cancellation
        ? { ...line, cancelledAt: at(20, 41), cancellation: { ...line.cancellation, at: at(20, 41) } }
        : line,
    ),
  };
}

describe('BRIEF-060 — ticket detail (AC-1 … AC-4, AC-9)', () => {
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

  it('AC-1: tapping a card outside its button opens detail; the button still acts without opening it', async () => {
    const pending: Ticket = { ...fixture(44), status: 'pending', acceptedBy: null };
    transport.queue = { items: [pending] };
    transport.onPost = async () => ({ ...pending, status: 'accepted', acceptedBy: staffBeam });

    await renderWith(<OrdersScreen />);
    await waitFor(() => expect(screen.getByTestId(`order-card-press-${pending.id}`)).toBeTruthy());

    fireEvent.press(screen.getByTestId(`ticket-action-${pending.id}`));
    await waitFor(() => expect(posts().map((p) => p.url)).toEqual([`/tickets/${pending.id}/accept`]));
    expect(mockPush).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId(`order-card-press-${pending.id}`));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(openParams(pending));
  });

  it('AC-1: detail from the queue cache — header, seat line, chip, "n รายการ · m ชิ้น" and every line in entry order', async () => {
    const t = ticket44();
    transport.queue = { items: [t] };
    await renderDetail(t, true);

    await waitFor(() => expect(screen.getByText('#0044')).toBeTruthy());
    expect(screen.getByText('T3 · เจน')).toBeTruthy();
    expect(within(screen.getByTestId('detail-status')).getByText('กำลังเตรียม · บีม')).toBeTruthy();
    expect(screen.getByText('3 รายการ · 4 ชิ้น')).toBeTruthy();
    const lines = screen.getAllByTestId(/^detail-line-/).map((n) => n.props.testID);
    expect(lines).toEqual(t.items.map((i) => `detail-line-${i.id}`));
    expect(screen.getByText('2× วิสกี้โซดา · แก้ว')).toBeTruthy();
    expect(screen.getAllByText('สั่งโดย เจน').length).toBeGreaterThan(0);
    expect(getCalls(`/orders/${t.orderId}`)).toBe(0);
  });

  it('AC-1: modifiers and notes are shown on the line', async () => {
    const base = fixture(48);
    const t: Ticket = {
      ...base,
      status: 'accepted',
      issue: null,
      items: base.items.map((i) => ({
        ...i,
        modifiers: [{ optionId: 'f1000001-0000-4000-8000-000000000001', name: 'ไม่ใส่น้ำแข็ง', priceDelta: '0.00' }],
      })),
    };
    transport.queue = { items: [t] };
    await renderDetail(t, true);
    await waitFor(() => expect(screen.getByText('2× โมฮิโต้ · แก้ว')).toBeTruthy());
    expect(screen.getByText('ไม่ใส่น้ำแข็ง')).toBeTruthy();
    expect(screen.getByText('หมายเหตุ: หวานน้อย')).toBeTruthy();
  });

  it('AC-2: not in the queue cache → GET /orders/:orderId once and shows that ticket', async () => {
    const t = ticket44();
    transport.queue = { items: [] };
    transport.orders.set(t.orderId, orderOf(t));
    await renderDetail(t, false);

    await waitFor(() => expect(screen.getByText('#0044')).toBeTruthy());
    expect(getCalls(`/orders/${t.orderId}`)).toBe(1);
  });

  it('AC-2: loading state, then network error → Alert + "ลองอีกครั้ง" retries', async () => {
    const t = ticket44();
    transport.queue = { items: [] };
    let fail = true;
    transport.onGetOrder = () => {
      if (fail) throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
      return orderOf(t);
    };
    await renderDetail(t, false);

    expect(screen.getByTestId('detail-loading')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('โหลดออเดอร์ไม่สำเร็จ')).toBeTruthy());
    fail = false;
    fireEvent.press(screen.getByText('ลองอีกครั้ง'));
    await waitFor(() => expect(screen.getByText('#0044')).toBeTruthy());
    expect(getCalls(`/orders/${t.orderId}`)).toBe(2);
  });

  it('AC-3: POS cancel → "ยกเลิกโดย POS {เวลา} · {สาเหตุ}", system cancel → "ยกเลิก · ของหมด (อัตโนมัติ)", both struck', async () => {
    const t = ticket44();
    const [first, second, posLine, fourth] = t.items;
    if (!first || !second || !posLine || !fourth) throw new Error('fixture lines');
    const systemLine = {
      ...fourth,
      cancelledAt: at(21, 5),
      cancellation: { at: at(21, 5), reason: 'out_of_stock', by: null, system: true, approvedBy: null, selfApproved: false },
    };
    const withSystem: Ticket = { ...t, items: [first, second, posLine, systemLine] };
    transport.queue = { items: [withSystem] };
    await renderDetail(withSystem, true);

    await waitFor(() => expect(screen.getByText('ยกเลิกโดย POS 20:41 · ลูกค้าเปลี่ยนใจ')).toBeTruthy());
    expect(screen.getByText('ยกเลิก · ของหมด (อัตโนมัติ)')).toBeTruthy();
    expect(screen.getByTestId(`cancelled-line-${posLine.id}`)).toBeTruthy();
    expect(screen.getByTestId(`cancelled-line-${systemLine.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`cancelled-line-${first.id}`)).toBeNull();
    expect(screen.getByText('2 รายการ · 3 ชิ้น')).toBeTruthy();
  });

  it('AC-4: sent ticket → "เสิร์ฟเมื่อ {เวลา} น. · ไม่มีการทำงานต่อ" and no buttons', async () => {
    const t: Ticket = { ...ticket44(), status: 'sent', sentAt: at(20, 41) };
    transport.queue = { items: [] };
    transport.orders.set(t.orderId, orderOf(t));
    await renderDetail(t, false);

    await waitFor(() => expect(screen.getByText('เสิร์ฟเมื่อ 20:41 น. · ไม่มีการทำงานต่อ')).toBeTruthy());
    expect(screen.queryByTestId('detail-action')).toBeNull();
    expect(screen.queryByTestId('detail-report-issue')).toBeNull();
  });

  it('AC-4: footer has the next step + "รายงานปัญหา"', async () => {
    const t = ticket44();
    transport.queue = { items: [t] };
    await renderDetail(t, true);
    await waitFor(() => expect(within(screen.getByTestId('detail-action')).getByText('เสิร์ฟแล้ว')).toBeTruthy());
    expect(within(screen.getByTestId('detail-report-issue')).getByText('รายงานปัญหา')).toBeTruthy();
  });

  it('AC-4: without orders:update_status → no buttons + read-only notice', async () => {
    const t = ticket44();
    transport.queue = { items: [t] };
    transport.perms = { ...transport.perms, permissions: ['orders:read', 'venue:read'] };
    await renderDetail(t, true);
    await waitFor(() => expect(screen.getByText('บัญชีนี้ดูได้อย่างเดียว — ให้ผู้จัดการตรวจสิทธิ์')).toBeTruthy());
    expect(screen.queryByTestId('detail-action')).toBeNull();
    expect(screen.queryByTestId('detail-report-issue')).toBeNull();
  });

  it('AC-4: the footer step acts from detail (same M3 rule)', async () => {
    const t = ticket44();
    transport.queue = { items: [t] };
    transport.onPost = async () => ({ ...t, status: 'sent', sentAt: at(20, 50) });
    transport.orders.set(t.orderId, orderOf({ ...t, status: 'sent', sentAt: at(20, 50) }));
    await renderDetail(t, true);
    await waitFor(() => expect(screen.getByTestId('detail-action')).toBeTruthy());
    fireEvent.press(screen.getByTestId('detail-action'));
    await waitFor(() => expect(posts().map((p) => p.url)).toEqual([`/tickets/${t.id}/send`]));
    expect(await screen.findByText('เสิร์ฟเมื่อ 20:50 น. · ไม่มีการทำงานต่อ')).toBeTruthy();
    expect(screen.queryByTestId('detail-action')).toBeNull();
    expect(screen.queryByTestId('detail-report-issue')).toBeNull();
    expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' }));
  });

  it('a link without a valid orderId → load-failed Alert, no retry, no request', async () => {
    const t = ticket44();
    mockParams = { ticketId: t.id };
    await renderWith(<TicketDetailScreen />, newClient());
    expect(screen.getByText('โหลดออเดอร์ไม่สำเร็จ')).toBeTruthy();
    expect(screen.queryByText('ลองอีกครั้ง')).toBeNull();
    expect(screen.getByTestId('detail-back')).toBeTruthy();
    expect(getSpy).not.toHaveBeenCalled();
  });

  it('AC-9: an issue card shows "ดูปัญหา", which opens detail', async () => {
    const issue = fixture(48);
    transport.queue = { items: [issue] };
    await renderWith(<OrdersScreen />);

    await waitFor(() => expect(screen.getByTestId(`ticket-view-issue-${issue.id}`)).toBeTruthy());
    expect(within(screen.getByTestId(`ticket-view-issue-${issue.id}`)).getByText('ดูปัญหา')).toBeTruthy();
    fireEvent.press(screen.getByTestId(`ticket-view-issue-${issue.id}`));
    expect(mockPush).toHaveBeenCalledWith(openParams(issue));
  });

  it('back bar returns to the queue', async () => {
    const t = ticket44();
    transport.queue = { items: [t] };
    await renderDetail(t, true);
    await waitFor(() => expect(screen.getByTestId('detail-back')).toBeTruthy());
    fireEvent.press(screen.getByTestId('detail-back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
