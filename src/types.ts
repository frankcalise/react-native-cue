export type AdvanceOn = 'button' | 'target' | 'either' | 'manual' | { event: string };

export type Step<Screen extends string = string> = {
  /** A stable progress key within this tour. */
  id: string;
  /** The Spotlight id. Defaults to the step id. */
  target?: string;
  /** Omit for a single-screen tour. */
  screen?: Screen;
  title: string;
  body: string;
  /** A label for the explicit cross-screen action. */
  nextLabel?: string;
  /** Defaults to the tooltip button. Target activation requires an interactive Spotlight. */
  advanceOn?: AdvanceOn;
};

export type Tour<Screen extends string = string> = {
  id: string;
  title: string;
  steps: readonly Step<Screen>[];
  /** Set false for tours that can only be started explicitly. */
  autoStart?: boolean;
};

export type CueStorage = {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
};

export type ActiveCue = {
  tour: Tour;
  step: Step;
  index: number;
  /** True when advancing the current tour, including across screens. */
  continued?: boolean;
  upcoming?: Step;
  followUp?: Tour;
};

export type DirectorState = {
  ready: boolean;
  screen: string;
  active?: ActiveCue;
  /** Waiting for a destination screen between steps. */
  navigating?: boolean;
};

export type DirectorOptions<Screen extends string = string> = {
  tours: readonly Tour<Screen>[];
  storage?: CueStorage;
  namespace?: string;
  /** Omit for progress shared on this installation. */
  scope?: string;
  autoStart?: boolean;
  onNavigate?: (screen: Screen) => void;
  onError?: (error: unknown) => void;
};

export type PlayResult = 'completed' | 'skipped' | 'dismissed';

export type PlayOptions = {
  /** Resume an unfinished play using a separate storage key. Defaults to false. */
  persist?: boolean;
  onComplete?: () => void | Promise<void>;
  onSkip?: () => void | Promise<void>;
};

export type CueActions = {
  /** Play a single tour without adding it to the configured tours. */
  play(tour: Tour, options?: PlayOptions): Promise<PlayResult>;
  start(tourId?: string): void;
  replay(tourId: string): void;
  /** Signal a successful app action. Ignored unless the active step expects this event. */
  emit(event: string): void;
  next(): void;
  continueTour(): void;
  skip(): void;
  dismiss(): void;
  reset(tourId?: string): void;
};
