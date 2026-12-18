import type { SpotlightTransition } from './spotlight';
import {
  useReducedMotion,
  type Transition,
  type CardEntrance,
  type CardTransition,
} from './motion';
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewProps,
  type ScrollViewProps,
  type ScrollViewInstance,
} from 'react-native';
import { director as shared, type Director } from './director';
import {
  defaultLabels,
  defaultTheme,
  type CueLabels,
  type CueTheme,
  type CardProps,
} from './card';
import { Overlay, usePlacement, type Bounds, type RenderCard } from './overlay';
import { revealOffset } from './geometry';
import type { ActiveCue, DirectorOptions } from './types';

type Node = React.ComponentRef<typeof View>;
type Anchor = {
  node: Node;
  cue: ActiveCue;
  scroll: React.RefObject<ScrollViewInstance | null> | null;
  radius: number;
  padding: number;
};
const DirectorContext = createContext<Director | null>(null);
const TargetContext = createContext<{
  cue?: ActiveCue;
  setAnchor: React.Dispatch<React.SetStateAction<Anchor | undefined>>;
  refresh: () => void;
} | null>(null);
const ScrollContext = createContext<React.RefObject<ScrollViewInstance | null> | null>(null);

export function useDirector() {
  const director = useContext(DirectorContext);
  if (!director) throw new Error('useDirector must be inside CueProvider.');
  const state = useSyncExternalStore(director.subscribe, director.getState, director.getState);
  return {
    ...state,
    play: director.play,
    start: director.start,
    replay: director.replay,
    reset: director.reset,
    skip: director.skip,
    next: director.next,
    continueTour: director.continueTour,
    dismiss: director.dismiss,
  };
}

export interface SpotlightProps extends Omit<ViewProps, 'id'> {
  id: string;
  radius?: number;
  padding?: number;
  /** Disambiguates matching IDs on mounted tabs. */
  screen?: string;
}

export function Spotlight({
  id,
  screen,
  radius = 20,
  padding = 6,
  onLayout,
  ...props
}: SpotlightProps) {
  const context = useContext(TargetContext);
  const scroll = useContext(ScrollContext);
  if (!context) throw new Error('Spotlight must be inside CueProvider.');
  const { cue, setAnchor, refresh } = context;
  const node = useRef<Node>(null);
  const matches =
    cue &&
    (cue.step.target ?? cue.step.id) === id &&
    (!screen || screen === (cue.step.screen ?? 'default'));
  useLayoutEffect(() => {
    if (!cue || !matches || !node.current) return;
    const anchor = {
      cue,
      node: node.current,
      scroll,
      radius: Math.max(0, radius),
      padding: Math.max(0, padding),
    };
    setAnchor(anchor);
    return () => setAnchor((old) => (old === anchor ? undefined : old));
  }, [matches, cue, scroll, radius, padding, setAnchor]);
  return (
    <View
      {...props}
      ref={node}
      collapsable={false}
      onLayout={(event) => {
        onLayout?.(event);
        if (matches) refresh();
      }}
    />
  );
}

export function CueScrollView({
  onLayout,
  onMomentumScrollEnd,
  onScrollEndDrag,
  ...props
}: ScrollViewProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const context = useContext(TargetContext);
  return (
    <ScrollContext.Provider value={scroll}>
      <ScrollView
        {...props}
        ref={scroll}
        removeClippedSubviews={false}
        onLayout={(event) => {
          onLayout?.(event);
          context?.refresh();
        }}
        onScrollEndDrag={(event) => {
          onScrollEndDrag?.(event);
          context?.refresh();
        }}
        onMomentumScrollEnd={(event) => {
          onMomentumScrollEnd?.(event);
          context?.refresh();
        }}
      />
    </ScrollContext.Provider>
  );
}

export interface CueProviderProps extends DirectorOptions {
  children: React.ReactNode;
  director?: Director;
  screen?: string;
  theme?: Partial<CueTheme>;
  translate?: (value: string) => string;
  labels?: Partial<CueLabels>;
  renderCard?: RenderCard;
  transition?: Transition;
  /** When to play the configured entrance. Defaults to once per tour. */
  cardEntrance?: CardEntrance;
  /** Follow the target with the motion adapter, or snap. Defaults to follow. */
  cardTransition?: CardTransition;
  /** Optional SVG cutout transition, independent of the card entrance. */
  spotlightTransition?: SpotlightTransition;
  /** Spotlight and card movement duration in milliseconds. Defaults to 260. */
  spotlightDuration?: number;
}

const identity = (value: string) => value;

export function CueProvider({
  children,
  director = shared,
  screen = 'default',
  tours,
  storage,
  namespace,
  scope,
  autoStart,
  onNavigate,
  onError,
  translate = identity,
  theme,
  labels,
  renderCard,
  transition,
  cardEntrance = 'tour',
  cardTransition = 'follow',
  spotlightTransition,
  spotlightDuration,
}: CueProviderProps) {
  const reducedMotion = useReducedMotion();
  const host = useRef<Node>(null);
  const content = useRef<Node>(null);
  const [anchor, setAnchor] = useState<Anchor>();
  const [layout, setLayout] = useState(0);
  const [frame, setFrame] = useState<Bounds & { anchor: Anchor }>();
  const refresh = useCallback(() => setLayout((tick) => tick + 1), []);
  const { width, height, fontScale } = useWindowDimensions();
  const handlers = useRef({ onNavigate, onError, screen });
  useLayoutEffect(() => {
    handlers.current = { onNavigate, onError, screen };
  });
  useLayoutEffect(
    () =>
      director.connect(
        {
          tours,
          storage,
          namespace,
          scope,
          autoStart,
          onNavigate: (destination) => {
            if (!handlers.current.onNavigate)
              throw new Error('CueProvider requires onNavigate for cross-screen tours.');
            handlers.current.onNavigate(destination);
          },
          onError: (error) => handlers.current.onError?.(error),
        },
        handlers.current.screen,
      ),
    [director, tours, storage, namespace, scope, autoStart],
  );
  useLayoutEffect(() => director.setScreen(screen), [director, screen]);
  const state = useSyncExternalStore(director.subscribe, director.getState, director.getState);
  const cue = state.screen === screen ? state.active : undefined;
  const context = useMemo(() => ({ cue, setAnchor, refresh }), [cue, refresh]);

  useLayoutEffect(() => {
    if (!anchor || !cue || anchor.cue !== cue) {
      // A handoff can briefly unregister one target before the next mounts.
      // Let layout effects register it, but never block on a missing target.
      const clear = requestAnimationFrame(() => setFrame(undefined));
      return () => cancelAnimationFrame(clear);
    }
    const { node, scroll, padding, radius } = anchor;
    let request: number;
    let previous: Bounds | undefined;
    let attempts = 0;
    // Measure in one coordinate system on all three platforms. Wait for a
    // stable frame after the native scroll or a stack transition.
    function measure() {
      if (!host.current || !anchor) return;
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
      const stable =
        previous &&
        Math.abs(previous.target.y - target.y) < 0.5 &&
        Math.abs(previous.target.x - target.x) < 0.5;
      const bounds = { host: root, target, padding, radius };
      if (offset !== undefined || !stable) {
        if (offset !== undefined && attempts === 0)
          scroll?.current?.scrollTo({ y: offset, animated: false });
        previous = bounds;
        if (++attempts < 60) request = requestAnimationFrame(measure);
        else setFrame(undefined);
        return;
      }
      setFrame({ ...bounds, anchor });
    }
    request = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(request);
  }, [anchor, cue, layout, width, height, fontScale]);
  // Present geometry and card content together. Keep the last measured step
  // (including its input shield) until the next frame is ready to replace it.
  const bounds = frame;
  const presented = bounds?.anchor.cue;
  const position = usePlacement(bounds);
  const visible = !!position;
  // The previous button's handlers must not advance a new step on a double tap.
  const skip = useCallback(() => {
    if (director.getState().active === presented) director.skip();
  }, [presented, director]);
  const copy = { ...defaultLabels, ...labels };
  const props: CardProps | undefined = presented && {
    ...presented,
    theme: { ...defaultTheme, ...theme },
    title: translate(presented.step.title),
    body: translate(presented.step.body),
    progress: copy.progress(presented.index + 1, presented.tour.steps.length),
    nextLabel: !presented.upcoming
      ? copy.done
      : presented.step.nextLabel
        ? translate(presented.step.nextLabel)
        : (presented.upcoming.screen ?? 'default') === (presented.step.screen ?? 'default')
          ? copy.next
          : copy.open(presented.upcoming.screen ?? 'default'),
    skipLabel: copy.skip,
    followUpLabel: presented.followUp && copy.followUp(translate(presented.followUp.title)),
    skip,
    dismiss: () => {
      if (director.getState().active === presented) director.dismiss();
    },
    next: () => {
      if (director.getState().active === presented) director.next();
    },
    continueTour: () => {
      if (director.getState().active === presented) director.continueTour();
    },
  };
  return (
    <DirectorContext.Provider value={director}>
      <TargetContext.Provider value={context}>
        <View style={styles.fill} ref={host} collapsable={false} onLayout={refresh}>
          <View
            ref={content}
            collapsable={false}
            style={styles.fill}
            pointerEvents={visible ? 'none' : 'auto'}
            accessibilityElementsHidden={visible}
            importantForAccessibility={visible ? 'no-hide-descendants' : 'auto'}
          >
            {children}
          </View>
          {position && bounds && props && (
            <Overlay
              bounds={bounds}
              position={position}
              props={props}
              content={content}
              renderCard={renderCard}
              cardEntrance={cardEntrance}
              cardTransition={cardTransition}
              transition={reducedMotion ? undefined : transition}
              spotlightTransition={reducedMotion ? undefined : spotlightTransition}
              spotlightDuration={spotlightDuration}
            />
          )}
        </View>
      </TargetContext.Provider>
    </DirectorContext.Provider>
  );
}
const styles = StyleSheet.create({ fill: { flex: 1 } });
