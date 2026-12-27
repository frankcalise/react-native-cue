import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import {
  Platform,
  useWindowDimensions,
  type View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { placement, revealOffset } from './geometry';
import type { Bounds } from './overlay';
import type { ActiveCue } from './types';

const TARGET_TIMEOUT_MS = 1000;
const ANDROID_DRAG_IDLE_MS = 3000;

type Node = React.ComponentRef<typeof View>;
export type Anchor = {
  node: Node;
  nativeID: string;
  interactive: boolean;
  cue: ActiveCue;
  scroll: {
    ref: React.RefObject<ScrollViewInstance | null>;
    lastDragAt: React.RefObject<number | undefined>;
  } | null;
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
  const schedule = useRef<((mode: 'measure' | 'reveal') => void) | undefined>(undefined);
  const refresh = useCallback(() => schedule.current?.('reveal'), []);
  const measureOnly = useCallback(() => schedule.current?.('measure'), []);
  // A failed attempt never acknowledges a step. Notify once until recovery,
  // even if unrelated layout events trigger more measurements.
  const reported = useRef<ActiveCue | undefined>(undefined);
  const deadline = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    reported.current = undefined;
    deadline.current = undefined;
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
      deadline.current = undefined;
      refresh();
    }
    const lastDragAt = anchor?.scroll?.lastDragAt;
    let dragTimer: ReturnType<typeof setTimeout> | undefined;
    // Android can send ACTION_CANCEL without onScrollEndDrag. Only watch a
    // blocked step, and check this list's activity without polling every frame.
    function recoverDrag() {
      dragTimer = undefined;
      if (lastDragAt?.current === undefined) return;
      const remaining = ANDROID_DRAG_IDLE_MS - (performance.now() - lastDragAt.current);
      if (remaining > 0) {
        dragTimer = setTimeout(recoverDrag, remaining);
        return;
      }
      lastDragAt.current = undefined;
      start('reveal');
    }
    function wait(reason: TargetUnavailable['reason']) {
      // A target can stay offscreen or unstable for the entire gesture.
      // Scroll and drag-end events will request the next measurement.
      if (
        (reason === 'offscreen' || reason === 'unstable') &&
        lastDragAt?.current !== undefined
      ) {
        setFrame(undefined);
        deadline.current = undefined;
        if (Platform.OS === 'android' && dragTimer === undefined) {
          dragTimer = setTimeout(recoverDrag, ANDROID_DRAG_IDLE_MS);
        }
        return;
      }
      if (deadline.current !== undefined && performance.now() < deadline.current) {
        request = requestAnimationFrame(measure);
        return;
      }
      setFrame(undefined);
      deadline.current = undefined;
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
    let revealPending = false;
    // Share one elapsed-time budget across layout events and late mounts.
    // A successful measurement or an explicit retry gets a fresh budget.
    function start(mode: 'measure' | 'reveal') {
      if (dragTimer !== undefined && lastDragAt?.current === undefined) {
        clearTimeout(dragTimer);
        dragTimer = undefined;
      }
      deadline.current ??= performance.now() + TARGET_TIMEOUT_MS;
      // A scroll event can share a queued reveal, but cannot cancel or start one.
      if (request !== undefined) {
        if (mode === 'reveal') revealPending = true;
        return;
      }
      revealPending = mode === 'reveal';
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
      const list = scroll?.ref.current;
      const inner = list?.getInnerViewRef();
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
      // The gesture can start before the step or between scheduling and this frame.
      if (offset !== undefined && revealPending && lastDragAt?.current === undefined) {
        revealPending = false;
        list?.scrollTo({ y: offset, animated: false });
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
      deadline.current = undefined;
      reported.current = undefined;
      setFrame({ ...bounds, anchor, position });
    }
    schedule.current = start;
    start('reveal');
    return () => {
      schedule.current = undefined;
      clearTimeout(dragTimer);
      if (request !== undefined) cancelAnimationFrame(request);
    };
  }, [host, anchor, cue, width, height, fontScale, top, bottom, refresh]);
  return { frame, refresh, measureOnly };
}
