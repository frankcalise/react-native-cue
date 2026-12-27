import { router } from 'expo-router';
import { MovingSpotlight } from 'react-native-cue/reanimated';
import { Animations } from './animations';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import {
  CueProvider,
  CueScrollView,
  Spotlight,
  useDirector,
  type Tour,
} from 'react-native-cue';
import { Journey, Styles, Storage, Languages } from './demos';
import { Button, ink, purple, s, type Icon } from './ui';
import { Mark, Stage } from './stage';

const examples = [
  {
    title: 'Screen handoff',
    icon: 'map',
    detail: 'Navigation, scrolling & follow-ups',
    bg: '#eae0ff',
    color: '#683ab3',
    Scene: Journey,
  },
  {
    title: 'Style studio',
    icon: 'sliders',
    detail: 'Themes, shapes & custom cards',
    bg: '#ffe9ac',
    color: '#905600',
    Scene: Styles,
  },
  {
    title: 'Animations',
    icon: 'wind',
    detail: 'Card entrances, timing & motion',
    bg: '#dcecff',
    color: '#245598',
    Scene: Animations,
  },
  {
    title: 'Director & storage',
    icon: 'database',
    detail: 'Imperative API & saved progress',
    bg: '#d5efe6',
    color: '#216959',
    Scene: Storage,
  },
  {
    title: 'JSON & languages',
    icon: 'globe',
    detail: 'Dynamic tours & translations',
    bg: '#ffe2da',
    color: '#b14836',
    Scene: Languages,
  },
  {
    title: 'Guided support',
    icon: 'life-buoy',
    detail: 'Expo Router, deep links & play()',
    bg: '#e0ebff',
    color: '#2c56a0',
    href: '/guide/8f3k29',
  },
] satisfies {
  title: string;
  icon: Icon;
  detail: string;
  color: string;
  bg: string;
  Scene?: typeof Journey;
  href?: string;
}[];

const intro: Tour[] = [
  {
    id: 'intro',
    title: 'Cue',
    steps: [
      {
        id: 'play',
        title: 'Start on your cue',
        body: 'This button calls replay() from the useDirector hook. It can bring back a tour you’ve already finished.',
      },
      {
        id: 'gallery',
        title: 'Try a screen handoff',
        body: 'Open this example to follow a tour from Today to Tracker, including a tip that starts offscreen.',
      },
    ],
  },
];

function Home({
  open,
  trigger,
}: {
  open: (i: number) => void;
  trigger: React.RefObject<React.ComponentRef<typeof Pressable> | null>;
}) {
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 900;
  const largeText = width / fontScale < 320;
  const { replay } = useDirector();
  return (
    <SafeAreaView style={s.page}>
      <CueScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View
          style={[
            s.container,
            { gap: wide ? 36 : 18, maxWidth: wide ? 1080 : 570, paddingTop: wide ? 52 : 16 },
          ]}
        >
          <View style={largeText ? { gap: 8, alignItems: 'flex-start' } : s.row}>
            <Mark />
            <Text
              style={{
                fontSize: 17,
                fontWeight: '700',
                color: ink,
                letterSpacing: -0.5,
                flex: largeText ? undefined : 1,
              }}
            >
              react-native-cue
            </Text>
            <Text style={[s.label, { fontSize: 11 }]}>PLAYGROUND</Text>
          </View>
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 42 : 26 }}>
            <View
              style={[
                {
                  backgroundColor: '#301e54',
                  borderRadius: 26,
                  padding: wide ? 36 : 24,
                  overflow: 'hidden',
                  justifyContent: 'center',
                  alignItems: 'flex-start',
                  gap: 14,
                },
                wide && { flex: 1 },
              ]}
            >
              {!largeText && <Stage />}
              <Text
                style={{
                  fontWeight: '900',
                  fontSize: largeText ? 32 : wide ? 82 : 62,
                  letterSpacing: -3.5,
                  color: 'white',
                  lineHeight: largeText ? 36 : wide ? 92 : 66,
                }}
              >
                Cue
              </Text>
              <Text
                style={{
                  fontSize: wide ? 21 : 17,
                  lineHeight: wide ? 28 : 23,
                  color: '#f4eaff',
                  maxWidth: largeText ? '100%' : '60%',
                  fontWeight: '500',
                }}
              >
                Put your features in the spotlight.
              </Text>
              <Spotlight id="play" radius={20} style={{ marginTop: 6 }}>
                <Button
                  ref={trigger}
                  text="Play intro"
                  icon="play"
                  tone="gold"
                  onPress={() => replay('intro')}
                />
              </Spotlight>
            </View>
            <View style={[{ gap: 9 }, wide && { flex: 1 }]}>
              <Text
                accessibilityRole="header"
                style={[s.title, { fontSize: 25, marginBottom: 4 }]}
              >
                Examples
              </Text>
              {examples.map(({ title, detail, icon, bg, color, href }, i) => {
                const row = (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={title}
                    onPress={() => (href ? router.push(href) : open(i))}
                    style={({ pressed }) => [
                      s.panel,
                      s.row,
                      { gap: 13, padding: wide ? 15 : 12, borderRadius: 18 },
                      pressed && s.pressed,
                    ]}
                  >
                    <View
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 14,
                        backgroundColor: bg,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Feather name={icon} size={22} color={color} />
                    </View>
                    <View style={[s.fill, { gap: 4 }]}>
                      <Text style={[s.heading, { fontSize: 17 }]}>{title}</Text>
                      <Text style={[s.copy, { fontSize: 14, lineHeight: 19 }]}>{detail}</Text>
                    </View>
                    <Feather name="chevron-right" size={19} color="#857998" />
                  </Pressable>
                );
                return i === 0 ? (
                  <Spotlight key={title} id="gallery">
                    {row}
                  </Spotlight>
                ) : (
                  <View key={title}>{row}</View>
                );
              })}
            </View>
          </View>
        </View>
      </CueScrollView>
    </SafeAreaView>
  );
}

export function Playground() {
  const trigger = useRef<React.ComponentRef<typeof Pressable>>(null);
  const [scene, setScene] = useState<number>();
  const Scene = scene === undefined ? undefined : examples[scene].Scene;
  useEffect(() => {
    if (!Scene) return;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      setScene(undefined);
      return true;
    });
    return () => handler.remove();
  }, [Scene]);
  if (!Scene)
    return (
      <CueProvider
        tours={intro}
        returnFocusRef={trigger}
        autoStart={false}
        spotlightTransition={MovingSpotlight}
      >
        <Home open={setScene} trigger={trigger} />
      </CueProvider>
    );
  return (
    <Scene
      frame={(title, content) => (
        <SafeAreaView style={s.page}>
          <View style={[s.container, { paddingBottom: 12, paddingTop: 10, gap: 10 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="All examples"
              onPress={() => setScene(undefined)}
              style={[s.row, { alignSelf: 'flex-start', minHeight: 44 }]}
            >
              <Feather name="arrow-left" size={20} color={purple} />
              <Text style={{ color: purple, fontSize: 16, fontWeight: '600' }}>
                All examples
              </Text>
            </Pressable>
            <Text accessibilityRole="header" style={s.title}>
              {title}
            </Text>
          </View>
          <CueScrollView key={title} contentContainerStyle={[s.container, { paddingTop: 8 }]}>
            {content}
          </CueScrollView>
        </SafeAreaView>
      )}
    />
  );
}
