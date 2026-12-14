# Changelog

## 0.1.0

Initial release of react-native-cue for iOS, Android and web.

- Guide people through a feature with spotlight cutouts, customizable cards and explicit actions to move between screens.
- Start tours on screen arrival, from React with `useDirector()`, or from an imperative director. Reveal offscreen targets in `CueScrollView`.
- Remember individual steps using a storage adapter. Share progress across an installation or scope it to an account.
- Load validated JSON tours with a local fallback. Translate content and action labels using your app’s localization tools.
- Opt into Reanimated 4 for moving spotlights and cards that follow the active target. Cue respects reduced motion.
- Keep keyboard focus inside the web dialog and support Escape and Android Back to skip a tour.
