import React from 'react';
import { screen, fireEvent, waitFor, within, cleanup, userEvent } from '@testing-library/react-native';
import type { Ticket } from '@bar/contracts';
import TicketDetailScreen from '../../app/ticket/[ticketId]';
import { ApiError } from '../../lib/api/client';
import { at, fixture, newClient, posts, renderWith, resetTransport, staffBeam, transport } from '../../../test/detailHarness';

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

/** #0044 accepted with 3 active lines + 1 cancelled. */
const accepted = (): Ticket => fixture(44);
const firstActive = (t: Ticket) => {
  const line = t.items.find((i) => i.cancelledAt === null);
  if (!line) throw new Error('no active line');
  return line;
};

const flagged = (t: Ticket, itemId: string | null): Ticket => ({
  ...t,
  status: 'issue',
  issue: { reason: 'out_of_stock', itemId, note: null, reportedBy: staffBeam, escalatedAt: null },
});

async function openSheet() {
  await waitFor(() => expect(screen.getByTestId('detail-report-issue')).toBeTruthy());
  fireEvent.press(screen.getByTestId('detail-report-issue'));
  await waitFor(() => expect(screen.getByTestId('issue-sheet')).toBeTruthy());
}

describe('BRIEF-060 — report / resolve issue (AC-5 … AC-7)', () => {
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

  it('AC-5: the sheet lists reasons and only the non-cancelled lines', async () => {
    const t = accepted();
    await renderDetail(t);
    await openSheet();
    const sheet = screen.getByTestId('issue-sheet');
    expect(within(sheet).getByText('ของหมด')).toBeTruthy();
    expect(within(sheet).getByText('อุปกรณ์มีปัญหา')).toBeTruthy();
    expect(within(sheet).getByText('อื่นๆ')).toBeTruthy();
    expect(within(sheet).getByText('รายการที่มีปัญหา (ไม่บังคับ)')).toBeTruthy();
    for (const line of t.items) {
      const option = within(sheet).queryByTestId(`issue-item-${line.id}`);
      if (line.cancelledAt === null) expect(option).toBeTruthy();
      else expect(option).toBeNull();
    }
  });

  it('AC-5: อื่นๆ with empty detail → field error and no request', async () => {
    await renderDetail(accepted());
    await openSheet();
    await userEvent.setup().press(screen.getByTestId('issue-reason-other'));
    fireEvent.changeText(screen.getByTestId('issue-note'), '   ');
    await userEvent.setup().press(screen.getByTestId('issue-submit'));

    await waitFor(() => expect(screen.getByText('กรอกรายละเอียดเมื่อเลือก อื่นๆ')).toBeTruthy());
    expect(posts()).toEqual([]);
    expect(screen.getByTestId('issue-sheet')).toBeTruthy();
  });

  it('AC-5: ของหมด + one line → exactly one flag-issue { reason, itemId }, sheet closes, chip มีปัญหา, Alert "{item} · ของหมด"', async () => {
    const t = accepted();
    const line = firstActive(t);
    transport.onPost = async () => flagged(t, line.id);
    await renderDetail(t);
    await openSheet();
    await userEvent.setup().press(screen.getByTestId('issue-reason-out_of_stock'));
    await userEvent.setup().press(screen.getByTestId(`issue-item-${line.id}`));
    await userEvent.setup().press(screen.getByTestId('issue-submit'));

    await waitFor(() => expect(screen.queryByTestId('issue-sheet')).toBeNull());
    expect(posts()).toEqual([{ url: `/tickets/${t.id}/flag-issue`, body: { reason: 'out_of_stock', itemId: line.id } }]);
    expect(within(screen.getByTestId('detail-status')).getByText('มีปัญหา')).toBeTruthy();
    const alert = screen.getByTestId('detail-issue-alert');
    expect(within(alert).getByText('มีปัญหากับออเดอร์นี้')).toBeTruthy();
    expect(within(alert).getByText(`${line.name} · ของหมด`)).toBeTruthy();
  });

  it('AC-5: "ยกเลิก" closes the sheet without a request', async () => {
    await renderDetail(accepted());
    await openSheet();
    await userEvent.setup().press(screen.getByTestId('issue-cancel'));
    await waitFor(() => expect(screen.queryByTestId('issue-sheet')).toBeNull());
    expect(posts()).toEqual([]);
  });

  it('AC-6: issue ticket → "ส่งให้ POS" sends one resolve {escalate}, badge shows, only "แก้แล้ว ทำต่อ" remains', async () => {
    const t = flagged(accepted(), null);
    const escalated: Ticket = { ...t, issue: t.issue ? { ...t.issue, escalatedAt: at(21, 0) } : null };
    transport.onPost = async () => escalated;
    await renderDetail(t);

    expect(await screen.findByText('การลบหรือยกเลิกรายการทำที่ POS')).toBeTruthy();
    fireEvent.press(screen.getByTestId('detail-resolve-escalate'));
    await waitFor(() => expect(screen.getByText('ส่งให้ POS แล้ว')).toBeTruthy());
    expect(posts()).toEqual([{ url: `/tickets/${t.id}/resolve`, body: { resolution: 'escalate' } }]);
    expect(screen.queryByTestId('detail-resolve-escalate')).toBeNull();
    expect(within(screen.getByTestId('detail-resolve-substitute')).getByText('แก้แล้ว ทำต่อ')).toBeTruthy();
  });

  it('AC-6: "แก้แล้ว ทำต่อ" sends one resolve {substitute} → chip กำลังเตรียม', async () => {
    const t = flagged(accepted(), null);
    transport.onPost = async () => ({ ...t, status: 'accepted', issue: null });
    await renderDetail(t);

    fireEvent.press(await screen.findByTestId('detail-resolve-substitute'));
    await waitFor(() =>
      expect(within(screen.getByTestId('detail-status')).getByText(/^กำลังเตรียม/)).toBeTruthy(),
    );
    expect(posts()).toEqual([{ url: `/tickets/${t.id}/resolve`, body: { resolution: 'substitute' } }]);
    expect(screen.queryByTestId('detail-issue-alert')).toBeNull();
  });

  it('AC-6: an already-escalated ticket opens in the escalated view', async () => {
    const t = flagged(accepted(), null);
    await renderDetail({ ...t, issue: t.issue ? { ...t.issue, escalatedAt: at(21, 0) } : null });
    expect(screen.getByText('ส่งให้ POS แล้ว')).toBeTruthy();
    expect(await screen.findByTestId('detail-resolve-substitute')).toBeTruthy();
    expect(screen.queryByTestId('detail-resolve-escalate')).toBeNull();
  });

  it('AC-7: 409 on flag → sheet stays open with its input + M3 warning Toast', async () => {
    transport.onPost = async () => {
      throw new ApiError(409, 'INVALID_STATE_TRANSITION', 'conflict');
    };
    await renderDetail(accepted());
    await openSheet();
    await userEvent.setup().press(screen.getByTestId('issue-reason-other'));
    fireEvent.changeText(screen.getByTestId('issue-note'), 'เครื่องปั่นเสีย');
    await userEvent.setup().press(screen.getByTestId('issue-submit'));

    await waitFor(() =>
      expect(mockShow).toHaveBeenCalledWith(
        expect.objectContaining({ variant: 'warning', label: 'ออเดอร์นี้ถูกอัปเดตจากเครื่องอื่นแล้ว' }),
      ),
    );
    expect(posts()).toEqual([
      { url: expect.stringMatching(/\/flag-issue$/), body: { reason: 'other', note: 'เครื่องปั่นเสีย' } },
    ]);
    expect(screen.getByTestId('issue-sheet')).toBeTruthy();
    expect(screen.getByTestId('issue-note').props.value).toBe('เครื่องปั่นเสีย');
  });

  it('AC-7: network error on flag → sheet stays open + danger Toast "บันทึกไม่สำเร็จ"', async () => {
    transport.onPost = async () => {
      throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
    };
    await renderDetail(accepted());
    await openSheet();
    await userEvent.setup().press(screen.getByTestId('issue-reason-equipment'));
    await userEvent.setup().press(screen.getByTestId('issue-submit'));

    await waitFor(() =>
      expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ variant: 'danger', label: 'บันทึกไม่สำเร็จ' })),
    );
    expect(screen.getByTestId('issue-sheet')).toBeTruthy();
  });

  it('AC-7: 409 / network on resolve → buttons and issue state unchanged + Toast', async () => {
    const t = flagged(accepted(), null);
    transport.onPost = async () => {
      throw new ApiError(409, 'CONFLICT', 'ใบงานนี้ส่งให้ POS แล้ว');
    };
    await renderDetail(t);
    fireEvent.press(await screen.findByTestId('detail-resolve-escalate'));
    await waitFor(() => expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ variant: 'warning' })));
    expect(screen.getByTestId('detail-resolve-escalate')).toBeTruthy();
    expect(screen.getByTestId('detail-resolve-substitute')).toBeTruthy();

    mockShow.mockClear();
    transport.onPost = async () => {
      throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
    };
    fireEvent.press(screen.getByTestId('detail-resolve-substitute'));
    await waitFor(() =>
      expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ variant: 'danger', label: 'บันทึกไม่สำเร็จ' })),
    );
    expect(within(screen.getByTestId('detail-status')).getByText('มีปัญหา')).toBeTruthy();
  });
});
