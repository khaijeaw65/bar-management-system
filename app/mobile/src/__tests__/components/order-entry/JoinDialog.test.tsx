import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { MyPermissions, OpenVisitResponse } from '@bar/contracts';
import { SeatSheet } from '../../../components/order-entry/SeatSheet';
import { openVisit } from '../../../lib/api/visits';
import { getMyPermissions } from '../../../lib/api/me';
import { getTables } from '../../../lib/api/tables';
import { formatClock } from '../../../lib/utils/format';
import { getFreshMockTables } from '../../../mocks/tables';
import { NEW_VISIT_ID, OPENED_AT, openAnswer } from '../../../../test/open-visit';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
}));

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

jest.mock('../../../lib/api/visits', () => ({ openVisit: jest.fn() }), { virtual: true });
jest.mock('../../../lib/api/me', () => ({ getMyPermissions: jest.fn() }));
jest.mock('../../../lib/api/tables', () => ({ ...jest.requireActual('../../../lib/api/tables'), getTables: jest.fn() }));

const openVisitMock = jest.mocked(openVisit);
const permissionsMock = jest.mocked(getMyPermissions);
const tablesMock = jest.mocked(getTables);

const granted: MyPermissions = { permissions: ['orders:read', 'orders:create', 'tables:read', 'visits:open'], groups: [] };

function renderSheet() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <HeroUINativeProvider>
      <QueryClientProvider client={queryClient}>
        <SeatSheet isOpen onClose={jest.fn()} />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

async function tapFreeC3(answer: OpenVisitResponse) {
  openVisitMock.mockResolvedValueOnce(answer);
  await renderSheet();
  const c3 = await screen.findByTestId('seat-tile-C3');
  await waitFor(() => expect(within(c3).getByText('เปิดโต๊ะและสั่ง')).toBeTruthy());
  await fireEvent.press(c3);
}

describe('JoinDialog — the seat was opened a moment ago (BRIEF-076)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockShow.mockClear();
    openVisitMock.mockReset();
    permissionsMock.mockReset();
    permissionsMock.mockResolvedValue(granted);
    tablesMock.mockReset();
    tablesMock.mockImplementation(async () => getFreshMockTables());
  });

  afterEach(cleanup);

  it('AC 2: shows opener, time and guest label before any navigation; join → menu + info Toast', async () => {
    await tapFreeC3(openAnswer({ attached: true, guestLabel: 'เอ', openedByName: 'POS-แคชเชียร์' }));

    expect(await screen.findByText('C3 เพิ่งถูกเปิดไปแล้ว')).toBeTruthy();
    expect(screen.getByText(/POS-แคชเชียร์/)).toBeTruthy();
    expect(screen.getByText(new RegExp(formatClock(OPENED_AT)))).toBeTruthy();
    expect(screen.getByText('แขก เอ')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('สั่งเข้าโต๊ะเดิม (กลุ่มเอ)'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(`/order/${NEW_VISIT_ID}?seat=C3`));
    expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ label: 'สั่งเข้าโต๊ะ C3 ของกลุ่มเอ' }));
    expect(openVisitMock).toHaveBeenCalledTimes(1);
  });

  it('AC 2: "เลือกโต๊ะอื่น" keeps the sheet, refetches /tables once and sends no second open', async () => {
    await tapFreeC3(openAnswer({ attached: true, guestLabel: 'เอ', openedByName: 'POS-แคชเชียร์' }));
    await screen.findByText('C3 เพิ่งถูกเปิดไปแล้ว');
    const seated = getFreshMockTables().items.find((entry) => entry.label === 'T3')?.currentVisit;
    if (!seated) throw new Error('fixture T3 missing');
    const callsBefore = tablesMock.mock.calls.length;
    tablesMock.mockImplementation(async () => ({
      items: getFreshMockTables().items.map((entry) => (entry.label === 'C3' ? { ...entry, currentVisit: seated } : entry)),
    }));

    await fireEvent.press(screen.getByText('เลือกโต๊ะอื่น'));

    await waitFor(() => expect(within(screen.getByTestId('seat-tile-C3')).getByText('มีแขก')).toBeTruthy());
    expect(tablesMock.mock.calls.length - callsBefore).toBe(1);
    expect(screen.getByText('สั่งให้โต๊ะไหน?')).toBeTruthy();
    expect(screen.queryByText('C3 เพิ่งถูกเปิดไปแล้ว')).toBeNull();
    expect(openVisitMock).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('AC 3: no guest label and no opener → plain button, no opener row, no "null"', async () => {
    await tapFreeC3(openAnswer({ attached: true, guestLabel: null, openedByName: null }));

    expect(await screen.findByText('C3 เพิ่งถูกเปิดไปแล้ว')).toBeTruthy();
    expect(screen.getByText('สั่งเข้าโต๊ะเดิม')).toBeTruthy();
    expect(screen.queryByText(/เปิดโดย/)).toBeNull();
    expect(screen.queryByText(/null/)).toBeNull();
    expect(screen.queryByText(/undefined/)).toBeNull();
  });
});
