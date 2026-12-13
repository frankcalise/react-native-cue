import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, type ViewProps } from 'react-native';

export type Transition = React.ComponentType<Pick<ViewProps, 'children' | 'style'>>;

// Share one native/media-query listener between providers and custom cards.
const listeners = new Set<() => void>();
let reduced = true;
let stop: (() => void) | undefined;

function publish(value: boolean) {
  reduced = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    let current = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      current = false;
      publish(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => {
        if (current) publish(value);
      },
      () => {
        /* Keep the motionless fallback. */
      },
    );
    stop = () => {
      current = false;
      subscription?.remove();
      reduced = true;
    };
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      stop?.();
      stop = undefined;
    }
  };
}

/** Default to still until the OS preference is known, including during SSR. */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribe,
    () => reduced,
    () => true,
  );
}
