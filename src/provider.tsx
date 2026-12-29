import { useReturnFocus, type FocusRef } from './focus';
import type { SpotlightTransition } from './spotlight';
import {
  useReducedMotion,
  type Transition,
  type CardEntrance,
  type CardTransition,
} from './motion';
import {
  cloneElement,
  useImperativeHandle,
  createContext,
  isValidElement,
  useId,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Platform,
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
import { Overlay, type RenderCard } from './overlay';
import { useTargetFrame, type Anchor, type TargetUnavailable } from './measurement';
import type { ActiveCue, DirectorOptions } from './types';

type Node = React.ComponentRef<typeof View>;
const DirectorContext = createContext<Director | null>(null);
const TargetContext = createContext<{
  cue?: ActiveCue;
  interacting: boolean;
  setAnchor: React.Dispatch<React.SetStateAction<Anchor | undefined>>;
  refresh: () => void;
  measureOnly: () => void;
} | null>(null);
const ScrollContext = createContext<Anchor['scroll']>(null);

export function useDirector() {
  const director = useContext(DirectorContext);
  if (!director) throw new Error('useDirector must be inside CueProvider.');
  const state = useSyncExternalStore(director.subscribe, director.getState, director.getState);
  return {
    ...state,
    emit: director.emit,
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

const InteractiveTarget = createContext<Node | undefined>(undefined);

// Some native builds ignore experimental_accessibilityOrder. Hide sibling
// regions declaratively so app-provided accessibility props survive cleanup.
function useRegionAccessibility(ref: React.RefObject<Node | null>) {
  const target = useContext(InteractiveTarget);
  const [hiddenFor, setHiddenFor] = useState<Node>();
  useLayoutEffect(() => {
    const region = ref.current;
    if (
      !region ||
      !target ||
      region === target ||
      region.contains(target) ||
      target.contains(region)
    ) {
      setHiddenFor(undefined);
    } else {
      setHiddenFor(target);
    }
  }, [target, ref]);
  return target && hiddenFor === target
    ? {
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants' as const,
        'aria-hidden': true,
      }
    : undefined;
}

/** Group controls that should leave native screen-reader navigation during an interactive step. */
export function CueRegion(props: ViewProps) {
  const ref = useRef<Node>(null);
  const accessibility = useRegionAccessibility(ref);
  return <View {...props} {...accessibility} collapsable={false} ref={ref} />;
}

const PressContext = createContext<(() => void) | undefined>(undefined);

function composePress<Args extends unknown[], Result>(
  onPress: (...args: Args) => Result,
  afterPress: () => void,
) {
  return (...args: Args) => {
    const result = onPress(...args);
    afterPress();
    return result;
  };
}

/** Inside an interactive Spotlight, compose a custom control's internal handler. */
export function useSpotlightTarget<Args extends unknown[], Result>(
  onPress: (...args: Args) => Result,
) {
  const afterPress = useContext(PressContext);
  return useMemo(
    () => (afterPress ? composePress(onPress, afterPress) : onPress),
    [onPress, afterPress],
  );
}

export interface SpotlightProps extends Omit<ViewProps, 'id'> {
  id: string;
  /** Permit interaction when the step requests it. Wrap one control with an onPress prop. */
  interactive?: boolean;
  radius?: number;
  padding?: number;
  /** Disambiguates matching IDs on mounted tabs. */
  screen?: string;
}

export function Spotlight({
  id,
  screen,
  interactive = false,
  children,
  radius = 20,
  padding = 6,
  onLayout,
  ...props
}: SpotlightProps) {
  const context = useContext(TargetContext);
  const scroll = useContext(ScrollContext);
  if (!context) throw new Error('Spotlight must be inside CueProvider.');
  const { cue, setAnchor, refresh } = context;
  const director = useContext(DirectorContext)!;
  const generatedID = useId();
  const nativeID = props.nativeID ?? generatedID;
  const node = useRef<Node>(null);
  const accessibility = useRegionAccessibility(node);
  const matches =
    cue &&
    (cue.step.target ?? cue.step.id) === id &&
    (!screen || screen === (cue.step.screen ?? 'default'));
  useLayoutEffect(() => {
    if (!cue || !matches || !node.current) return;
    const anchor = {
      cue,
      node: node.current,
      nativeID,
      interactive,
      scroll,
      radius: Math.max(0, radius),
      padding: Math.max(0, padding),
    };
    setAnchor(anchor);
    return () => setAnchor((old) => (old === anchor ? undefined : old));
  }, [matches, cue, scroll, radius, padding, setAnchor, interactive, nativeID]);
  const mode = cue?.step.advanceOn;
  const afterPress = useMemo(
    () =>
      interactive && matches && cue && (mode === 'target' || mode === 'either')
        ? () => director.targetPressed(cue)
        : undefined,
    [interactive, matches, cue, mode, director],
  );
  let child = children;
  if (
    afterPress &&
    isValidElement<{ onPress?: (...args: unknown[]) => unknown }>(children) &&
    typeof children.props.onPress === 'function'
  ) {
    child = cloneElement(children, {
      onPress: composePress(children.props.onPress, afterPress),
    });
  }
  return (
    <View
      {...props}
      {...accessibility}
      ref={node}
      nativeID={interactive && matches ? nativeID : props.nativeID}
      collapsable={false}
      onLayout={(event) => {
        onLayout?.(event);
        if (matches) refresh();
      }}
    >
      <PressContext.Provider value={afterPress}>{child}</PressContext.Provider>
    </View>
  );
}

/** Reveal a target before measurement. Call the returned refresh function
 * after later scroll or layout changes to remeasure without revealing again. */
export function useCueReveal(reveal: Readonly<Record<string, () => void>>, screen?: string) {
  const context = useContext(TargetContext);
  if (!context) throw new Error('useCueReveal must be inside CueProvider.');
  const { cue, refresh } = context;
  const { width, height, fontScale } = useWindowDimensions();
  const latest = useRef(reveal);
  useLayoutEffect(() => {
    latest.current = reveal;
  });
  useLayoutEffect(() => {
    if (!cue || (screen && screen !== (cue.step.screen ?? 'default'))) return;
    const id = cue.step.target ?? cue.step.id;
    if (!Object.prototype.hasOwnProperty.call(latest.current, id)) return;
    latest.current[id]();
    refresh();
  }, [cue, screen, width, height, fontScale, refresh]);
  return context.measureOnly;
}

export function CueScrollView({
  ref,
  onLayout,
  onScroll,
  onContentSizeChange,
  onMomentumScrollEnd,
  onScrollBeginDrag,
  onScrollEndDrag,
  ...props
}: ScrollViewProps & React.RefAttributes<ScrollViewInstance>) {
  const scroll = useRef<ScrollViewInstance>(null);
  const lastDragAt = useRef<number | undefined>(undefined);
  const container = useMemo(() => ({ ref: scroll, lastDragAt }), []);
  useImperativeHandle(ref, () => scroll.current!, []);
  const context = useContext(TargetContext);
  return (
    <ScrollContext.Provider value={container}>
      <ScrollView
        {...props}
        ref={scroll}
        scrollEnabled={context?.interacting ? false : props.scrollEnabled}
        removeClippedSubviews={false}
        onLayout={(event) => {
          onLayout?.(event);
          context?.refresh();
        }}
        onScroll={
          context?.cue
            ? (event) => {
                if (lastDragAt.current !== undefined) lastDragAt.current = performance.now();
                onScroll?.(event);
                context.measureOnly();
              }
            : onScroll
        }
        onContentSizeChange={(width, height) => {
          onContentSizeChange?.(width, height);
          context?.refresh();
        }}
        onScrollBeginDrag={(event) => {
          lastDragAt.current = performance.now();
          onScrollBeginDrag?.(event);
        }}
        onScrollEndDrag={(event) => {
          lastDragAt.current = undefined;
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

export interface CueProviderProps<
  Screen extends string = string,
> extends DirectorOptions<Screen> {
  children: React.ReactNode;
  director?: Director;
  screen?: Screen;
  theme?: Partial<CueTheme>;
  translate?: (value: string) => string;
  labels?: Partial<CueLabels>;
  renderCard?: RenderCard;
  /** Fixed footer below a custom renderCard's scrollable content. */
  renderActions?: RenderCard;
  /** Native accessibility focus destination after the tour ends. */
  returnFocusRef?: FocusRef;
  transition?: Transition;
  /** When to play the configured entrance. Defaults to once per tour. */
  cardEntrance?: CardEntrance;
  /** Follow the target with the motion adapter, or snap. Defaults to follow. */
  cardTransition?: CardTransition;
  /** Optional SVG cutout transition, independent of the card entrance. */
  spotlightTransition?: SpotlightTransition;
  /** Spotlight and card movement duration in milliseconds. Defaults to 260. */
  spotlightDuration?: number;
  /** Hide the overlay without changing the active step or saved progress. */
  suspended?: boolean;
  onTargetUnavailable?: (event: TargetUnavailable) => void;
}

const identity = (value: string) => value;

export function CueProvider<Screen extends string = string>(
  props: CueProviderProps<Screen>,
): React.JSX.Element;
export function CueProvider({
  children,
  director = shared,
  screen = 'default',
  suspended = false,
  onTargetUnavailable,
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
  renderActions,
  returnFocusRef,
  transition,
  cardEntrance = 'tour',
  cardTransition = 'follow',
  spotlightTransition,
  spotlightDuration,
}: CueProviderProps) {
  const reducedMotion = useReducedMotion();
  const host = useRef<Node>(null);
  const dialogID = useId();
  const content = useRef<Node>(null);
  const [anchor, setAnchor] = useState<Anchor>();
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
  const cue = !suspended && state.screen === screen ? state.active : undefined;
  const { frame, refresh, measureOnly } = useTargetFrame(
    host,
    anchor,
    cue,
    onTargetUnavailable,
  );
  // Present geometry and card content together. Keep the last measured step
  // (including its input shield) until the next frame is ready to replace it.
  const bounds = cue ? frame : undefined;
  const presented = bounds?.anchor.cue;
  const position = bounds?.position;
  const visible = !!position;
  const mode = presented?.step.advanceOn ?? 'button';
  useReturnFocus(returnFocusRef, !!state.active || !!state.navigating, visible);
  const showNext = mode === 'button' || mode === 'either';
  // Keep the old frame shielded while the next anchor is being measured.
  const allowed =
    visible &&
    mode !== 'button' &&
    presented === cue &&
    anchor?.interactive &&
    frame?.anchor === anchor
      ? anchor
      : undefined;
  const interacting = !!allowed;
  const context = useMemo(
    () => ({ cue, setAnchor, refresh, measureOnly, interacting }),
    [cue, refresh, measureOnly, interacting],
  );
  const shielded = visible && !allowed;
  // The previous button's handlers must not advance a new step on a double tap.
  const skip = useCallback(() => {
    if (director.getState().active === presented) director.skip();
  }, [presented, director]);
  const copy = { ...defaultLabels, ...labels };
  const props: CardProps | undefined = presented && {
    ...presented,
    showNext,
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
    followUpLabel:
      showNext && presented.followUp
        ? copy.followUp(translate(presented.followUp.title))
        : undefined,
    skip,
    dismiss: () => {
      if (director.getState().active === presented) director.dismiss();
    },
    next: () => {
      if (showNext && director.getState().active === presented) director.next();
    },
    continueTour: () => {
      if (showNext && director.getState().active === presented) director.continueTour();
    },
  };
  return (
    <DirectorContext.Provider value={director}>
      <TargetContext.Provider value={context}>
        <View
          style={styles.fill}
          ref={host}
          collapsable={false}
          onLayout={refresh}
          experimental_accessibilityOrder={
            allowed && Platform.OS !== 'web' ? [dialogID, allowed.nativeID] : undefined
          }
        >
          <View
            ref={content}
            collapsable={false}
            style={styles.fill}
            pointerEvents={shielded ? 'none' : 'auto'}
            accessibilityElementsHidden={shielded}
            importantForAccessibility={shielded ? 'no-hide-descendants' : 'auto'}
          >
            <InteractiveTarget.Provider
              value={Platform.OS === 'web' ? undefined : allowed?.node}
            >
              {children}
            </InteractiveTarget.Provider>
          </View>
          {position && bounds && props && (
            <Overlay
              bounds={bounds}
              position={position}
              props={props}
              content={content}
              dialogID={dialogID}
              target={allowed?.node}
              renderCard={renderCard}
              renderActions={renderActions}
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
