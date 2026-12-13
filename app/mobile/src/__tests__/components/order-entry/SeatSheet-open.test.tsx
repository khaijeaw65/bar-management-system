import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { MyPermissions, OpenVisitResponse, PermissionCode } from '@bar/contracts';
import { SeatSheet } from '../../../components/order-entry/SeatSheet';
import { ApiError } from '../../../lib/api/client';
import { openVisit } from '../../../lib/api/visits';
import { getMyPermissions } from '../../../lib/api/me';
import { getTables } from '../../../lib/api/tables';
import { getFreshMockTables } from '../../../mocks/tables';
import { C3_SEAT_ID, NEW_VISIT_ID, openAnswer } from '../../../../test/open-visit';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
}));

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

// BRIEF-076 §6: the API module does not exist yet at the lock, so it is mocked as a virtual module.
jest.mock('../../../lib/api/visits', () => ({ openVisit: jest.fn() }), { virtual: true });
jest.mock('../../../lib/api/me', () => ({ getMyPermissions: jest.fn() }));
jest.mock('../../../lib/api/tables', () => ({ ...jest.requireActual('../../../lib/api/tables'), getTables: jest.fn() }));

const openVisitMock = jest.mocked(openVisit);
const permissionsMock = jest.mocked(getMyPermissions);
const tablesMock = jest.mocked(getTables);

const BASE: PermissionCode[] = ['orders:read', 'orders:create', 'tables:read'];
function permissions(codes: PermissionCode[]): MyPermissions {
  return { permissions: codes, groups: [] };
}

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

const disabled = (testID: string) => screen.getByTestId(testID).props.accessibilityState?.disabled === true;

describe('SeatSheet — open a free seat (BRIEF-076)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockShow.mockClear();
    openVisitMock.mockReset();
    permissionsMock.mockReset();
    permissionsMock.mockResolvedValue(permissions([...BASE, 'visits:open']));
    tablesMock.mockReset();
    tablesMock.mockImplementation(async () => getFreshMockTables());
  });

  afterEach(cleanup);

  it('AC 1: one POST with via "app", spinner on C3, other tiles disabled, then menu + success Toast', async () => {
    let resolveOpen: (value: OpenVisitResponse) => void = () => undefined;
    openVisitMock.mockReturnValueOnce(
      new Promise<OpenVisitResponse>((resolve) => {
        resolveOpen = resolve;
      }),
    );
    await renderSheet();
    const c3 = await screen.findByTestId('seat-tile-C3');
    await waitFor(() => expect(within(c3).getByText('เปิดโต๊ะและสั่ง')).toBeTruthy());

    await fireEvent.press(c3);
    await fireEvent.press(c3); // double tap must not send a second request

    expect(openVisitMock).toHaveBeenCalledTimes(1);
    expect(openVisitMock).toHaveBeenCalledWith({ tableSeatId: C3_SEAT_ID, via: 'app' });
    expect(within(screen.getByTestId('seat-tile-C3')).getByText('กำลังเปิด…')).toBeTruthy();
    expect(disabled('seat-tile-T5')).toBe(true);
    expect(disabled('seat-tile-T3')).toBe(true);
    expect(mockPush).not.toHaveBeenCalled();

    await act(async () => {
      resolveOpen(openAnswer({ attached: false }));
    });
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(`/order/${NEW_VISIT_ID}?seat=C3`));
    expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ label: 'เปิดโต๊ะ C3 แล้ว' }));
  });

  it('AC 4: without visits:open the free tiles stay locked with the notice and send nothing', async () => {
    permissionsMock.mockResolvedValue(permissions(BASE));
    await renderSheet();
    const c3 = await screen.findByTestId('seat-tile-C3');
    await waitFor(() => expect(permissionsMock).toHaveBeenCalled());
    expect(within(c3).getByText('ให้ POS เปิด')).toBeTruthy();
    expect(screen.getByText('บัญชีนี้สั่งได้เฉพาะโต๊ะที่เปิดแล้ว — โต๊ะว่างให้ POS หรือผู้จัดการเปิด')).toBeTruthy();
    await fireEvent.press(c3);
    expect(openVisitMock).not.toHaveBeenCalled();
  });

  it('AC 4: a 403 locks the free tiles, shows a Toast and refetches permissions once', async () => {
    openVisitMock.mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN', 'forbidden'));
    await renderSheet();
    const c3 = await screen.findByTestId('seat-tile-C3');
    await waitFor(() => expect(within(c3).getByText('เปิดโต๊ะและสั่ง')).toBeTruthy());
    const before = permissionsMock.mock.calls.length;
    permissionsMock.mockResolvedValue(permissions(BASE)); // the server has revoked visits:open

    await fireEvent.press(c3);

    await waitFor(() => expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ label: 'บัญชีนี้เปิดโต๊ะไม่ได้แล้ว' })));
    await waitFor(() => expect(within(screen.getByTestId('seat-tile-C3')).getByText('ให้ POS เปิด')).toBeTruthy());
    expect(permissionsMock.mock.calls.length - before).toBe(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('AC 4: a network error shows a Toast, the sheet stays and the tile is enabled again', async () => {
    openVisitMock.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'Network Error'));
    await renderSheet();
    const c3 = await screen.findByTestId('seat-tile-C3');
    await waitFor(() => expect(within(c3).getByText('เปิดโต๊ะและสั่ง')).toBeTruthy());

    await fireEvent.press(c3);

    await waitFor(() => expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ label: 'เปิดโต๊ะไม่สำเร็จ ลองอีกครั้ง' })));
    expect(screen.getByText('สั่งให้โต๊ะไหน?')).toBeTruthy();
    expect(within(screen.getByTestId('seat-tile-C3')).getByText('เปิดโต๊ะและสั่ง')).toBeTruthy();
    expect(disabled('seat-tile-C3')).toBe(false);
    expect(mockPush).not.toHaveBeenCalled();
  });
});
