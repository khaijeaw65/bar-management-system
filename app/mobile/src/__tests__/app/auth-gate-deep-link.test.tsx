import React from 'react';
import { render, waitFor, cleanup } from '@testing-library/react-native';
import { AuthGate } from '../../components/auth/AuthGate';
import { resetSession } from '../../lib/auth/session';

const mockReplace = jest.fn();
let mockSegments: string[] = [];

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useSegments: () => mockSegments,
  Stack: Object.assign(({ children }: { children: React.ReactNode }) => children, { Screen: () => null }),
}));

// BRIEF-074 B6 O3: a signed-out deep link outside (tabs) must land on login too.
describe('AuthGate — signed out outside (tabs)', () => {
  beforeEach(() => {
    resetSession();
    mockReplace.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it.each([[['order', '[visitId]']], [['ticket', '[ticketId]']]])('redirects %j to /login', async (segments) => {
    mockSegments = segments;
    await render(<AuthGate />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login');
    });
  });

  it('stays on the login route', async () => {
    mockSegments = ['login'];
    await render(<AuthGate />);

    await waitFor(() => {
      expect(mockReplace).not.toHaveBeenCalled();
    });
  });
});
