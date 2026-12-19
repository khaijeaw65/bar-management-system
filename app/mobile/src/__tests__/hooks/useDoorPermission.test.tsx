import { renderHook, waitFor } from '@testing-library/react-native';
import { useDoorPermission } from '../../hooks/useDoorPermission';
import { ASKABLE, DENIED, requestPermission, resetCamera, setPermission } from '../../../test/doorCameraMock';

jest.mock('expo-camera', () => jest.requireActual('../../../test/doorCameraMock'));

describe('useDoorPermission (BRIEF-148 audit #1, P-5)', () => {
  beforeEach(() => resetCamera());

  it('loading until the permission is known, granted when it is', async () => {
    setPermission(null);
    const loading = await renderHook(() => useDoorPermission());
    expect(loading.result.current).toBe('loading');
    resetCamera();
    const granted = await renderHook(() => useDoorPermission());
    expect(granted.result.current).toBe('granted');
  });

  it('a refusal that leaves canAskAgain true (Android first "Don\'t allow") is denied after the one request', async () => {
    setPermission(ASKABLE, { granted: false, canAskAgain: true, status: 'denied' });
    const { result } = await renderHook(() => useDoorPermission());
    await waitFor(() => expect(result.current).toBe('denied'));
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it('a refusal for good is denied without asking', async () => {
    setPermission(DENIED);
    const { result } = await renderHook(() => useDoorPermission());
    expect(result.current).toBe('denied');
    expect(requestPermission).not.toHaveBeenCalled();
  });
});
