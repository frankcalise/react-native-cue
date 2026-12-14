import { MovingSpotlight, createCardTransition } from 'react-native-cue/reanimated';
import { useMemo, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { FadeIn, FadeInDown, ReduceMotion, ZoomIn } from 'react-native-reanimated';
import {
  CueProvider,
  Spotlight,
  useDirector,
  useReducedMotion,
  type Tour,
  type CardEntrance,
  type CardTransition,
} from 'react-native-cue';
import { Button, Options, Source, gold, ink, purple, s } from './ui';
import type { Frame } from './demos';

const entrances = ['Fade', 'Slide', 'Scale'] as const;
const playOn = ['Tour', 'Step', 'None'] as const;
const positions = ['Follow', 'Instant'] as const;
const timings = ['Quick', 'Default', 'Slow'] as const;
const milliseconds = { Quick: 140, Default: 260, Slow: 600 };
const builders = { Fade: FadeIn, Slide: FadeInDown, Scale: ZoomIn };

const tours: Tour[] = [
  {
    id: 'soundcheck',
    title: 'Soundcheck',
    steps: [
      {
        id: 'wave',
        title: 'Read the waveform',
        body: 'Taller bars mark the loudest moments in the recording.',
      },
      {
        id: 'playback',
        title: 'Listen back',
        body: 'The play button starts the recording at the current position.',
      },
    ],
  },
];

function Soundcheck() {
  const { replay } = useDirector();
  return (
    <>
      <View
        style={{
          backgroundColor: '#301e54',
          borderRadius: 22,
          paddingHorizontal: 22,
          paddingVertical: 16,
          gap: 12,
        }}
      >
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={[s.label, { color: gold }]}>SOUNDCHECK</Text>
          <Feather name="headphones" color="white" size={21} />
        </View>
        <Spotlight
          id="wave"
          radius={12}
          padding={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 3, height: 56 }}
        >
          {[
            8, 19, 26, 17, 33, 23, 43, 54, 32, 24, 15, 35, 45, 24, 16, 27, 17, 9, 13, 20, 28,
            38, 30, 47, 32, 16, 23, 14, 26, 44, 50, 37, 23, 35, 17, 26, 14, 8,
          ].map((height, i) => (
            <View
              key={i}
              style={{
                height,
                flex: 1,
                borderRadius: 4,
                backgroundColor: i < 15 ? gold : '#b598f4',
              }}
            />
          ))}
        </Spotlight>
        <View style={s.row}>
          <Spotlight id="playback" radius={36}>
            <View
              style={{
                backgroundColor: gold,
                width: 48,
                height: 48,
                borderRadius: 24,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Feather name="play" size={21} color={ink} />
            </View>
          </Spotlight>
          <Text style={[s.heading, { flex: 1, color: 'white' }]}>Overture</Text>
          <Text style={{ color: '#e3d5ff', fontVariant: ['tabular-nums'] }}>0:24 / 1:00</Text>
        </View>
      </View>
      <Button text="Play animation" icon="play" onPress={() => replay('soundcheck')} />
    </>
  );
}

export function Animations({ frame }: { frame: Frame }) {
  const [effect, setEffect] = useState<(typeof entrances)[number]>('Slide');
  const [when, setWhen] = useState<(typeof playOn)[number]>('Tour');
  const [position, setPosition] = useState<(typeof positions)[number]>('Follow');
  const [speed, setSpeed] = useState<(typeof timings)[number]>('Default');
  const [moving, setMoving] = useState(true);
  const reduced = useReducedMotion();
  const duration = milliseconds[speed];
  const cardEntrance = when.toLowerCase() as CardEntrance;
  const cardTransition = position.toLowerCase() as CardTransition;
  const transition = useMemo(
    () =>
      createCardTransition(
        builders[effect].duration(duration).reduceMotion(ReduceMotion.System),
      ),
    [effect, duration],
  );
  const builder = { Fade: 'FadeIn', Slide: 'FadeInDown', Scale: 'ZoomIn' }[effect];
  const showMotion = !reduced && (moving || when !== 'None' || position === 'Follow');
  const source = showMotion
    ? `import { ${builder}, ReduceMotion }
  from 'react-native-reanimated'
import { createCardTransition${moving ? ',\n  MovingSpotlight' : ''} }
  from 'react-native-cue/reanimated'

const Entrance = createCardTransition(
  ${builder}.duration(${duration})
    .reduceMotion(ReduceMotion.System)
)

<CueProvider tours={tours}
  transition={Entrance}
  cardEntrance="${cardEntrance}"
  cardTransition="${cardTransition}"${moving ? '\n  spotlightTransition={MovingSpotlight}' : ''}
  spotlightDuration={${duration}}>
  <Soundcheck />
</CueProvider>`
    : `<CueProvider tours={tours}>
  <Soundcheck />
</CueProvider>`;
  return (
    <CueProvider
      tours={tours}
      autoStart={false}
      transition={transition}
      cardEntrance={cardEntrance}
      cardTransition={cardTransition}
      spotlightTransition={moving ? MovingSpotlight : undefined}
      spotlightDuration={duration}
    >
      {frame(
        'Animations',
        <>
          {reduced ? (
            <Text accessibilityLiveRegion="polite" style={s.copy}>
              Reduced motion is on. All cards appear instantly. The spotlight moves without
              animation.
            </Text>
          ) : (
            <View style={{ gap: 6 }}>
              <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={s.heading}>Move spotlight</Text>
                <Switch
                  accessibilityLabel="Move spotlight"
                  trackColor={{ true: purple }}
                  value={moving}
                  onValueChange={setMoving}
                />
              </View>
              <Text style={s.label}>CARD ENTRANCE</Text>
              <Options items={playOn} value={when} onChange={setWhen} />
              {when !== 'None' && (
                <>
                  <Text style={s.label}>ENTRANCE EFFECT</Text>
                  <Options items={entrances} value={effect} onChange={setEffect} />
                </>
              )}
              <Text style={s.label}>CARD MOVEMENT</Text>
              <Options items={positions} value={position} onChange={setPosition} />
              {showMotion && (
                <>
                  <View style={[s.row, { justifyContent: 'space-between' }]}>
                    <Text style={s.label}>DURATION</Text>
                    <Text style={s.copy}>{duration} ms</Text>
                  </View>
                  <Options items={timings} value={speed} onChange={setSpeed} />
                </>
              )}
            </View>
          )}
          <Soundcheck />
          <Source>{source}</Source>
        </>,
      )}
    </CueProvider>
  );
}
