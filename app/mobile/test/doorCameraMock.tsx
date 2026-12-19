import React, { useEffect, useReducer } from 'react';
import { View } from 'react-native';

/** BRIEF-148: `expo-camera` stub for the door screens — the tests drive permission and QR reads. */
export type MockPermission = { granted: boolean; canAskAgain: boolean; status: string } | null;

const GRANTED: MockPermission = { granted: true, canAskAgain: true, status: 'granted' };
export const DENIED: MockPermission = { granted: false, canAskAgain: false, status: 'denied' };
export const ASKABLE: MockPermission = { granted: false, canAskAgain: true, status: 'undetermined' };

const state: {
  permission: MockPermission;
  afterRequest: MockPermission;
  onScan: ((event: { data: string; type: string }) => void) | undefined;
} = { permission: GRANTED, afterRequest: GRANTED, onScan: undefined };
const listeners = new Set<() => void>();

export const requestPermission = jest.fn(async () => {
  state.permission = state.afterRequest;
  listeners.forEach((fn) => fn());
  return state.permission;
});

export function resetCamera(): void {
  state.permission = GRANTED;
  state.afterRequest = GRANTED;
  state.onScan = undefined;
  requestPermission.mockClear();
}

export function setPermission(permission: MockPermission, afterRequest: MockPermission = permission): void {
  state.permission = permission;
  state.afterRequest = afterRequest;
}

/** A QR read; ignored while no camera is mounted or the screen passed no handler. */
export function scan(data: string): void {
  state.onScan?.({ data, type: 'qr' });
}

export function CameraView(props: { onBarcodeScanned?: (event: { data: string; type: string }) => void; children?: React.ReactNode }) {
  state.onScan = props.onBarcodeScanned;
  useEffect(
    () => () => {
      state.onScan = undefined;
    },
    [],
  );
  return <View testID="door-camera">{props.children}</View>;
}

export function useCameraPermissions(): [MockPermission, typeof requestPermission, () => Promise<MockPermission>] {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);
  return [state.permission, requestPermission, async () => state.permission];
}
