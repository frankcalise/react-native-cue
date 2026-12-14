import type { CardMotion } from './motion';
import { Path } from 'react-native-svg';
import type { Rect } from './geometry';

export type SpotlightTransitionProps = {
  hole: Rect & { radius: number };
  /** The outer contour of the even-odd backdrop, in overlay coordinates. */
  outerPath: string;
  backdrop: string;
  outline: string;
  stepKey: string;
  duration: number;
};

export type SpotlightTransition = React.ComponentType<SpotlightTransitionProps> & {
  cardMotion?: CardMotion;
};

// The mask and the outline use exactly the same contour, including circles.
export function spotlightPath({
  x,
  y,
  width,
  height,
  radius: r,
}: SpotlightTransitionProps['hole']) {
  'worklet';
  const right = x + width;
  const bottom = y + height;
  if (r === 0) return `M${x} ${y}H${right}V${bottom}H${x}Z`;
  const arc = `A${r} ${r} 0 0 1 `;
  return `M${x + r} ${y}H${right - r}${arc}${right} ${y + r}V${bottom - r}${arc}${right - r} ${bottom}H${x + r}${arc}${x} ${bottom - r}V${y + r}${arc}${x + r} ${y}Z`;
}

export const StaticSpotlight: SpotlightTransition = ({
  hole,
  outerPath,
  backdrop,
  outline,
}) => {
  const d = spotlightPath(hole);
  return (
    <>
      <Path d={outerPath + d} fill={backdrop} fillRule="evenodd" />
      <Path d={d} stroke={outline} strokeWidth={2} fill="none" />
    </>
  );
};
