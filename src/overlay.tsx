import type { CardEntrance, CardMotion, CardTransition, Transition } from './motion';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';
import { StaticSpotlight, type SpotlightTransition } from './spotlight';
import { placement, type Rect as Frame } from './geometry';
import type { CardProps } from './card';
import { CueCard } from './card';

export type Bounds = { host: Frame; target: Frame; radius: number; padding: number };
export type RenderCard = (props: CardProps) => React.ReactNode;

export function usePlacement(bounds?: Bounds) {
  const insets = useContext(SafeAreaInsetsContext);
  return (
    bounds &&
    placement(bounds.host, bounds.target, insets ?? { top: 0, bottom: 0 }, bounds.padding)
  );
}

// React Native Web's View ref is a DOM element. Avoid a DOM global at import time.
function useModalFocus(
  skip: () => void,
  content: React.RefObject<React.ComponentRef<typeof View> | null>,
) {
  const dialog = useRef<React.ComponentRef<typeof View>>(null);
  const latestSkip = useRef(skip);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        latestSkip.current();
        return true;
      });
      return () => listener.remove();
    }
    const element = dialog.current as unknown as HTMLElement;
    const background = content.current as unknown as HTMLElement;
    const previous = document.activeElement as HTMLElement | null;
    const inert = background.inert;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.tabIndex = -1;
    const focusable = () =>
      Array.from(
        element.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex="0"]',
        ),
      );
    background.inert = true;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        latestSkip.current();
      }
      if (event.key !== 'Tab') return;
      const buttons = focusable();
      const first = buttons[0] ?? element;
      const last = buttons[buttons.length - 1] ?? element;
      if (
        document.activeElement === element ||
        !element.contains(document.activeElement) ||
        (event.shiftKey ? document.activeElement === first : document.activeElement === last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      background.inert = inert;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [content]);
  useLayoutEffect(() => {
    latestSkip.current = skip;
    if (Platform.OS === 'web') {
      const element = dialog.current as unknown as HTMLElement;
      element.focus({ preventScroll: true });
    }
  }, [skip]);
  return dialog;
}

// Only this part resets for a new tour. The input shield, focus trap and
// spotlight survive follow-up tours without a second backdrop or exit.
function TourCard({
  props,
  transition,
  cardEntrance,
  renderCard,
  maxHeight,
  motion,
  duration,
}: {
  props: CardProps;
  transition?: Transition;
  cardEntrance: CardEntrance;
  renderCard?: RenderCard;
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
      <ScrollView ref={scroll} bounces={false} keyboardShouldPersistTaps="handled">
        {renderCard ? (
          renderCard(props)
        ) : (
          <CueCard
            {...props}
            copyMotion={cardEntrance === 'step' && transition ? undefined : motion?.Copy}
            duration={duration}
          />
        )}
      </ScrollView>
    </Entrance>
  );
}

export function Overlay({
  bounds,
  position,
  props,
  renderCard,
  transition,
  cardEntrance,
  cardTransition,
  spotlightTransition: Mask = StaticSpotlight,
  spotlightDuration = 260,
  content,
}: {
  bounds: Bounds;
  position: NonNullable<ReturnType<typeof placement>>;
  props: CardProps;
  renderCard?: RenderCard;
  transition?: Transition;
  cardEntrance: CardEntrance;
  cardTransition: CardTransition;
  spotlightTransition?: SpotlightTransition;
  spotlightDuration?: number;
  content: React.RefObject<React.ComponentRef<typeof View> | null>;
}) {
  const dialog = useModalFocus(props.skip, content);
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
  const cardStyle = [styles.card, position.card, { width: cardWidth, left }];
  const card = (
    <TourCard
      key={props.tour.id}
      props={props}
      transition={transition}
      cardEntrance={cardEntrance}
      renderCard={renderCard}
      maxHeight={position.card.maxHeight}
      motion={motion}
      duration={spotlightDuration}
    />
  );
  return (
    <View
      ref={dialog}
      style={StyleSheet.absoluteFill}
      accessibilityViewIsModal
      accessibilityLabel={Platform.OS === 'web' ? props.title : undefined}
      onAccessibilityEscape={props.skip}
    >
      <Layer style={StyleSheet.absoluteFill}>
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
