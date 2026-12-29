import type {
  ActiveCue,
  CueActions,
  DirectorOptions,
  DirectorState,
  PlayOptions,
  PlayResult,
  Step,
  Tour,
} from './types';

const idle: DirectorState = { ready: false, screen: 'default' };
const route = (step: Step) => step.screen ?? 'default';

function validate(tours: readonly Tour[]) {
  const ids = new Set<string>();
  for (const tour of tours) {
    if (!tour.id || ids.has(tour.id) || !tour.steps.length) {
      throw new Error('Cue requires unique tour IDs and at least one step per tour.');
    }
    ids.add(tour.id);
    const steps = new Set<string>();
    for (const step of tour.steps) {
      if (!step.id || steps.has(step.id)) {
        throw new Error(`Cue requires unique step IDs in "${tour.id}".`);
      }
      steps.add(step.id);
    }
  }
}

export type Director = CueActions & {
  getState(): DirectorState;
  subscribe(listener: () => void): () => void;
  /** Resolves when all writes issued so far have settled. */
  flush(): Promise<void>;
  /** Managed by CueProvider. Returns a disposer. */
  connect<Screen extends string = string>(
    options: DirectorOptions<Screen>,
    screen?: Screen,
  ): () => void;
  setScreen(screen: string): void;
  /** Managed by Spotlight. Ignore stale presses after a step changes. */
  targetPressed(cue: ActiveCue): void;
};

/** Create an isolated director for another provider, app root or test. */
export function createDirector(): Director {
  const listeners = new Set<() => void>();
  let state = idle;
  let session: DirectorOptions | undefined;
  let progress = new Map<string, Set<string>>();
  let pending: { tour: Tour; step: Step; continued: boolean } | undefined;
  let writes = Promise.resolve();
  let queued: { run: () => void; cancel?: () => void }[] = [];
  let playing:
    | {
        seen: Set<string>;
        persist: boolean;
        resolve: (result: PlayResult) => void;
      }
    | undefined;

  function finish(result: PlayResult) {
    playing?.resolve(result);
    playing = undefined;
  }

  function publish(active?: ActiveCue) {
    state = {
      ready: state.ready,
      screen: state.screen,
      active,
      ...(pending && { navigating: true }),
    };
    listeners.forEach((listener) => listener());
  }

  function key(options: DirectorOptions, tour: Tour, temporary: boolean) {
    return JSON.stringify([
      options.namespace ?? 'react-native-cue',
      options.scope ?? null,
      tour.id,
      ...(temporary ? ['play'] : []),
    ]);
  }

  async function read(options: DirectorOptions, tour: Tour, temporary = false) {
    try {
      const raw = await options.storage?.getItem(key(options, tour, temporary));
      const value: unknown = raw ? JSON.parse(raw) : [];
      return new Set<string>(
        Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [],
      );
    } catch (error) {
      options.onError?.(error);
      return new Set<string>();
    }
  }

  function save(tour: Tour, ids: Set<string>, temporary = false) {
    if (!temporary) progress.set(tour.id, ids);
    const options = session;
    const storage = options?.storage;
    if (!options || !storage) return;
    const value = JSON.stringify([...ids]);
    // A slow write for step one must never overwrite a later acknowledgement.
    writes = writes
      .then(() => storage.setItem(key(options, tour, temporary), value))
      .catch((error) => options.onError?.(error));
  }

  function unseen(tour: Tour, step: Step) {
    return !progress.get(tour.id)?.has(step.id);
  }

  function firstHere(tour: Tour) {
    return tour.steps.find((step) => route(step) === state.screen && unseen(tour, step));
  }

  function eligible(except?: Tour) {
    return session?.tours.find(
      (tour) => tour !== except && tour.autoStart !== false && firstHere(tour),
    );
  }

  function show(tour?: Tour, step?: Step, continued = false, targetNavigates = false) {
    pending = undefined;
    if (!tour || !step) return publish();
    const screen = route(step);
    if (screen !== state.screen) {
      pending = { tour, step, continued };
      // The original press handler already requested the route. Wait for focus
      // without pushing the same screen a second time.
      if (targetNavigates) return publish();
      const navigate = session?.onNavigate;
      if (!navigate) {
        session?.onError?.(new Error(`Cue needs onNavigate to open "${screen}".`));
        return dismiss();
      }
      publish();
      try {
        navigate(screen);
      } catch (error) {
        pending = undefined;
        session?.onError?.(error);
        dismiss();
      }
      return;
    }
    const index = tour.steps.indexOf(step);
    const upcoming = tour.steps
      .slice(index + 1)
      .find((candidate) =>
        playing ? !playing.seen.has(candidate.id) : unseen(tour, candidate),
      );
    publish({
      tour,
      step,
      index,
      continued,
      upcoming,
      followUp: playing || upcoming ? undefined : eligible(tour),
    });
  }

  function onArrival() {
    if (pending && route(pending.step) === state.screen)
      return show(pending.tour, pending.step, pending.continued);
    if (playing) return dismiss();
    const tour = session?.autoStart !== false ? eligible() : undefined;
    show(tour, tour && firstHere(tour));
  }

  function dismiss() {
    finish('dismissed');
    pending = undefined;
    publish();
  }

  function advance(source: 'next' | 'continue' | 'target' | 'event') {
    const active = state.active;
    if (!active) return;
    const { tour, step, upcoming, followUp } = active;
    const mode = step.advanceOn;
    if (source === 'target') {
      if (mode !== 'target' && mode !== 'either') return;
    } else if (source !== 'event' && (mode === 'target' || typeof mode === 'object')) return;
    if (playing) {
      playing.seen.add(step.id);
      if (playing.persist) save(tour, upcoming ? playing.seen : new Set(), true);
      if (!upcoming) finish('completed');
    } else save(tour, new Set(progress.get(tour.id)).add(step.id));
    if (upcoming) return show(tour, upcoming, true, source === 'target');
    if (source === 'continue' && followUp) return show(followUp, firstHere(followUp));
    dismiss();
  }

  function whenReady(command: () => void, cancel?: () => void) {
    if (state.ready) command();
    else if (session) queued.push({ run: command, cancel });
    else cancel?.();
  }

  async function play(tour: Tour, options: PlayOptions = {}): Promise<PlayResult> {
    validate([tour]);
    const result = await new Promise<PlayResult>((resolve) => {
      whenReady(
        () => {
          finish('dismissed');
          pending = undefined;
          const run = { seen: new Set<string>(), persist: options.persist ?? false, resolve };
          playing = run;
          const current = session!;
          if (!run.persist || !current.storage) return show(tour, tour.steps[0]);
          publish();
          // A later play, dismissal or disconnect can supersede a slow read.
          void writes
            .then(() => read(current, tour, true))
            .then((seen) => {
              if (playing !== run) return;
              run.seen = seen;
              const next = tour.steps.find((step) => !seen.has(step.id));
              if (!next) seen.clear();
              show(tour, next ?? tour.steps[0]);
            });
        },
        () => resolve('dismissed'),
      );
    });
    if (result === 'completed') await options.onComplete?.();
    if (result === 'skipped') await options.onSkip?.();
    return result;
  }

  function start(id?: string, replay = false) {
    whenReady(() => {
      const tour = id === undefined ? eligible() : session?.tours.find((t) => t.id === id);
      if (!tour) return;
      if (replay) save(tour, new Set());
      const step =
        id === undefined ? firstHere(tour) : tour.steps.find((s) => unseen(tour, s));
      if (step) {
        finish('dismissed');
        show(tour, step);
      }
    });
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    flush: () => writes,
    connect(options, initialScreen) {
      const screen = initialScreen ?? 'default';
      if (session) throw new Error('Use createDirector() for each simultaneous CueProvider.');
      validate(options.tours);
      // One director can be reconnected to different navigators. The screen
      // union belongs to this connection, while stored state uses strings.
      const current = { ...options } as DirectorOptions;
      session = current;
      progress = new Map();
      state = { ready: false, screen };
      publish();

      async function hydrate() {
        await writes;
        const saved = await Promise.all(current.tours.map((tour) => read(current, tour)));
        if (session !== current) return;
        current.tours.forEach((tour, i) => progress.set(tour.id, saved[i]));
        state = { ...state, ready: true };
        const commands = queued;
        queued = [];
        if (commands.length) {
          publish();
          commands.forEach(({ run }) => run());
        } else onArrival();
      }
      void hydrate();
      return () => {
        if (session !== current) return;
        finish('dismissed');
        pending = undefined;
        queued.forEach(({ cancel }) => cancel?.());
        queued = [];
        session = undefined;
        progress.clear();
        state = idle;
        publish();
      };
    },
    setScreen(screen) {
      if (state.screen === screen || !session) return;
      state = { ...state, screen };
      if (state.ready) onArrival();
      else publish();
    },
    play,
    start,
    replay: (id) => start(id, true),
    dismiss: () => whenReady(dismiss),
    next: () => advance('next'),
    continueTour: () => advance('continue'),
    targetPressed(cue) {
      if (state.active === cue) advance('target');
    },
    emit(event) {
      const mode = state.active?.step.advanceOn;
      if (typeof mode === 'object' && mode.event === event) advance('event');
    },
    skip() {
      const tour = state.active?.tour;
      if (!tour) return;
      if (playing) {
        if (playing.persist) save(tour, new Set(), true);
        finish('skipped');
        return dismiss();
      }
      save(
        tour,
        new Set([...(progress.get(tour.id) ?? []), ...tour.steps.map((step) => step.id)]),
      );
      dismiss();
    },
    reset(id) {
      whenReady(() => {
        for (const tour of session?.tours ?? []) {
          if (id === undefined || tour.id === id) save(tour, new Set());
        }
        if (id === undefined || state.active?.tour.id === id || pending?.tour.id === id)
          dismiss();
      });
    },
  };
}

export const director = createDirector();
