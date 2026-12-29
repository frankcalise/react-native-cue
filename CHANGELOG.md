# Changelog

## 0.3.0

### Minor Changes

- a67a67f: Keep card actions visible while long text scrolls. Custom cards can pin actions with `renderActions` and request native heading focus with `useCueFocus`. The default card now moves screen reader focus on each step. Set `returnFocusRef` to return to a control when the tour ends. Use `CueRegion` to hide unrelated controls from native screen readers during interactive steps.
- ee407bb: Type step destinations, focused routes and navigation callbacks with an optional screen-name union on `Step`, `Tour` and `CueProvider`. The README shows a React Navigation 7 tabs handoff using the navigator layout.
- c566973: Use `useCueReveal` for virtualized rows and its returned refresh function for delayed layout changes. `CueScrollView` forwards refs and remeasures on scroll and content size changes. Cue now pins tips beside oversized targets when possible and reports unavailable targets after one second through `onTargetUnavailable`. Set `suspended` to temporarily release the overlay and Android Back without losing progress.

## 0.2.0

### Minor Changes

- 56378be: Let guides advance on a highlighted control, the tooltip button, either one or an app event. Opt in with `<Spotlight interactive>` and declare allowed interactions in the app’s JSON target registry. Existing tours keep their button-driven behavior.
- 19b9151: Play a one-off tour with `director.play()` or `useDirector().play()`. Guides can cross screens, report completion or skipping and optionally resume without changing onboarding progress.

## 0.1.0

Initial release of react-native-cue for iOS, Android and web.

- Guide people through a feature with spotlight cutouts, customizable cards and explicit actions to move between screens.
- Start tours on screen arrival, from React with `useDirector()`, or from an imperative director. Reveal offscreen targets in `CueScrollView`.
- Remember individual steps using a storage adapter. Share progress across an installation or scope it to an account.
- Load validated JSON tours with a local fallback. Translate content and action labels using your app’s localization tools.
- Opt into Reanimated 4 for moving spotlights and cards that follow the active target. Cue respects reduced motion.
- Keep keyboard focus inside the web dialog and support Escape and Android Back to skip a tour.
