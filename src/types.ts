export type Step = {
  /** A stable progress key within this tour. */
  id: string;
  /** The Spotlight id. Defaults to the step id. */
  target?: string;
  /** Omit for a single-screen tour. */
  screen?: string;
  title: string;
  body: string;
  /** A label for the explicit cross-screen action. */
  nextLabel?: string;
};

export type Tour = {
  id: string;
  title: string;
  steps: readonly Step[];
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
};

export type DirectorOptions = {
  tours: readonly Tour[];
  storage?: CueStorage;
  namespace?: string;
  /** Omit for progress shared on this installation. */
  scope?: string;
  autoStart?: boolean;
  onNavigate?: (screen: string) => void;
  onError?: (error: unknown) => void;
};

export type CueActions = {
  start(tourId?: string): void;
  replay(tourId: string): void;
  next(): void;
  continueTour(): void;
  skip(): void;
  dismiss(): void;
  reset(tourId?: string): void;
};
