import type { CardEntrance, CardMotion, CardTransition, Transition } from './motion';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';
import { StaticSpotlight, type SpotlightTransition } from './spotlight';
import { placement, type Rect as Frame } from './geometry';
import type { CardProps } from './card';
import { CueCard, useCardSpace } from './card';

export type Bounds = { host: Frame; target: Frame; radius: number; padding: number };
export type RenderCard = (props: CardProps) => React.ReactNode;

export function usePlacement(bounds?: Bounds) {
  const insets = useContext(SafeAreaInsetsContext);
  return (
    bounds &&
    placement(bounds.host, bounds.target, insets ?? { top: 0, bottom: 0 }, bounds.padding)
  );
}

type Node = React.ComponentRef<typeof View>;

// Inert every branch outside the target, including siblings of its ancestors.
// Restore pre-existing inert flags when the active target changes.
function isolate(background: HTMLElement, target?: HTMLElement) {
  const hidden: HTMLElement[] = [];
  function hide(element: HTMLElement) {
    if (element.inert) return;
    element.inert = true;
    hidden.push(element);
  }
  if (!target || !background.contains(target)) hide(background);
  else {
    for (
      let node = target;
      node !== background && node.parentElement;
      node = node.parentElement
    ) {
      for (const sibling of Array.from(node.parentElement.children)) {
        if (sibling !== node && sibling instanceof HTMLElement) hide(sibling);
      }
    }
  }
  return () =>
    hidden.forEach((element) => {
      element.inert = false;
    });
}

// React Native Web's View ref is a DOM element. Avoid a DOM global at import time.
function useModalFocus(
  skip: () => void,
  content: React.RefObject<Node | null>,
  target?: Node,
) {
  const dialog = useRef<Node>(null);
  const latestSkip = useRef(skip);
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    previous.current = document.activeElement as HTMLElement | null;
  }, []);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        latestSkip.current();
        return true;
      });
      return () => listener.remove();
    }
    const element = dialog.current as unknown as HTMLElement;
    const control = target as unknown as HTMLElement | undefined;
    const restore = isolate(content.current as unknown as HTMLElement, control);
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', control ? 'false' : 'true');
    element.tabIndex = -1;
    const focusable = (root: HTMLElement) =>
      Array.from(
        root.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]'),
      ).filter((node) => !node.closest('[inert], [aria-disabled="true"], [disabled]'));
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        latestSkip.current();
      }
      if (event.key !== 'Tab') return;
      const buttons = [...(control ? focusable(control) : []), ...focusable(element)];
      const index = buttons.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : index + 1;
      event.preventDefault();
      (buttons[next] ?? buttons[0] ?? element).focus({ preventScroll: true });
    }
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      restore();
    };
  }, [content, target]);
  useLayoutEffect(
    () => () => {
      if (previous.current?.isConnected) previous.current.focus({ preventScroll: true });
    },
    [],
  );
  useLayoutEffect(() => {
    latestSkip.current = skip;
    if (Platform.OS === 'web') {
      const element = dialog.current as unknown as HTMLElement;
      element.focus({ preventScroll: true });
    }
  }, [skip]);
  return dialog;
}

// Hit-test the actual control, never the decorative padding around it.
function InputShield({ host, target }: Bounds) {
  const left = Math.max(0, target.x - host.x);
  const top = Math.max(0, target.y - host.y);
  const right = Math.max(0, host.width - (target.x - host.x + target.width));
  const bottom = Math.max(0, host.height - (target.y - host.y + target.height));
  return (
    <>
      <View
        collapsable={false}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: top }}
      />
      <View
        collapsable={false}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bottom }}
      />
      <View
        collapsable={false}
        style={{ position: 'absolute', top, bottom, left: 0, width: left }}
      />
      <View
        collapsable={false}
        style={{ position: 'absolute', top, bottom, right: 0, width: right }}
      />
    </>
  );
}

// Only this part resets for a new tour. The input shield, focus trap and
// spotlight survive follow-up tours without a second backdrop or exit.
function TourCard({
  props,
  transition,
  cardEntrance,
  renderCard,
  renderActions,
  fixed,
  maxHeight,
  motion,
  duration,
}: {
  props: CardProps;
  transition?: Transition;
  cardEntrance: CardEntrance;
  renderCard?: RenderCard;
  renderActions?: RenderCard;
  fixed: ReturnType<typeof useCardSpace>['fixed'];
  maxHeight: number;
  motion?: CardMotion;
  duration: number;
}) {
  const { theme, step } = props;
  // A delayed screen handoff may have unmounted the previous overlay.
  // Only suppress the entrance on that fresh mount, never swap an active wrapper.
  const [continued] = useState(props.continued);
  const Entrance =
    cardEntrance === 'none' || (cardEntrance === 'tour' && continued)
      ? View
      : (transition ?? View);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useLayoutEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step.id]);

  return (
    <Entrance
      key={cardEntrance === 'step' && transition ? step.id : undefined}
      style={[
        styles.surface,
        {
          maxHeight,
          backgroundColor: theme.surface,
          borderRadius: theme.cardRadius,
        },
      ]}
    >
      {renderCard ? (
        <>
          <ScrollView ref={scroll} bounces={false} keyboardShouldPersistTaps="handled">
            {renderCard(props)}
          </ScrollView>
          <View onLayout={fixed.actions}>{renderActions?.(props)}</View>
        </>
      ) : (
        <CueCard
          {...props}
          fixed={fixed}
          copyMotion={cardEntrance === 'step' && transition ? undefined : motion?.Copy}
          duration={duration}
        />
      )}
    </Entrance>
  );
}

export function Overlay({
  bounds,
  position,
  props,
  renderCard,
  renderActions,
  transition,
  cardEntrance,
  cardTransition,
  spotlightTransition: Mask = StaticSpotlight,
  spotlightDuration = 260,
  content,
  dialogID,
  target,
}: {
  bounds: Bounds;
  position: NonNullable<ReturnType<typeof placement>>;
  props: CardProps;
  renderCard?: RenderCard;
  renderActions?: RenderCard;
  transition?: Transition;
  cardEntrance: CardEntrance;
  cardTransition: CardTransition;
  spotlightTransition?: SpotlightTransition;
  spotlightDuration?: number;
  content: React.RefObject<Node | null>;
  dialogID: string;
  target?: Node;
}) {
  const dialog = useModalFocus(props.skip, content, target);
  const { x, width, height } = position.hole;
  const { theme } = props;
  const cardWidth = Math.min(theme.maxWidth, bounds.host.width * 0.9);
  const margin = Math.min(bounds.host.width * 0.05, 24);
  const left = Math.max(
    margin,
    Math.min(x + (width - cardWidth) / 2, bounds.host.width - cardWidth - margin),
  );
  const radius = Math.min(bounds.radius, width / 2, height / 2);
  const stepKey = JSON.stringify([props.tour.id, props.step.id]);
  const motion =
    cardTransition === 'follow' && spotlightDuration > 0 && Number.isFinite(spotlightDuration)
      ? (Mask.cardMotion ?? transition?.cardMotion)
      : undefined;
  const Layer = motion?.Overlay ?? View;
  const Layout = motion?.Layout;
  const { fixed, minimum, top, bottom } = useCardSpace(!!renderCard);
  // If the fixed controls would crowd out the copy, grow away from the
  // nearest safe edge. The spotlight may be partly covered on small screens.
  const maxHeight = Math.min(minimum, bounds.host.height - top - bottom);
  const placementStyle =
    position.card.maxHeight >= maxHeight
      ? position.card
      : position.hole.y + height / 2 > bounds.host.height / 2
        ? { top, maxHeight }
        : { bottom, maxHeight };
  const cardStyle = [styles.card, placementStyle, { width: cardWidth, left }];
  const card = (
    <TourCard
      key={props.tour.id}
      props={props}
      transition={transition}
      cardEntrance={cardEntrance}
      renderCard={renderCard}
      renderActions={renderActions}
      fixed={fixed}
      maxHeight={placementStyle.maxHeight}
      motion={motion}
      duration={spotlightDuration}
    />
  );
  return (
    <View
      ref={dialog}
      nativeID={dialogID}
      pointerEvents={target ? 'box-none' : 'auto'}
      style={StyleSheet.absoluteFill}
      accessibilityViewIsModal={!target}
      accessibilityLabel={Platform.OS === 'web' ? props.title : undefined}
      onAccessibilityEscape={props.skip}
    >
      {target && <InputShield {...bounds} />}
      <Layer pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <Svg width={bounds.host.width} height={bounds.host.height} pointerEvents="none">
          <Mask
            hole={{ ...position.hole, radius }}
            outerPath={`M0 0H${bounds.host.width}V${bounds.host.height}H0Z`}
            backdrop={theme.backdrop}
            outline={theme.outline}
            stepKey={stepKey}
            duration={spotlightDuration}
          />
        </Svg>
        {Layout ? (
          <Layout style={cardStyle} duration={spotlightDuration}>
            {card}
          </Layout>
        ) : (
          <View style={cardStyle}>{card}</View>
        )}
      </Layer>
    </View>
  );
}
const styles = StyleSheet.create({
  card: { position: 'absolute' },
  surface: { overflow: 'hidden', flexShrink: 1 },
});
