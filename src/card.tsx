import type { CardMotion } from './motion';
import { useLayoutEffect, useRef } from 'react';
import { useCueFocus } from './focus';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ActiveCue, CueActions } from './types';

export interface CueTheme {
  backdrop: string;
  outline: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  cardRadius: number;
  maxWidth: number;
}

export const defaultTheme: CueTheme = {
  backdrop: 'rgba(12,9,22,0.70)',
  outline: '#fff',
  surface: '#fff',
  text: '#211c2d',
  muted: '#574f64',
  accent: '#5935bd',
  onAccent: '#fff',
  cardRadius: 22,
  maxWidth: 400,
};

export type CueLabels = {
  next: string;
  skip: string;
  done: string;
  open: (screen: string) => string;
  followUp: (title: string) => string;
  progress: (current: number, total: number) => string;
};

export const defaultLabels: CueLabels = {
  next: 'Next',
  skip: 'Skip tour',
  done: 'Done',
  open: (screen) => 'Open ' + screen,
  followUp: (title) => 'Next tour · ' + title,
  progress: (current, total) => `${current} of ${total}`,
};

export interface CardProps
  extends ActiveCue, Pick<CueActions, 'next' | 'skip' | 'dismiss' | 'continueTour'> {
  title: string;
  body: string;
  progress: string;
  /** False when the step waits for a target, event or manual advancement. */
  showNext?: boolean;
  nextLabel: string;
  skipLabel: string;
  followUpLabel?: string;
  theme: CueTheme;
}

export function CueCard({
  theme,
  title,
  body,
  progress,
  nextLabel,
  showNext = true,
  next,
  skip,
  skipLabel,
  upcoming,
  followUpLabel,
  continueTour,
  step,
  copyMotion: Copy,
  duration = 260,
}: CardProps & { copyMotion?: CardMotion['Copy']; duration?: number }) {
  const heading = useCueFocus(step);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useLayoutEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step]);
  const copy = (
    <>
      <Text
        accessibilityRole="header"
        ref={heading}
        accessible
        style={[styles.heading, { color: theme.text }]}
      >
        {title}
      </Text>
      <Text style={[styles.copy, { color: theme.muted }]}>{body}</Text>
    </>
  );
  return (
    <View style={styles.body}>
      <View style={styles.row}>
        <Text style={[styles.progress, { color: theme.muted }]}>{progress}</Text>
        {(upcoming || !showNext) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={skipLabel}
            onPress={skip}
            style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
          >
            <Text style={[styles.secondaryText, { color: theme.muted }]}>{skipLabel}</Text>
          </Pressable>
        )}
      </View>
      <ScrollView ref={scroll} bounces={false} keyboardShouldPersistTaps="handled">
        {Copy ? (
          <Copy stepKey={step.id} duration={duration}>
            {copy}
          </Copy>
        ) : (
          copy
        )}
      </ScrollView>
      {showNext && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nextLabel}
          onPress={next}
          style={({ pressed }) => [
            styles.primary,
            { backgroundColor: theme.accent },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.buttonText, { color: theme.onAccent }]}>{nextLabel}</Text>
        </Pressable>
      )}
      {showNext && followUpLabel && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={followUpLabel}
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
          onPress={continueTour}
        >
          <Text style={[styles.secondaryText, { color: theme.text }]}>{followUpLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexShrink: 1, paddingHorizontal: 22, paddingTop: 6, paddingBottom: 20 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  progress: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  heading: { fontSize: 23, fontWeight: '700', letterSpacing: -0.6 },
  copy: { fontSize: 16, lineHeight: 23, marginTop: 6, marginBottom: 20 },
  pressed: { opacity: 0.72 },
  primary: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    minHeight: 48,
    padding: 12,
  },
  buttonText: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  secondary: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 4,
  },
  secondaryText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
