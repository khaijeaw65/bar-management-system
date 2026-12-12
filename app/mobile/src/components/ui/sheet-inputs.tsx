import { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import type { BottomSheetScrollViewMethods } from '@gorhom/bottom-sheet';
import type { ComponentProps } from 'react';
import { cn } from 'heroui-native';
import { withUniwind } from 'uniwind';

/**
 * The only file that imports @gorhom/bottom-sheet directly (DR-061 Amendment 1).
 * gorhom lifts its sheet above the keyboard only for its own text input, and keeps
 * the focused input in view only inside its own scroll view; HeroUI's Input inside
 * a sheet stayed under the keyboard.
 */
const StyledTextInput = withUniwind(BottomSheetTextInput);

export const SheetScrollView = withUniwind(BottomSheetScrollView);
export type SheetScrollViewRef = BottomSheetScrollViewMethods;

/**
 * Same look as HeroUI's Input, backed by gorhom's sheet-aware TextInput.
 * WHY the class names are copied: they come from heroui-native 1.0.10 `Input`
 * (node_modules/heroui-native/lib/module/components/input/input.styles.js); there is no
 * prop to swap Input's inner TextInput. Re-check them on any heroui-native upgrade (docs/BACKLOG.md).
 */
export function SheetTextInput({ className, ...props }: Readonly<ComponentProps<typeof StyledTextInput>>) {
  return (
    <StyledTextInput
      {...props}
      placeholderTextColorClassName="accent-field-placeholder"
      selectionColorClassName="accent-accent"
      className={cn(
        'input__input input__input--variant-primary android:border-[1.5px] android:border-transparent',
        className,
      )}
    />
  );
}
