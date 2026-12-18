import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, type ViewProps } from 'react-native';

export type CardEntrance = 'tour' | 'step' | 'none';
export type CardTransition = 'follow' | 'instant';

type ContainerProps = Pick<ViewProps, 'children' | 'style'>;

// Motion adapters travel with the opt-in components. The core entry never
// imports Reanimated, even when the app only uses a custom entrance.
export type CardMotion = {
  Overlay?: React.ComponentType<ContainerProps & Pick<ViewProps, 'pointerEvents'>>;
  Layout: React.ComponentType<ContainerProps & { duration: number }>;
  Copy: React.ComponentType<{ stepKey: string; children: React.ReactNode; duration: number }>;
};

export type Transition = React.ComponentType<ContainerProps> & { cardMotion?: CardMotion };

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
