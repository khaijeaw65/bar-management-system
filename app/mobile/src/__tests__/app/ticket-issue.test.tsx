import React from 'react';
import { screen, fireEvent, waitFor, within, cleanup, userEvent } from '@testing-library/react-native';
import type { Ticket } from '@bar/contracts';
import TicketDetailScreen from '../../app/ticket/[ticketId]';
import { ApiError } from '../../lib/api/client';
import { getTicketDetailFixtures } from '../../mocks/tickets';
import { fixture, getCalls, newClient, posts, renderWith, resetTransport, staffBeam, transport } from '../../../test/detailHarness';

let mockParams: { ticketId?: string; orderId?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('lucide-react-native', () => ({ ChevronLeft: () => null }));

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

async function renderDetail(t: Ticket) {
  mockParams = { ticketId: t.id, orderId: t.orderId };
  transport.queue = { items: [t] };
  await renderWith(<TicketDetailScreen />, newClient(transport.queue));
  await waitFor(() => expect(screen.getByText(`#00${t.orderNumber}`)).toBeTruthy());
}

async function openSheet() {
  fireEvent.press(await screen.findByTestId('detail-report-issue'));
  await waitFor(() => expect(screen.getByTestId('issue-sheet')).toBeTruthy());
}

const press = (testID: string) => userEvent.setup().press(screen.getByTestId(testID));
const GIN = 'b0000001-0000-4000-8000-000000000005';

describe('BRIEF-060 §6 — report / resolve issue (AC 5 – 7)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    mockShow.mockClear();
    resetTransport();
  });

  afterEach(() => {
    cleanup();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
  });

  it.each(['', '   '])('AC 5: #0043 อื่นๆ with detail %j → field error, 0 POSTs, sheet open', async (note) => {
    await renderDetail(fixture(43));
    await openSheet();
    await press('issue-reason-other');
    fireEvent.changeText(screen.getByTestId('issue-note'), note);
    await press('issue-submit');
    await waitFor(() => expect(screen.getByText('กรอกรายละเอียดเมื่อเลือก อื่นๆ')).toBeTruthy());
    expect(posts()).toEqual([]);
    expect(screen.getByTestId('issue-sheet')).toBeTruthy();
  });

  it('AC 5: #0044 ของหมด + จินโทนิค → one flag-issue {reason, itemId} (no note), sheet closed, chip มีปัญหา, Alert "จินโทนิค · ของหมด"', async () => {
    const t44 = fixture(44);
    transport.onPost = async () => ({
      ...t44,
      status: 'issue',
      acceptedBy: null,
      issue: { reason: 'out_of_stock', itemId: GIN, note: null, reportedBy: staffBeam, escalatedAt: null },
    });
    await renderDetail(t44);
    await openSheet();
    const sheet = screen.getByTestId('issue-sheet');
    expect(within(sheet).getAllByTestId(/^issue-item-/)).toHaveLength(3);
    expect(within(sheet).queryByText(/โมฮิโต้/)).toBeNull();

    await press('issue-reason-out_of_stock');
    await press(`issue-item-${GIN}`);
    await press('issue-submit');

    await waitFor(() => expect(screen.queryByTestId('issue-sheet')).toBeNull());
    expect(posts()).toEqual([{ url: `/tickets/${t44.id}/flag-issue`, body: { reason: 'out_of_stock', itemId: GIN } }]);
    expect(within(screen.getByTestId('detail-status')).getByText('มีปัญหา')).toBeTruthy();
    expect(within(screen.getByTestId('detail-issue-alert')).getByText('จินโทนิค · ของหมด')).toBeTruthy();
  });

  it('AC 6: #0048 "ส่งให้ POS" → one resolve {escalate}, Chip "ส่งให้ POS แล้ว", only "แก้แล้ว ทำต่อ"', async () => {
    const t48 = fixture(48);
    const { escalatedAt } = getTicketDetailFixtures();
    transport.onPost = async () => ({ ...t48, issue: t48.issue ? { ...t48.issue, escalatedAt } : null });
    await renderDetail(t48);
    fireEvent.press(await screen.findByTestId('detail-resolve-escalate'));
    await waitFor(() => expect(screen.getByText('ส่งให้ POS แล้ว')).toBeTruthy());
    expect(posts()).toEqual([{ url: `/tickets/${t48.id}/resolve`, body: { resolution: 'escalate' } }]);
    expect(screen.queryByTestId('detail-resolve-escalate')).toBeNull();
    expect(within(screen.getByTestId('detail-resolve-substitute')).getByText('แก้แล้ว ทำต่อ')).toBeTruthy();
  });

  it.each([
    ['#0048', () => fixture(48)],
    ['#0048 escalated', () => getTicketDetailFixtures().escalated],
  ])('AC 6: %s "แก้แล้ว ทำต่อ" → one resolve {substitute}, chip "กำลังเตรียม · {resolver}"', async (_label, make) => {
    const t = make();
    transport.onPost = async () => ({ ...t, status: 'accepted', issue: null, acceptedBy: staffBeam });
    await renderDetail(t);
    fireEvent.press(await screen.findByTestId('detail-resolve-substitute'));
    await waitFor(() =>
      expect(within(screen.getByTestId('detail-status')).getByText('กำลังเตรียม · บีม')).toBeTruthy(),
    );
    expect(posts()).toEqual([{ url: `/tickets/${t.id}/resolve`, body: { resolution: 'substitute' } }]);
  });

  it('AC 7: #0044 flag → 409 → sheet open, input kept, stale Toast + queue refetch', async () => {
    transport.onPost = async () => {
      throw new ApiError(409, 'INVALID_STATE_TRANSITION', 'conflict');
    };
    await renderDetail(fixture(44));
    const queueGets = getCalls('/tickets');
    await openSheet();
    await press('issue-reason-other');
    fireEvent.changeText(screen.getByTestId('issue-note'), 'เครื่องปั่นเสีย');
    await press('issue-submit');

    await waitFor(() =>
      expect(mockShow).toHaveBeenCalledWith(
        expect.objectContaining({ variant: 'warning', label: 'ออเดอร์นี้ถูกอัปเดตจากเครื่องอื่นแล้ว' }),
      ),
    );
    await waitFor(() => expect(getCalls('/tickets')).toBeGreaterThan(queueGets));
    expect(screen.getByTestId('issue-sheet')).toBeTruthy();
    expect(screen.getByTestId('issue-note').props.value).toBe('เครื่องปั่นเสีย');
  });

  it('AC 7: #0048 resolve → 403 → read-only Toast + permissions refetch; state kept', async () => {
    transport.onPost = async () => {
      throw new ApiError(403, 'FORBIDDEN', 'forbidden');
    };
    await renderDetail(fixture(48));
    fireEvent.press(await screen.findByTestId('detail-resolve-escalate'));
    const permGets = getCalls('/me/permissions');
    await waitFor(() => expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ variant: 'warning' })));
    await waitFor(() => expect(getCalls('/me/permissions')).toBeGreaterThan(permGets));
    expect(within(screen.getByTestId('detail-status')).getByText('มีปัญหา')).toBeTruthy();
  });

  it('AC 7: network error → "บันทึกไม่สำเร็จ" Toast; sheet input kept; buttons re-enabled', async () => {
    transport.onPost = async () => {
      throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
    };
    await renderDetail(fixture(44));
    await openSheet();
    await press('issue-reason-equipment');
    await press('issue-submit');
    await waitFor(() =>
      expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ variant: 'danger', label: 'บันทึกไม่สำเร็จ' })),
    );
    expect(screen.getByTestId('issue-sheet')).toBeTruthy();
    expect(screen.getByTestId('issue-submit')).toBeEnabled();
  });
});
