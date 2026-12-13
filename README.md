# react-native-cue

**Put your features in the spotlight.** Build guided tours for iOS, Android and web. Point to a control, scroll it into view and guide someone to the next screen. Cue remembers which tips they’ve seen using the storage you choose.

<p align="center">
  <img width="31%" src="docs/gallery.png" alt="Cue playground with five interactive examples" />
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/handoff.gif" />
    <img width="31%" src="docs/week.png" alt="A tour opens Tracker, highlights the weekly chart and scrolls down to the daily goal" />
  </picture>
  <img width="31%" src="docs/style.png" alt="Midnight card highlighting a circular achievement badge" />
</p>

**Watch the demos** · [Today to Tracker (12s, MP4)](docs/handoff.mp4) · [Three card designs (14s, MP4)](docs/themes.mp4) · [Spotlight and card animations (13s, MP4)](docs/animations.mp4) · [Android screenshot](docs/tracker.png)

## Run the playground

Use Node 24 and pnpm 10. From this directory run `pnpm install` and choose one of `pnpm ios`, `pnpm android` or `pnpm web`. The Expo app lives in [example](example). Metro resolves the package to the local source during development.

| Try                | What to look for                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Play intro         | A button starts a two-step tour with `useDirector().replay`.                                                                             |
| Screen handoff     | Open Tracker, follow the spotlight down to Daily step goal, then choose Done or the next tour. Use Replay both tours to repeat the demo. |
| Style studio       | Compare Classic, Midnight and a custom card. Toggle the optional Reanimated entrance.                                                    |
| Animations         | Toggle Move spotlight and compare the same two targets with different card entrances and speeds.                                         |
| Director & storage | Skip, restart, switch stores and reset. Device uses AsyncStorage. Memory lasts until the JS process reloads.                             |
| JSON & languages   | Choose English or Español. A [local JSON file](example/src/tours.json) stands in for a server response.                                  |

## Add Cue to an Expo app

This is a local pre-release. Run `pnpm pack` in this repository to produce a tarball. Then in your Expo app run the following commands, adjusting the path to the tarball.

```sh
npx expo install react-native-svg react-native-safe-area-context
npm install ../react-native-cue/react-native-cue-0.1.0.tgz
```

The peer range targets React 19.1+ and React Native 0.82+ with native element geometry APIs. The example uses Expo SDK 58 and React Native 0.88. For Expo web, include `react-dom`, `react-native-web` and `@expo/metro-runtime` in the host app.

### A first tour

Use one full-screen provider above your navigator. Keep the tour array and storage instance stable between renders. Changing configuration identity starts a new session. Cue waits for storage to load before showing a tip.

```tsx
import { Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CueProvider, CueScrollView, Spotlight, type Tour } from 'react-native-cue';

const tours: Tour[] = [
  {
    id: 'tracker',
    title: 'Meet Tracker',
    steps: [
      { id: 'goal', title: 'Daily goal', body: 'Choose a step goal for your day.' },
      { id: 'week', title: 'This week', body: 'See how your activity adds up.' },
    ],
  },
];

export default function App() {
  return (
    <SafeAreaProvider>
      <CueProvider tours={tours}>
        <SafeAreaView style={{ flex: 1 }}>
          <CueScrollView contentContainerStyle={{ padding: 24, gap: 32 }}>
            <Spotlight id="goal" padding={8} radius={16}>
              <Text>8,000 steps</Text>
            </Spotlight>
            <Spotlight id="week">
              <Text>Weekly activity</Text>
            </Spotlight>
          </CueScrollView>
        </SafeAreaView>
      </CueProvider>
    </SafeAreaProvider>
  );
}
```

A step's `id` records progress. Its optional `target` selects a Spotlight and defaults to `id`. Keep IDs stable when editing copy or changing languages. A new step ID makes that tip eligible again.

### Navigation and ordering

Set `screen` from the focused route and use `onNavigate` to request a screen change. The host app owns navigation. Cue waits for the destination screen and its target before rendering the next tip. If multiple mounted tabs use the same target ID, give each Spotlight its own `screen` prop.

```tsx
const journey: Tour[] = [
  {
    id: 'welcome',
    title: 'First steps',
    steps: [
      {
        id: 'overview',
        screen: 'Today',
        title: 'Your activity',
        body: 'See the full history in Tracker.',
        nextLabel: 'Open Tracker',
      },
      {
        id: 'week',
        screen: 'Tracker',
        title: 'Weekly progress',
        body: 'Each bar is one day.',
      },
    ],
  },
];

<CueProvider tours={journey} screen={focusedRoute} onNavigate={navigate}>
  <AppNavigator />
</CueProvider>;
```

- On arrival, the first tour in array order with an unseen step on the focused screen wins. Subsequent steps follow the tour's order. When multiple tours qualify, the final card offers a separate follow-up with its own counter.
- Next, Open and Done acknowledge the current step. Skip tour, Escape and Android Back mark all currently defined steps of the active tour as seen. A new step added later remains eligible. Done leaves any other tour for a future visit.
- Use `autoStart={false}` on the provider for manual mode, or `autoStart: false` on individual tours to require an explicit start by ID.
- A visible tip blocks interaction with the content, including inside the cutout. The web dialog traps Tab and restores focus when the original element still exists.
- `CueScrollView` reveals mounted vertical targets immediately. Virtualized rows must be mounted by your app first. For native modals or portals, keep the provider and the highlighted content in the same view hierarchy. A missing or unmeasurable target leaves the screen interactive.

### React and imperative APIs

```tsx
import { director, useDirector } from 'react-native-cue';
import { Button } from 'react-native';

function Help() {
  const { ready, replay } = useDirector();
  return <Button disabled={!ready} title="Show me again" onPress={() => replay('tracker')} />;
}

// In a command handler outside React, while CueProvider is mounted
director.start('tracker');
```

| Action                      | Result                                                                              |
| --------------------------- | ----------------------------------------------------------------------------------- |
| `start()` / `start(id)`     | Start the first eligible tour here or resume a named tour at its first unseen step. |
| `replay(id)`                | Clear that tour and start from its beginning.                                       |
| `next()` / `continueTour()` | Acknowledge and advance. The latter accepts a follow-up at the end.                 |
| `skip()` / `dismiss()`      | Skip the active tour or close it without marking the current step.                  |
| `reset(id?)`                | Clear one tour or all configured tours without starting them.                       |

The hook exposes `ready`, `screen` and `active`. The imperative director also exposes `getState()`, `subscribe(listener)` and `flush()` for pending writes. For multiple roots, pass a stable `director={createDirector()}` instance to each provider, created once outside render.

## Inject progress storage

Without a store, progress lasts for the provider session. For per-installation persistence, pass a stable store without a `scope`. Pass a stable opaque `scope` for per-account progress, or set `namespace` to isolate apps sharing a store. Cue stores an array of acknowledged step IDs under a key built from namespace, scope and tour ID. It waits for reads and serializes writes. Use `onError` to report failed reads or writes. Progress still works in memory during that session.

```tsx
// An AsyncStorage instance already implements the contract.
import AsyncStorage from '@react-native-async-storage/async-storage';

<CueProvider tours={tours} storage={AsyncStorage} scope={accountId}>
  <Screens />
</CueProvider>;
```

```tsx
// Or adapt an existing MMKV instance once.
import { createMMKV } from 'react-native-mmkv';
import { mmkvStorage } from 'react-native-cue';

const storage = mmkvStorage(createMMKV({ id: 'tutorials' }));
```

Use `memoryStorage()` to share state across provider remounts in one process. A custom `CueStorage` only needs these two methods.

```ts
interface CueStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}
```

## Styling and optional motion

The same two-step tour uses the default card, a Midnight theme and a custom milestone card. The target and progress logic stay the same across all three designs.

<p align="center">
  <img width="31%" src="docs/classic.png" alt="Classic white card with purple actions" />
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/themes.gif" />
    <img width="31%" src="docs/style.png" alt="Midnight theme with a gold outline and action button" />
  </picture>
  <img width="31%" src="docs/custom.png" alt="Custom gold milestone card with a star and two stacked buttons" />
</p>

[Watch Style studio with Reanimated transitions (14s, MP4)](docs/themes.mp4)

Override any of `backdrop`, `outline`, `surface`, `text`, `muted`, `accent`, `onAccent`, `cardRadius` and `maxWidth` through `theme`. For a custom layout, `renderCard` receives [CardProps](src/card.tsx) with translated text, progress and actions. Keep all relevant actions accessible in a custom card, including Skip and the optional follow-up.

```tsx
import { CueCard, CueProvider } from 'react-native-cue';

<CueProvider
  tours={tours}
  theme={{ accent: '#ffda74', onAccent: '#271e3a', cardRadius: 28 }}
  renderCard={(props) => <CueCard {...props} />}
>
  <Screens />
</CueProvider>;
```

### Move the spotlight between targets

Install [Reanimated and Worklets for your Expo SDK](https://docs.expo.dev/versions/latest/sdk/reanimated/) to opt in. The main entry has no animation dependency. Import the moving cutout from the separate entry.

```tsx
import { CueProvider } from 'react-native-cue';
import { MovingSpotlight } from 'react-native-cue/reanimated';

<CueProvider tours={tours} spotlightTransition={MovingSpotlight} spotlightDuration={260}>
  <Screens />
</CueProvider>;
```

The first cutout appears in place. Once the next target is measured, the hole and its outline move and resize together, including their corner radius. Advancing again during the move starts from the current shape. The default duration is 260 ms. Omit `spotlightTransition` or set `spotlightDuration={0}` to snap between targets. Reduced motion disables both the cutout and card transitions.

In the playground, open **Animations**, leave **Move spotlight** on and choose **Instant** for the card. Tap **Play animation**, then **Next** to see the wide waveform highlight shrink into the round play button.

Choose Quick (140 ms), Default (260 ms) or Slow (600 ms) in the [Animations example](example/src/animations.tsx). The duration applies to both effects when enabled. The code sample updates with the controls.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/animations.gif" />
    <img width="280" src="docs/animations.png" alt="Soundcheck demo comparing the Slide entrance at 260 ms and Scale at 600 ms" />
  </picture>
</p>

[Watch Slide and Scale at full resolution (13s, MP4)](docs/animations.mp4)

### Animate a card

Cards appear instantly by default. To opt into the 210 ms fade and slide, pass `transition={FadeSlide}`. You can combine it with `spotlightTransition={MovingSpotlight}` or use it alone.

```tsx
import { FadeSlide } from 'react-native-cue/reanimated';

<CueProvider tours={tours} transition={FadeSlide}>
  <Screens />
</CueProvider>;
```

The transition wraps each new card after measurement. A custom `Transition` component receives `children` and `style`. Forward the style so positioning and clipping work. Cue bypasses transitions while the system preference is loading or reduced motion is enabled, including the browser's `prefers-reduced-motion`. Changes apply live. `useReducedMotion()` exposes the same preference for animations inside custom cards. Scrolling always happens without animation.

## JSON, OTA and languages

You can bundle tour data with the app, ship it in a compatible OTA update or fetch it before mounting Cue. A payload can reference only targets already implemented by that app version. Route mapping, callbacks, theme and motion stay in app code. A server cannot supply executable actions.

```json
{
  "schemaVersion": 1,
  "tours": [
    {
      "id": "welcome",
      "title": "welcome.title",
      "steps": [
        { "id": "weekly", "target": "week", "title": "week.title", "body": "week.body" }
      ]
    }
  ]
}
```

```tsx
import { loadTours } from 'react-native-cue';

const targets = { week: 'Tracker' };
const tours = await loadTours(
  async () => {
    const response = await fetch(configUrl);
    if (!response.ok) throw new Error('Tour configuration unavailable');
    return response.json();
  },
  targets,
  bundledTours,
);

<CueProvider
  screen="Tracker"
  tours={tours}
  translate={(key) => t(key)}
  labels={{
    next: 'Siguiente',
    skip: 'Omitir',
    done: 'Listo',
    open: (screen) => 'Abrir ' + screen,
    progress: (step, total) => step + ' de ' + total,
    followUp: (title) => 'Siguiente recorrido · ' + title,
  }}
>
  <Tracker />
</CueProvider>;
```

`parseTours(payload, targets)` validates local data synchronously. Schema 1 supports up to 50 tours and 30 steps per tour. Unknown targets and invalid steps discard the containing tour. The first valid occurrence of each tour ID wins. `loadTours` falls back on network or envelope errors and honors an empty list. Fetch once per visit to keep an active flow stable. The host controls caching, timeouts and request policy.

`translate` defaults to the identity function, so plain English strings work as-is. Use translation keys for titles, bodies and local `nextLabel` values. Supply button and counter text through `labels`. The [playground source](example/src/demos.tsx) shows both approaches.

## Development

- `pnpm check` runs formatting checks, lint, TypeScript, Jest and the [Builder Bob](https://oss.callstack.com/react-native-builder-bob/build) build.
- `pnpm test:package` packs and installs a local consumer, checks its types and exports Expo bundles for all three platforms while blocking optional dependencies.
- `pnpm exec playwright install chromium` followed by `pnpm test:web` runs the production web flows. Use `CUE_BROWSER=chrome pnpm test:web` for an existing Chrome install.

This repository has no publishing configuration or open-source license yet.
