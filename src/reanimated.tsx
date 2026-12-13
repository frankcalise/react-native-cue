// Optional entry point. Never re-export it from the main module.
import { useLayoutEffect } from 'react';
import { Path } from 'react-native-svg';
import {
  spotlightPath,
  type SpotlightTransition,
  type SpotlightTransitionProps,
} from './spotlight';
import Animated, {
  FadeInDown,
  ReduceMotion,
  Easing,
  useAnimatedProps,
  useAnimatedReaction,
  useSharedValue,
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated';
import type { Transition } from './motion';

const enter = FadeInDown.duration(210).reduceMotion(ReduceMotion.System);

/** Apply a short entrance to each newly positioned card. */
export const FadeSlide: Transition = ({ children, style }) => (
  <Animated.View style={style} entering={enter}>
    {children}
  </Animated.View>
);

const AnimatedPath = Animated.createAnimatedComponent(Path);
const ease = Easing.bezier(0.77, 0, 0.175, 1);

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
