---
'react-native-cue': minor
---

Use `useCueReveal` for virtualized rows and its returned refresh function for delayed layout changes. `CueScrollView` forwards refs and remeasures on scroll and content size changes. Cue now pins tips beside oversized targets when possible and reports unavailable targets after one second through `onTargetUnavailable`. Set `suspended` to temporarily release the overlay and Android Back without losing progress.
