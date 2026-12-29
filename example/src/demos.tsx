import { FadeSlide, MovingSpotlight } from 'react-native-cue/reanimated';
import { useState } from 'react';
import { Text, View, Switch } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CueProvider,
  Spotlight,
  director,
  memoryStorage,
  parseTours,
  useDirector,
  useCueFocus,
  useReducedMotion,
  type CardProps,
  type Tour,
} from 'react-native-cue';
import { Button, Options, Panel, Source, gold, ink, purple, s, type Icon } from './ui';
import payload from './tours.json';

export function Stat({ icon, title, value }: { icon: Icon; title: string; value: string }) {
  return (
    <View style={[s.row, { gap: 14, paddingVertical: 5 }]}>
      <View
        style={{
          borderRadius: 16,
          width: 48,
          height: 48,
          backgroundColor: '#f1eaff',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Feather name={icon} size={22} color={purple} />
      </View>
      <View style={s.fill}>
        <Text style={s.copy}>{title}</Text>
        <Text style={s.heading}>{value}</Text>
      </View>
    </View>
  );
}

type JourneyScreen = 'Today' | 'Tracker';
const journey: Tour<JourneyScreen>[] = [
  {
    id: 'first-run',
    title: 'Meet Tracker',
    steps: [
      {
        id: 'overview',
        screen: 'Today',
        title: 'See your progress',
        body: 'Check today’s walking goal here. Open Tracker to explore your recent activity.',
        nextLabel: 'Open Tracker',
      },
      {
        id: 'week',
        screen: 'Tracker',
        title: 'Look back at your week',
        body: 'Each bar shows one day. The gold bar marks today.',
      },
      {
        id: 'goal',
        screen: 'Tracker',
        title: 'Choose a daily goal',
        body: 'Cue scrolled down to this target. Adjust your step goal here as your routine changes.',
      },
    ],
  },
  {
    id: 'bonus',
    title: 'Personal best',
    steps: [
      {
        id: 'record',
        screen: 'Tracker',
        title: 'Your best day',
        body: 'A second tour can start here with your permission. It keeps its own progress.',
      },
    ],
  },
];

const amounts = [6400, 8100, 5700, 9400, 6800, 5800, 7250];
export function Week() {
  return (
    <Spotlight id="week">
      <Panel>
        <Text style={s.heading}>This week</Text>
        <View style={[s.row, { alignItems: 'flex-end', justifyContent: 'space-between' }]}>
          {amounts.map((n, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 6, flex: 1 }}>
              <View
                style={{
                  backgroundColor: i === 6 ? gold : purple,
                  height: n / 92,
                  width: '84%',
                  maxWidth: 36,
                  borderRadius: 10,
                }}
              />
              <Text style={s.copy}>{'MTWTFSS'[i]}</Text>
            </View>
          ))}
        </View>
      </Panel>
    </Spotlight>
  );
}

function JourneyContent({
  tracker,
  navigate,
}: {
  tracker: boolean;
  navigate: (name: JourneyScreen) => void;
}) {
  const { replay, reset } = useDirector();
  const [goal, setGoal] = useState('8,000');
  return (
    <>
      <Text style={s.copy}>
        The first visit starts a tour automatically. Cue remembers each step on this device.
      </Text>
      {tracker ? (
        <>
          <Week />
          <Spotlight id="record">
            <Panel>
              <Stat icon="award" title="Personal best" value="12,462 steps" />
            </Panel>
          </Spotlight>
          <Panel>
            <Text style={s.heading}>Activity log</Text>
            {amounts
              .slice()
              .reverse()
              .map((n, i) => (
                <Stat
                  key={i}
                  title={
                    [
                      'Today',
                      'Saturday',
                      'Friday',
                      'Thursday',
                      'Wednesday',
                      'Tuesday',
                      'Monday',
                    ][i]
                  }
                  value={n.toLocaleString('en-US') + ' steps'}
                  icon="activity"
                />
              ))}
          </Panel>
          <Spotlight id="goal">
            <Panel>
              <Text style={s.heading}>Daily step goal</Text>
              <Options items={['6,000', '8,000', '10,000']} value={goal} onChange={setGoal} />
            </Panel>
          </Spotlight>
        </>
      ) : (
        <Spotlight id="overview">
          <Panel>
            <Stat icon="sun" title="Today’s steps" value={'7,250 of ' + goal} />
            <View style={{ height: 12, backgroundColor: '#eee8fb', borderRadius: 12 }}>
              <View
                style={{
                  height: 12,
                  width: `${Math.min(100, 725000 / Number(goal.replace(',', '')))}%`,
                  backgroundColor: purple,
                  borderRadius: 12,
                }}
              />
            </View>
          </Panel>
        </Spotlight>
      )}
      <Button
        text={tracker ? 'Back to Today' : 'View Tracker'}
        icon={tracker ? 'arrow-left' : 'bar-chart-2'}
        onPress={() => navigate(tracker ? 'Today' : 'Tracker')}
      />
      <Button
        text="Replay both tours"
        tone="quiet"
        icon="rotate-ccw"
        onPress={() => {
          reset('bonus');
          replay('first-run');
        }}
      />
      <Source>{`<CueProvider tours={journey} spotlightTransition={MovingSpotlight}
  storage={AsyncStorage}
  screen={screen}
  onNavigate={setScreen}>
  <CueScrollView>
    {/* Active screen and targets */}
  </CueScrollView>
</CueProvider>`}</Source>
    </>
  );
}

const presets = ['Classic', 'Midnight', 'Custom'] as const;
const styleTour: Tour[] = [
  {
    id: 'badge',
    title: 'Badges',
    steps: [
      {
        id: 'star',
        title: 'Seven days in a row',
        body: 'You earned a new badge for reaching your goal every day this week.',
      },
      {
        id: 'streakLabel',
        title: 'Weekly streak',
        body: 'Check this label for your latest achievement.',
      },
    ],
  },
];
const night = {
  surface: '#272040',
  accent: gold,
  onAccent: ink,
  text: '#fff',
  muted: '#dbd4ee',
  outline: gold,
  cardRadius: 28,
};
function Milestone({ title, body, step }: CardProps) {
  const heading = useCueFocus(step);
  return (
    <View style={{ backgroundColor: gold, padding: 22, gap: 13 }}>
      <Text style={[s.label, { color: ink }]}>★ MILESTONE</Text>
      <Text ref={heading} accessible accessibilityRole="header" style={s.title}>
        {title}
      </Text>
      <Text style={[s.copy, { color: ink }]}>{body}</Text>
    </View>
  );
}

function customActions({ next, nextLabel, skip, skipLabel, upcoming }: CardProps) {
  return (
    <View style={{ backgroundColor: gold, paddingHorizontal: 22, paddingBottom: 22, gap: 13 }}>
      <Button text={nextLabel} onPress={next} />
      {upcoming && <Button text={skipLabel} tone="quiet" onPress={skip} />}
    </View>
  );
}

function PreviewButton({ id }: { id: string }) {
  const { replay } = useDirector();
  return <Button text="Play tour" icon="play" onPress={() => replay(id)} />;
}

const stores = { Device: AsyncStorage, Memory: memoryStorage() };
const storageTour: Tour[] = [
  {
    id: 'stats',
    title: 'My stats',
    steps: [
      {
        id: 'time',
        title: 'Active minutes',
        body: 'Next saves this step. Skip tour dismisses both tips.',
      },
      {
        id: 'streak',
        title: 'Keep it going',
        body: 'Done saves the last tip. Try Start unseen again to check the saved progress.',
      },
    ],
  },
];

const languages = ['English', 'Español'] as const;
const catalog: Record<string, Record<string, string>> = {
  English: {
    'reminders.title': 'Reminders',
    'alarm.title': 'A gentle nudge',
    'alarm.body': 'Pick a time for your daily reminder.',
    'repeat.title': 'Make it a habit',
    'repeat.body': 'Choose which days you want a reminder.',
  },
  Español: {
    'reminders.title': 'Recordatorios',
    'alarm.title': 'Un pequeño aviso',
    'alarm.body': 'Elige la hora de tu recordatorio diario.',
    'repeat.title': 'Crea un hábito',
    'repeat.body': 'Elige los días en los que quieras recibir un aviso.',
  },
};
const localized = parseTours(payload, { alarm: 'default', repeat: 'default' }) ?? [];

export function Journey({ frame }: { frame: Frame }) {
  const [screen, setScreen] = useState<JourneyScreen>('Today');
  return (
    <CueProvider
      screen={screen}
      onNavigate={setScreen}
      tours={journey}
      spotlightTransition={MovingSpotlight}
      storage={AsyncStorage}
      namespace="cue.example.journey"
    >
      {frame(screen, <JourneyContent tracker={screen === 'Tracker'} navigate={setScreen} />)}
    </CueProvider>
  );
}

export type Frame = (title: string, content: React.ReactNode) => React.ReactNode;

export function Styles({ frame }: { frame: Frame }) {
  const [animate, setAnimate] = useState(true);
  const reducedMotion = useReducedMotion();
  const [preset, setPreset] = useState<(typeof presets)[number]>('Midnight');
  return (
    <CueProvider
      autoStart={false}
      tours={styleTour}
      transition={animate ? FadeSlide : undefined}
      theme={
        preset === 'Midnight'
          ? night
          : preset === 'Custom'
            ? { outline: gold, cardRadius: 8 }
            : undefined
      }
      renderCard={preset === 'Custom' ? (props) => <Milestone {...props} /> : undefined}
      renderActions={preset === 'Custom' ? customActions : undefined}
    >
      {frame(
        'Style studio',
        <>
          <Text style={s.copy}>
            Compare the default card, a dark theme and a custom renderer on the same circular
            target.
          </Text>
          <Options items={presets} value={preset} onChange={setPreset} />
          <View style={s.row}>
            <View style={s.fill}>
              <Text style={s.heading}>Card transitions</Text>
              <Text style={s.copy}>
                {reducedMotion
                  ? 'Reduced motion is on'
                  : animate
                    ? 'Fade & slide with Reanimated'
                    : 'Instant'}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Card transitions"
              disabled={reducedMotion}
              value={animate && !reducedMotion}
              trackColor={{ true: purple }}
              onValueChange={setAnimate}
            />
          </View>
          <Panel>
            <Spotlight id="star" radius={64} style={{ alignSelf: 'center' }}>
              <View
                style={{
                  width: 100,
                  height: 100,
                  borderRadius: 50,
                  backgroundColor: '#fff0c0',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Feather name="star" size={50} color="#995500" />
              </View>
            </Spotlight>
            <Spotlight id="streakLabel">
              <Text style={[s.heading, { textAlign: 'center' }]}>Weekly streak</Text>
            </Spotlight>
          </Panel>
          <PreviewButton id="badge" />
          {animate && (
            <Source>{`import { FadeSlide } from
  'react-native-cue/reanimated'

<CueProvider tours={tours}
  transition={FadeSlide}>`}</Source>
          )}
          <Source>
            {preset === 'Custom'
              ? `<CueProvider tours={tours}
  renderCard={p => <Milestone {...p} />}
  renderActions={customActions}>`
              : preset === 'Midnight'
                ? `<CueProvider tours={tours}
  theme={{
    surface: '#272040',
    accent: '#ffda74',
    onAccent: '#271e3a',
    text: '#fff',
    muted: '#dbd4ee',
    outline: '#ffda74',
    cardRadius: 28,
  }}>`
                : `<Spotlight id="star" radius={64}>
  <Badge />
</Spotlight>`}
          </Source>
        </>,
      )}
    </CueProvider>
  );
}

export function Storage({ frame }: { frame: Frame }) {
  const [store, setStore] = useState<keyof typeof stores>('Device');
  const [message, setMessage] = useState('');
  return (
    <CueProvider
      autoStart={false}
      tours={storageTour}
      namespace="cue.example"
      storage={stores[store]}
      onError={() => setMessage('Storage unavailable. Progress may be lost.')}
    >
      {frame(
        'Director & storage',
        <>
          <Text style={s.copy}>
            Device uses AsyncStorage across launches. Memory lasts until the app reloads. Each
            store keeps separate progress.
          </Text>
          <Options
            items={['Device', 'Memory']}
            value={store}
            onChange={(v) => {
              setStore(v);
              setMessage('');
            }}
          />
          <Panel>
            <Spotlight id="time">
              <Stat icon="clock" title="Active time" value="42 min" />
            </Spotlight>
            <Spotlight id="streak">
              <Stat icon="zap" title="Streak" value="7 days" />
            </Spotlight>
          </Panel>
          <Button
            text="Start unseen"
            icon="play"
            onPress={() => {
              director.start('stats');
              setMessage(
                !director.getState().ready || director.getState().active
                  ? ''
                  : 'All caught up. Reset progress to start again.',
              );
            }}
          />
          <Button
            text="Reset progress"
            tone="quiet"
            icon="rotate-ccw"
            onPress={() => {
              director.reset('stats');
              setMessage('Progress cleared for ' + store + '.');
            }}
          />
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={s.copy}>
              {message}
            </Text>
          )}
          <Source>{`import { director } from 'react-native-cue'

director.start('stats')
director.reset('stats')

// Inject a stable store
<CueProvider tours={tours}
  storage={${store === 'Device' ? 'AsyncStorage' : 'store'}}>`}</Source>
        </>,
      )}
    </CueProvider>
  );
}

export function Languages({ frame }: { frame: Frame }) {
  const [locale, setLocale] = useState<(typeof languages)[number]>('English');
  const es = locale === 'Español';
  return (
    <CueProvider
      tours={localized}
      autoStart={false}
      translate={(key) => catalog[locale][key] ?? key}
      labels={
        es
          ? {
              skip: 'Omitir',
              next: 'Siguiente',
              done: 'Listo',
              progress: (a, b) => a + ' de ' + b,
            }
          : undefined
      }
    >
      {frame(
        'JSON & languages',
        <>
          <Text style={s.copy}>
            This bundled JSON file stands in for a server response. The app owns the targets
            and translates each key.
          </Text>
          <Options items={languages} value={locale} onChange={setLocale} />
          <Panel>
            <Spotlight id="alarm">
              <Stat icon="bell" title={es ? 'Recordatorio' : 'Reminder'} value="08:00" />
            </Spotlight>
            <Spotlight id="repeat">
              <Stat
                icon="calendar"
                title={es ? 'Repetir' : 'Repeat'}
                value={es ? 'Cada día' : 'Every day'}
              />
            </Spotlight>
          </Panel>
          <PreviewButton id="reminders" />
          <Source>{`const tours = parseTours(payload, {
  alarm: 'default',
  repeat: 'default',
}) ?? []

<CueProvider tours={tours}
  translate={key =>
    catalog[locale][key] ?? key
  }>`}</Source>
        </>,
      )}
    </CueProvider>
  );
}
