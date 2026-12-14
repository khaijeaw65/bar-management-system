import { act } from '@testing-library/react-native';
import { MenuItemListSchema, type MenuItem, type MenuItemList } from '@bar/contracts';
import { mockMenuItems } from '../src/mocks/menu';
import type { FakeSocket } from './fakeSocket';
import { itemId } from './order-entry';

/** BRIEF-095 acceptance helpers: live menu data, fake-socket events and fake time. */
export const MENU_ITEMS_KEY = ['menu', 'items'];

/** The CD-14 menu with named items patched — schema-checked. */
export function menuWith(patches: Record<string, Partial<MenuItem>>): MenuItemList {
  const missing = Object.keys(patches).filter((name) => !mockMenuItems.items.some((item) => item.name === name));
  if (missing.length > 0) throw new Error(`items missing: ${missing.join(', ')}`);
  return MenuItemListSchema.parse({ items: mockMenuItems.items.map((item) => ({ ...item, ...patches[item.name] })) });
}

export const soldOut: Partial<MenuItem> = { availableNow: false, unavailableReason: 'sold_out' };

export async function advance(ms: number): Promise<void> {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

export async function fire(sockets: FakeSocket[], event: string, ...args: unknown[]): Promise<void> {
  const socket = sockets[sockets.length - 1];
  if (!socket) throw new Error('socket not created');
  await act(async () => socket.fire(event, ...args));
  await advance(0);
}

export async function fireSoldOut(sockets: FakeSocket[], name: string): Promise<void> {
  await fire(sockets, 'menu.availability_changed', {
    menuItemId: itemId(name),
    name,
    isAvailable: false,
    reason: 'sold_out',
    autoVoided: [],
    notVoided: [],
  });
}
