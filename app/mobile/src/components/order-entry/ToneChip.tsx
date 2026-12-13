import { Chip, cn } from 'heroui-native';

export interface ToneChipProps {
  label: string;
  tone: 'neutral' | 'void';
}

/** Small status chip on menu rows and cart lines (void tone tokens `global.css:52-55`). */
export function ToneChip({ label, tone }: Readonly<ToneChipProps>) {
  return (
    <Chip
      size="sm"
      className={cn(
        'self-start rounded-full border px-2',
        tone === 'void'
          ? 'bg-status-void-bg border-status-void-border'
          : 'bg-status-neutral-bg border-status-neutral-border',
      )}
    >
      <Chip.Label
        className={cn('text-xs font-sans', tone === 'void' ? 'text-status-void-fg' : 'text-status-neutral-fg')}
      >
        {label}
      </Chip.Label>
    </Chip>
  );
}
