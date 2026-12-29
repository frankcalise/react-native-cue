# react-native-cue

[![npm version](https://img.shields.io/npm/v/react-native-cue)](https://www.npmjs.com/package/react-native-cue)
[![Check Cue](https://github.com/frankcalise/react-native-cue/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/frankcalise/react-native-cue/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/frankcalise/react-native-cue/blob/main/LICENSE)

**Put your features in the spotlight.** Build guided tours for iOS, Android and web. Point to a control, scroll it into view and guide someone to the next screen. Cue remembers which tips they’ve seen using the storage you choose.

<p align="center">
  <img width="31%" src="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/gallery.png" alt="Cue playground with five interactive examples" />
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/handoff.gif" />
    <img width="31%" src="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/week.png" alt="A tour opens Tracker, highlights the weekly chart and scrolls down to the daily goal" />
  </picture>
  <img width="31%" src="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/style.png" alt="Midnight card highlighting a circular achievement badge" />
</p>

**Watch the demos** · [Today to Tracker (12s, MP4)](https://github.com/frankcalise/react-native-cue/blob/main/docs/handoff.mp4) · [Three card designs (14s, MP4)](https://github.com/frankcalise/react-native-cue/blob/main/docs/themes.mp4) · [Spotlight and card animations (11s, MP4)](https://github.com/frankcalise/react-native-cue/blob/main/docs/animations.mp4) · [Android screenshot](https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/tracker.png)

## Installation

In an Expo project, run the following command.

```sh
npx expo install react-native-cue react-native-svg react-native-safe-area-context
```

For a bare React Native app, install the same packages with your package manager. Run `npx pod-install` for iOS and rebuild your app if you added native dependencies.

```sh
npm install react-native-cue react-native-svg react-native-safe-area-context
```

Cue targets React 19.1+, React Native 0.82+, React Native SVG 15+ and Safe Area Context 5+. The [Expo playground](https://github.com/frankcalise/react-native-cue/tree/main/example) uses Expo SDK 58 and React Native 0.88. Expo web also needs `react-dom`, `react-native-web` and `@expo/metro-runtime`.

The core package works without Reanimated or a storage library. Add [persistent progress](#inject-progress-storage) or [animated transitions](#move-the-card-and-spotlight-together) when you need them.

## A first tour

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

## Navigation and ordering

Set `screen` from the focused route and use `onNavigate` to request a screen change. The host app owns navigation. Cue waits for the destination screen and its target before rendering the next tip. If multiple mounted tabs use the same target ID, give each Spotlight its own `screen` prop.

```tsx
type Tabs = { Today: undefined; Tracker: undefined };
const journey: Tour<keyof Tabs>[] = [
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

### React Navigation 7 tabs

Wrap the tab navigator’s content in its `layout` prop so the provider reads the tab state directly on every navigation change. Reading the nested route from a parent screen can leave Cue waiting for a tab that is already visible. The layout also covers the tab bar, so a custom tab button can render a `Spotlight`.

```tsx
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

const Tab = createBottomTabNavigator<Tabs>();

function ActivityTabs() {
  return (
    <Tab.Navigator
      layout={({ children, state, navigation }) => (
        <CueProvider<keyof Tabs>
          tours={journey}
          screen={state.routes[state.index].name}
          onNavigate={(name) => navigation.navigate(name)}
        >
          {children}
        </CueProvider>
      )}
    >
      <Tab.Screen name="Today" component={Today} />
      <Tab.Screen name="Tracker" component={Tracker} />
    </Tab.Navigator>
  );
}
```

Keep `journey` at module scope or memoize it. A new tours array reconnects the provider. `Tour<keyof Tabs>` checks each step’s screen name. `CueProvider<keyof Tabs>` checks the focused route and types the destination passed to `onNavigate`. The generic is optional and defaults to `string`. For one-off tours, type the argument to `play()` with the same screen union or validate incoming guides against your app’s target registry.

### Ordering and progress

- On arrival, the first tour in array order with an unseen step on the focused screen wins. Subsequent steps follow the tour's order. When multiple tours qualify, the final card offers a separate follow-up with its own counter.
- Next, Open and Done acknowledge the current step. Skip tour, Escape and Android Back mark all currently defined steps of the active tour as seen. A new step added later remains eligible. Done leaves any other tour for a future visit.
- Use `autoStart={false}` on the provider for manual mode, or `autoStart: false` on individual tours to require an explicit start by ID.
- By default a tip blocks interaction everywhere behind it. [Interactive steps](#interactive-steps) can open the highlighted control. The web focus trap includes that control and restores focus when the original element still exists.
- Set `suspended={!isFocused}` on the provider when another screen can cover its navigator. Cue removes the overlay and Back listener, keeps the current step, and remeasures on resume. Keep the provider mounted and its `screen` set to the underlying route. For native modals or portals, keep the provider and the highlighted content in the same view hierarchy.

### Scrolling and unavailable targets

`CueScrollView` reveals mounted vertical targets automatically. Scroll events update the measurement without canceling a pending reveal. If a step starts or the layout changes during a drag, Cue waits until you release the list before scrolling the target into view. Time spent dragging an offscreen or moving target does not count toward the one-second timeout. Cue also checks the target again when momentum ends. Your original scroll handlers still receive their events. Its ref exposes the underlying React Native scroll view, including `scrollTo`.

Android can cancel a drag without sending a drag-end event. If a step is waiting on that drag, Cue retries after three seconds without scroll activity. Holding your finger still for that long can also trigger the retry.

For a virtualized list or a custom wrapper, register a reveal function in a component **inside the provider and outside the row**. Cue calls it before measurement on step entry, resume, resize and font-scale changes. The optional second argument scopes the reveal callback to a screen.

`useCueReveal` returns a stable `refresh` function. Call it after a delayed scroll, a foldable layout change or another movement that doesn't trigger the target's own `onLayout`. It only remeasures the current step, so it won't run your reveal callback again. Repeated calls share a pending measurement. Use `useCueReveal({})` if you only need to refresh.

```tsx
function TrackerList() {
  const list = useRef<FlatList<Day>>(null);
  const refresh = useCueReveal(
    {
      goal: () => list.current?.scrollToIndex({ index: 30, animated: false }),
    },
    'Tracker',
  );

  return (
    <FlatList
      ref={list}
      data={days}
      onScroll={refresh}
      onContentSizeChange={refresh}
      getItemLayout={(_, index) => ({ length: 64, offset: 64 * index, index })}
      renderItem={({ item, index }) =>
        index === 30 ? (
          <Spotlight id="goal">
            <DayRow day={item} />
          </Spotlight>
        ) : (
          <DayRow day={item} />
        )
      }
    />
  );
}
```

When neither side fits, Cue pins the card to a safe edge and may cover part of the target. If a target still cannot be shown after one second of measurement at any display refresh rate, Cue leaves the screen interactive and calls `onTargetUnavailable({ tour, step, reason, retry })`. Reasons are `missing`, `offscreen`, `unmeasurable` and `unstable`. A late mount or layout change can still recover the step. Cue reports a failure once until the step recovers, changes or you explicitly retry.

The default keeps the tour pending without recording progress. Call `retry()` after a manual scroll finishes, or dismiss to settle a one-off `play()` as `'dismissed'` and allow replay.

```tsx
<CueProvider tours={tours} director={director} onTargetUnavailable={() => director.dismiss()}>
  <App />
</CueProvider>
```

## React and imperative APIs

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
| `play(tour, options?)`      | Play a standalone tour and await its outcome.                                       |
| `replay(id)`                | Clear that tour and start from its beginning.                                       |
| `emit(event)`               | Advance only if the current step is waiting for that event.                         |
| `next()` / `continueTour()` | Advance a button, either or manual step. The latter accepts a follow-up at the end. |
| `skip()` / `dismiss()`      | Skip the active tour or close it without marking the current step.                  |
| `reset(id?)`                | Clear one tour or all configured tours without starting them.                       |

The hook exposes `ready`, `screen` and `active`. The imperative director also exposes `getState()`, `subscribe(listener)` and `flush()` for pending writes. For multiple roots, pass a stable `director={createDirector()}` instance to each provider, created once outside render.

## Interactive steps

Wrap the control once. Its existing handler keeps doing the work.

```tsx
<Spotlight id="edit-goal" interactive>
  <Button title="Edit goal" onPress={toggleEditing} />
</Spotlight>
```

Choose how a step advances with `advanceOn`. You can set it in app code or in a validated JSON guide.

| `advanceOn`                 | What the user does                                                            |
| --------------------------- | ----------------------------------------------------------------------------- |
| `'button'` (default)        | Use the tooltip button. The target stays blocked, even if marked interactive. |
| `'target'`                  | Press the highlighted control. Cue hides the tooltip CTA.                     |
| `'either'`                  | Press the highlighted control or use the tooltip CTA.                         |
| `{ event: 'goal-changed' }` | Perform an action that causes the app to call `emit('goal-changed')`.         |
| `'manual'`                  | Wait for app code to call `next()`.                                           |

For target and either steps, wrap **one direct child** that accepts and forwards `onPress`. Cue calls its original handler with the original arguments, then advances. When the next step is on another screen, that handler owns navigation. Cue waits for the destination to become focused. Using the tooltip CTA still calls `onNavigate`. A custom control that owns its handler internally can use `const onPress = useSpotlightTarget(handlePress)` inside the wrapper.

A press acknowledges activation immediately. For asynchronous work, emit a named event after success from a store subscription or effect. Use the same director as the provider, via `useDirector().emit` or `director.emit`. Events are never queued. The playground observes the goal value so selecting the same goal twice cannot advance the guide.

Only the measured target rectangle receives touches. Keep the wrapper tight around the allowed controls. Skip remains available when a step waits for input, including on the last step. Custom cards should respect `showNext` and provide Skip when it is false.

## Guided support with Expo Router

Send a user a link to a guide for one task. In the [playground](https://github.com/frankcalise/react-native-cue/tree/main/example/src/app), the route `/guide/8f3k29` loads a [mock response](https://github.com/frankcalise/react-native-cue/blob/main/example/src/support.json). The user previews the steps and taps **Show me**. The guide starts on Today. The user taps **View Tracker**, reviews their goal, taps **Edit goal**, chooses a different value and finishes editing. The last card confirms the change. Open `/guide/flexible` to allow either the real Tracker button or the tooltip CTA for the first step. Both guides use identical app handlers.

Use `play()` from `useDirector()` or a mounted provider's director. The app owns the request, target registry and navigation. The same provider must stay mounted across all three routes. The [support layout](https://github.com/frankcalise/react-native-cue/blob/main/example/src/app/%28support%29/_layout.tsx) wraps Expo Router’s `Slot`, translates `usePathname()` into a screen name and maps `onNavigate` calls to `router.replace()`.

```tsx
import { parseTours, useDirector } from 'react-native-cue';
import { Button, Text } from 'react-native';

const targets = {
  'tracker-link': { screen: 'Today', interactive: true },
  'daily-goal': 'Tracker',
  'edit-goal': { screen: 'Tracker', interactive: true },
  'goal-options': { screen: 'Tracker', interactive: true, events: ['goal-changed'] },
};

function SupportPreview({ payload }: { payload: unknown }) {
  const { play } = useDirector();
  const guide = parseTours(payload, targets)?.[0];
  if (!guide) return <Text>This guide is unavailable.</Text>;

  return (
    <Button
      title="Show me"
      onPress={() => {
        void play(guide, {
          onComplete: () => console.log('Guide complete'),
          onSkip: () => console.log('Guide skipped'),
        });
      }}
    />
  );
}
```

The local registry grants capabilities. A plain screen name allows button steps only. Other JSON modes require `interactive: true` in the registry and an interactive Spotlight for touch access. Named events must appear in that target's `events` list. Remote manual steps also require `manual: true`. Cue drops the entire tour if a step requests an unapproved mode or event.

- `play(tour, options?)` replaces the current walkthrough. It starts at the first step, even when a configured tour shares its ID. It never registers the guide for auto-start or offers follow-ups.
- The promise returns a `PlayResult` of `'completed'`, `'skipped'` or `'dismissed'`. Dismissal includes replacement, leaving the expected route and disconnecting the provider. Only Done and Skip run their respective callbacks. Invalid tours and errors thrown by callbacks reject the promise.
- By default each play is temporary. With `persist: true` and a provider storage adapter, another play of the same ID resumes unfinished progress. Done or Skip clears that progress. Cue uses a separate key with the provider’s namespace and scope, preserving onboarding progress.
- Keep a link’s identifier opaque. A real backend should check the signed-in recipient and expiration before returning the guide. Validate the response against targets supported by that app version. If the guide cannot be shown, offer a way back to support.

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
  <img width="31%" src="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/classic.png" alt="Classic white card with purple actions" />
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/themes.gif" />
    <img width="31%" src="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/style.png" alt="Midnight theme with a gold outline and action button" />
  </picture>
  <img width="31%" src="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/custom.png" alt="Custom gold milestone card with a star and two stacked buttons" />
</p>

[Watch Style studio with Reanimated transitions (14s, MP4)](https://github.com/frankcalise/react-native-cue/blob/main/docs/themes.mp4)

Override any of `backdrop`, `outline`, `surface`, `text`, `muted`, `accent`, `onAccent`, `cardRadius` and `maxWidth` through `theme`. For a custom layout, `renderCard` receives [CardProps](https://github.com/frankcalise/react-native-cue/blob/main/src/card.tsx) with translated text, progress and actions. Keep all relevant actions accessible in a custom card, including Skip and the optional follow-up.

```tsx
import { CueProvider } from 'react-native-cue';

<CueProvider tours={tours} theme={{ accent: '#ffda74', onAccent: '#271e3a', cardRadius: 28 }}>
  <Screens />
</CueProvider>;
```

### Large text and screen readers

The default card scrolls the heading and body independently of its controls. With a custom card, place scrollable content in `renderCard` and put buttons in `renderActions`. Both receive the same props. Keep the footer compact enough for the available space and respect `showNext` on interactive steps.

Cue requests native accessibility focus on each new heading after a short delay so a closing menu can finish first. Use `useCueFocus(step)` on an accessible `Text` heading in a custom component. To restore focus after completion, Skip or dismissal, pass `returnFocusRef` pointing to a mounted control such as the button that opened the menu. If navigation removes that button, point the ref at an accessible element on the destination screen. The guided support example uses the result message, “Guide complete” or “Guide skipped.” Cue reads the ref when it delivers the focus request, so the element must be mounted by then. The web focus trap restores focus automatically.

On interactive steps, the screen reader needs to reach the highlighted control as well as the card. Some React Native builds ignore `experimental_accessibilityOrder`. Cue hides unrelated sibling `Spotlight` components from native screen readers while the step is visible. Group other content, like navigation and page summaries, in `CueRegion` to keep it out of the swipe order too. Unwrapped controls can still receive focus. Web handles this automatically.

```tsx
import { CueRegion, Spotlight } from 'react-native-cue';

function Screen() {
  return (
    <>
      <CueRegion>
        <PageHeader />
        <Summary />
      </CueRegion>
      <Spotlight id="tracker-link" interactive>
        <Button title="View Tracker" onPress={openTracker} />
      </Spotlight>
    </>
  );
}
```

`CueRegion` renders a React Native `View` and accepts its layout props. A region containing the current target stays available, so put unrelated controls in a separate region. When the step ends, Cue restores the accessibility props supplied by the app.

```tsx
function Tip({ step, title, body }: CardProps) {
  const heading = useCueFocus(step);
  return (
    <View>
      <Text ref={heading} accessible accessibilityRole="header">
        {title}
      </Text>
      <Text>{body}</Text>
    </View>
  );
}

function Guides() {
  const trigger = useRef<React.ComponentRef<typeof Pressable>>(null);
  return (
    <CueProvider
      tours={tours}
      autoStart={false}
      returnFocusRef={trigger}
      renderCard={(props) => <Tip {...props} />}
      renderActions={({
        skip,
        skipLabel,
        showNext,
        next,
        nextLabel,
        followUpLabel,
        continueTour,
      }) => (
        <View>
          {showNext && <Button title={nextLabel} onPress={next} />}
          {followUpLabel && <Button title={followUpLabel} onPress={continueTour} />}
          <Button title={skipLabel} onPress={skip} />
        </View>
      )}
    >
      <Pressable ref={trigger} onPress={() => director.replay('intro')}>
        <Text>Play intro</Text>
      </Pressable>
      <Screens />
    </CueProvider>
  );
}
```

### Move the card and spotlight together

Install [Reanimated 4 and Worklets for your Expo SDK](https://docs.expo.dev/versions/latest/sdk/reanimated/) to opt in.

```sh
npx expo install react-native-reanimated react-native-worklets
```

Import the effects you want from the separate entry.

```tsx
import { CueProvider } from 'react-native-cue';
import { FadeSlide, MovingSpotlight } from 'react-native-cue/reanimated';

<CueProvider
  tours={tours}
  transition={FadeSlide}
  spotlightTransition={MovingSpotlight}
  cardEntrance="tour"
  cardTransition="follow"
  spotlightDuration={260}
>
  <Screens />
</CueProvider>;
```

The last three props show the defaults. On the first step, the spotlight appears in place and `FadeSlide` brings in the card. On **Next**, the card stays mounted and moves only when its placement changes. The built-in card fades out the current title and body before revealing the next step’s text. The controls stay visible. The cutout and outline move and resize together. At the end, the overlay fades out.

| Prop                | Options                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cardEntrance`      | `"tour"` plays the configured entrance once, including when you resume partway through. `"step"` remounts the entrance on each step. `"none"` skips it. |
| `cardTransition`    | `"follow"` animates the measured card layout with the spotlight timing. `"instant"` snaps the card and updates its text immediately.                    |
| `spotlightDuration` | Movement time in milliseconds. The default is 260. Set it to 0 to disable movement. The entrance has its own timing.                                    |

Use `MovingSpotlight` alone for a moving cutout and a following card with no entrance. Use `FadeSlide` alone for a 210 ms entrance and a following card with a stationary cutout that jumps to each target. With neither effect, Cue is instant.

In [Animations](https://github.com/frankcalise/react-native-cue/blob/main/example/src/animations.tsx), select **Slow** (600 ms), then **Play animation** and **Next**. Watch the card follow the highlight from the waveform to the play button. Try **Step** with **Scale** to repeat the entrance or **Instant** to isolate the spotlight movement. The code sample updates as you change the controls.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/animations.gif" />
    <img width="280" src="https://raw.githubusercontent.com/frankcalise/react-native-cue/main/docs/animations.png" alt="Soundcheck with Tour and Follow selected, showing the waveform and play button" />
  </picture>
</p>

[Watch the card follow the spotlight at two speeds (11s, MP4)](https://github.com/frankcalise/react-native-cue/blob/main/docs/animations.mp4)

### Customize the entrance

To change the effect, define a stable transition outside render or memoize it when its settings change.

```tsx
import { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { createCardTransition } from 'react-native-cue/reanimated';

const Scale = createCardTransition(ZoomIn.duration(180).reduceMotion(ReduceMotion.System));
```

Pass `transition={Scale}` to keep the same follow behavior. A custom `Transition` component can also wrap the card directly. Forward its `style` and `children` for sizing and clipping. Pair it with `MovingSpotlight` to enable follow motion. If you supply `renderCard`, you control how the content updates inside the moving card.

Cue bypasses animations while the system preference is loading or reduced motion is enabled, including the browser's `prefers-reduced-motion`. Changes apply live. `useReducedMotion()` exposes the same preference for animations inside custom cards. Scrolling always happens without animation.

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

`translate` defaults to the identity function, so plain English strings work as-is. Use translation keys for titles, bodies and local `nextLabel` values. Supply button and counter text through `labels`. The [playground source](https://github.com/frankcalise/react-native-cue/blob/main/example/src/demos.tsx) shows both approaches.

## Run the playground

Use Node 24 and pnpm 10 to run the examples from a checkout.

```sh
git clone https://github.com/frankcalise/react-native-cue.git
cd react-native-cue
pnpm install --frozen-lockfile
pnpm ios # or pnpm android or pnpm web
```

The Expo app lives in [example](https://github.com/frankcalise/react-native-cue/tree/main/example). Metro resolves the package to the local source during development.

| Try                | What to look for                                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Play intro         | A button starts a two-step tour with `useDirector().replay`.                                                                                                      |
| Screen handoff     | Open Tracker, follow the spotlight down to Daily step goal, then choose Done or the next tour. Use Replay both tours to repeat the demo.                          |
| Style studio       | Compare Classic, Midnight and a custom card. Toggle the optional Reanimated entrance.                                                                             |
| Animations         | Compare a single entrance per tour with an entrance on each step. Slow down the card and spotlight to see how they move.                                          |
| Director & storage | Skip, restart, switch stores and reset. Device uses AsyncStorage. Memory lasts until the JS process reloads.                                                      |
| JSON & languages   | Choose English or Español. A [local JSON file](https://github.com/frankcalise/react-native-cue/blob/main/example/src/tours.json) stands in for a server response. |
| Guided support     | Tap the real controls, change the goal and compare two guides from the mock support service.                                                                      |

### Try a support link

Run `pnpm web` and open `/guide/8f3k29` on the printed origin. A production web host serving the single-page export must fall back to `index.html` for nested routes. For a device running Expo Go, append `/--/guide/8f3k29` to the Metro `exp://` URL. A native build made with the playground’s scheme can open `cue-playground://guide/8f3k29` directly.

The mock also accepts `/guide/expired` (unavailable), `/guide/incompatible` (unsupported schema) and `/guide/offline` (first request fails, retry succeeds). No backend setup is required.

## Development

- `pnpm check` runs formatting checks, lint, TypeScript, Jest and the [Builder Bob](https://oss.callstack.com/react-native-builder-bob/build) build.
- `pnpm test:package` installs a packed copy of Cue, checks its types and bundles two examples for all three platforms. It runs the first tour from this README with optional dependencies blocked, then tests the Reanimated entry. Pass a tarball path to test an existing release candidate.
- `pnpm exec playwright install chromium` followed by `pnpm test:web` runs the production web flows. Use `CUE_BROWSER=chrome pnpm test:web` for an existing Chrome install.

For changes that ship to npm, run `pnpm changeset` and commit the release note with your code. See the [release guide](https://github.com/frankcalise/react-native-cue/blob/main/RELEASING.md) for the version PR and publishing workflow.

See the [changelog](https://github.com/frankcalise/react-native-cue/blob/main/CHANGELOG.md) for release notes.

## License

[MIT](https://github.com/frankcalise/react-native-cue/blob/main/LICENSE) © Frank Calise
