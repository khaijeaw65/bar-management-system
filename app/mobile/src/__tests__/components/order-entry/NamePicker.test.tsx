import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { HeroUINativeProvider } from 'heroui-native';
import { NamePicker } from '../../../components/order-entry/NamePicker';

// Holds the chosen name like ItemForm does, so the test reads what the picker commits.
function Harness({ names }: Readonly<{ names: string[] }>) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <HeroUINativeProvider>
      <NamePicker names={names} value={value} onChange={setValue} />
    </HeroUINativeProvider>
  );
}

describe('NamePicker', () => {
  it('adds a new trimmed name and selects it', async () => {
    await render(<Harness names={['Ploy']} />);
    await fireEvent.press(screen.getByText('+ ชื่อใหม่'));
    await fireEvent.changeText(screen.getByPlaceholderText('ชื่อลูกค้า'), '  Mint  ');
    await fireEvent.press(screen.getByText('ตกลง'));

    expect(screen.queryByPlaceholderText('ชื่อลูกค้า')).toBeNull();
    expect(screen.getByText('Mint')).toBeTruthy();
    expect(screen.getByText('+ ชื่อใหม่')).toBeTruthy();
  });

  it('keeps no name when the new name is blank', async () => {
    await render(<Harness names={[]} />);
    await fireEvent.press(screen.getByText('+ ชื่อใหม่'));
    await fireEvent.changeText(screen.getByPlaceholderText('ชื่อลูกค้า'), '   ');
    await fireEvent(screen.getByPlaceholderText('ชื่อลูกค้า'), 'submitEditing');

    expect(screen.queryByPlaceholderText('ชื่อลูกค้า')).toBeNull();
    expect(screen.getByText('+ ชื่อใหม่')).toBeTruthy();
  });
});
