import { useLayoutEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, type Text, type View } from 'react-native';
import type { Step } from './types';

export type FocusRef = React.RefObject<
  React.ComponentRef<typeof View> | React.ComponentRef<typeof Text> | null
>;

// Wait for the closing menu and the card entrance to release native focus.
// Resolve the ref at delivery time and cancel on unmount or a step change.
function scheduleFocus(ref: FocusRef) {
  if (Platform.OS === 'web') return;
  const timer = setTimeout(() => {
    if (ref.current) AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus');
  }, 350);
  return () => clearTimeout(timer);
}

/** Attach this ref to the accessible heading in a custom card. */
export function useCueFocus(
  step: Step,
): React.RefObject<React.ComponentRef<typeof Text> | null> {
  const ref = useRef<React.ComponentRef<typeof Text>>(null);
  useLayoutEffect(() => scheduleFocus(ref), [step]);
  return ref;
}

export function useReturnFocus(ref: FocusRef | undefined, running: boolean, visible: boolean) {
  const hadFocus = useRef(false);
  useLayoutEffect(() => {
    if (running) hadFocus.current = visible;
  }, [running, visible]);
  useLayoutEffect(() => {
    if (running || !hadFocus.current || !ref) return;
    hadFocus.current = false;
    return scheduleFocus(ref);
  }, [running, ref]);
}
