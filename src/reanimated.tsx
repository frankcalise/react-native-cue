// Optional entry point. Never re-export it from the main module.
import { useLayoutEffect, useMemo, useState } from 'react';
import { Path } from 'react-native-svg';
import {
  spotlightPath,
  type SpotlightTransition,
  type SpotlightTransitionProps,
} from './spotlight';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  LayoutAnimationConfig,
  ReduceMotion,
  Easing,
  useAnimatedProps,
  useAnimatedReaction,
  useSharedValue,
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated';
import type { CardMotion, Transition } from './motion';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const ease = Easing.bezier(0.77, 0, 0.175, 1);

const fadeEase = Easing.bezier(0.23, 1, 0.32, 1);
const exit = FadeOut.duration(140).reduceMotion(ReduceMotion.System);

const cardMotion: CardMotion = {
  Overlay({ children, style, pointerEvents }) {
    return (
      <Animated.View style={style} pointerEvents={pointerEvents} exiting={exit}>
        {children}
      </Animated.View>
    );
  },
  Layout({ children, style, duration }) {
    // Animate the measured frame, including switches between top and bottom
    // anchoring. No JS measurements of variable-height content are needed.
    const layout = useMemo(
      () => LinearTransition.duration(duration).easing(ease).reduceMotion(ReduceMotion.System),
      [duration],
    );
    return (
      <Animated.View collapsable={false} style={style} layout={layout}>
        {children}
      </Animated.View>
    );
  },
  Copy({ stepKey, children, duration }) {
    const [firstStep] = useState(stepKey);
    // Let the new copy participate in layout immediately, but keep it
    // transparent until the outgoing title and body have cleared.
    const total = Math.min(200, duration);
    const out = total * 0.4;
    const incoming = FadeIn.delay(out)
      .duration(total - out)
      .easing(fadeEase)
      .reduceMotion(ReduceMotion.System);
    return (
      <LayoutAnimationConfig skipExiting>
        <Animated.View
          key={stepKey}
          entering={stepKey === firstStep ? undefined : incoming}
          exiting={FadeOut.duration(out).easing(fadeEase).reduceMotion(ReduceMotion.System)}
        >
          {children}
        </Animated.View>
      </LayoutAnimationConfig>
    );
  },
};

/** Use a Reanimated entrance with Cue's built-in follow motion. Create once
 * outside render or memoize it so changing steps preserves the wrapper. */
export function createCardTransition(
  entering: React.ComponentProps<typeof Animated.View>['entering'],
): Transition {
  const Entrance: Transition = ({ children, style }) => (
    <Animated.View style={style} entering={entering}>
      {children}
    </Animated.View>
  );
  Entrance.cardMotion = cardMotion;
  return Entrance;
}

export const FadeSlide = createCardTransition(
  FadeInDown.duration(210).reduceMotion(ReduceMotion.System),
);

type Hole = SpotlightTransitionProps['hole'];

// Both SVG paths use the same progress, even if the next step interrupts a move.
function blend(from: Hole, to: Hole, t: number): Hole {
  'worklet';
  if (t === 1) return to;
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    width: from.width + (to.width - from.width) * t,
    height: from.height + (to.height - from.height) * t,
    radius: from.radius + (to.radius - from.radius) * t,
  };
}

/** Interpolate the cutout in overlay coordinates. Keep the first target and
 * same-step layout corrections immediate, including device rotations. */
export const MovingSpotlight: SpotlightTransition = ({
  hole,
  outerPath,
  backdrop,
  outline,
  stepKey,
  duration,
}) => {
  const destination = useSharedValue({ stepKey, hole, duration });
  const segment = useSharedValue({ from: hole, to: hole });
  const progress = useSharedValue(1);
  const { x, y, width, height, radius } = hole;
  useLayoutEffect(() => {
    destination.set({ stepKey, hole: { x, y, width, height, radius }, duration });
  }, [destination, stepKey, x, y, width, height, radius, duration]);

  useAnimatedReaction(
    () => destination.get(),
    (next, previous) => {
      const ms = next.duration;
      const animate =
        previous !== null &&
        previous.stepKey !== next.stepKey &&
        ms > 0 &&
        Number.isFinite(ms);
      const { from, to } = segment.get();
      const start = animate ? blend(from, to, progress.get()) : next.hole;
      segment.set({ from: start, to: next.hole });
      if (animate) {
        progress.set(0);
        progress.set(
          withTiming(1, { duration: ms, easing: ease, reduceMotion: ReduceMotion.System }),
        );
      } else {
        progress.set(1);
      }
    },
  );
  const contour = useDerivedValue(() => {
    const { from, to } = segment.get();
    return spotlightPath(blend(from, to, progress.get()));
  });
  const mask = useAnimatedProps(() => ({ d: outerPath + contour.get() }));
  const ring = useAnimatedProps(() => ({ d: contour.get() }));
  return (
    <>
      <AnimatedPath animatedProps={mask} fill={backdrop} fillRule="evenodd" />
      <AnimatedPath animatedProps={ring} stroke={outline} strokeWidth={2} fill="none" />
    </>
  );
};

MovingSpotlight.cardMotion = cardMotion;
