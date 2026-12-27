import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { useWindowDimensions, type View, type ScrollViewInstance } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { placement, revealOffset } from './geometry';
import type { Bounds } from './overlay';
import type { ActiveCue } from './types';

type Node = React.ComponentRef<typeof View>;
export type Anchor = {
  node: Node;
  nativeID: string;
  interactive: boolean;
  cue: ActiveCue;
  scroll: React.RefObject<ScrollViewInstance | null> | null;
  radius: number;
  padding: number;
};

export type TargetUnavailable = Pick<ActiveCue, 'tour' | 'step'> & {
  reason: 'missing' | 'offscreen' | 'unmeasurable' | 'unstable';
  /** Measure again after the app has revealed the target. */
  retry: () => void;
};

type Frame = Bounds & { anchor: Anchor; position: NonNullable<ReturnType<typeof placement>> };

export function useTargetFrame(
  host: React.RefObject<Node | null>,
  anchor: Anchor | undefined,
  cue: ActiveCue | undefined,
  onUnavailable?: (event: TargetUnavailable) => void,
) {
  const [frame, setFrame] = useState<Frame>();
  const { top = 0, bottom = 0 } = useContext(SafeAreaInsetsContext) ?? {};
  const { width, height, fontScale } = useWindowDimensions();
  const latest = useRef(onUnavailable);
  useLayoutEffect(() => {
    latest.current = onUnavailable;
  });
  const schedule = useRef<(() => void) | undefined>(undefined);
  const refresh = useCallback(() => schedule.current?.(), []);
  // A failed attempt never acknowledges a step. Notify once until recovery,
  // even if unrelated layout events trigger more measurements.
  const reported = useRef<ActiveCue | undefined>(undefined);
  const attempts = useRef(0);
  useLayoutEffect(() => {
    reported.current = undefined;
    attempts.current = 0;
  }, [cue]);
  useLayoutEffect(() => {
    if (!cue) {
      setFrame(undefined);
      return;
    }
    let request: number | undefined;
    const current = cue;
    function retry() {
      if (schedule.current !== start) return;
      reported.current = undefined;
      attempts.current = 0;
      refresh();
    }
    function wait(reason: TargetUnavailable['reason']) {
      if (++attempts.current < 60) {
        request = requestAnimationFrame(measure);
        return;
      }
      setFrame(undefined);
      attempts.current = 0;
      if (reported.current === current) return;
      reported.current = current;
      latest.current?.({
        tour: current.tour,
        step: current.step,
        reason,
        retry,
      });
    }
    let previous: Bounds | undefined;
    let scrolled = false;
    // Coalesce layout events. A moving target should not restart the
    // 60-frame budget every time onLayout fires.
    function start() {
      if (request !== undefined) return;
      scrolled = false;
      previous = undefined;
      request = requestAnimationFrame(measure);
    }
    function measure() {
      request = undefined;
      if (!anchor || anchor.cue !== current || !host.current) {
        setFrame(undefined);
        return wait('missing');
      }
      const { node, scroll, padding, radius } = anchor;
      const root = host.current.getBoundingClientRect();
      const target = node.getBoundingClientRect();
      const inner = scroll?.current?.getInnerViewRef();
      const viewport = inner?.parentElement;
      const offset =
        viewport && inner?.contains(node)
          ? revealOffset(
              viewport.getBoundingClientRect(),
              inner.getBoundingClientRect(),
              target,
            )
          : undefined;
      const last = previous;
      const bounds = { host: root, target, padding, radius };
      const settled =
        last &&
        (['x', 'y', 'width', 'height'] as const).every(
          (key) =>
            Math.abs(last.target[key] - target[key]) < 0.5 &&
            Math.abs(last.host[key] - root[key]) < 0.5,
        );
      previous = bounds;
      if (offset !== undefined && !scrolled) {
        scrolled = true;
        scroll?.current?.scrollTo({ y: offset, animated: false });
      }
      if (
        ![target, root].every(
          (r) =>
            r.width > 0 &&
            r.height > 0 &&
            [r.x, r.y, r.width, r.height].every(Number.isFinite),
        )
      ) {
        setFrame(undefined);
        return wait('unmeasurable');
      }
      if (!settled) return wait('unstable');
      if (offset !== undefined) {
        setFrame(undefined);
        return wait('offscreen');
      }
      // Budget for progress, an action and at least one readable line of copy.
      // Grow the reserve with Dynamic Type without scaling the fixed padding.
      const position = placement(
        root,
        target,
        { top, bottom },
        padding,
        168 + 64 * Math.max(0, fontScale - 1),
      );
      if (!position) {
        setFrame(undefined);
        return wait('offscreen');
      }
      attempts.current = 0;
      reported.current = undefined;
      setFrame({ ...bounds, anchor, position });
    }
    schedule.current = start;
    start();
    return () => {
      schedule.current = undefined;
      if (request !== undefined) cancelAnimationFrame(request);
    };
  }, [host, anchor, cue, width, height, fontScale, top, bottom, refresh]);
  return { frame, refresh };
}
