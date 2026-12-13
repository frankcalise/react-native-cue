// Optional entry point. Never re-export it from the main module.
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import type { Transition } from './motion';

const enter = FadeInDown.duration(210).reduceMotion(ReduceMotion.System);

/** Apply a short entrance to each newly positioned card. */
export const FadeSlide: Transition = ({ children, style }) => (
  <Animated.View style={style} entering={enter}>
    {children}
  </Animated.View>
);
