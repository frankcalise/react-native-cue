import type {
  ActiveCue,
  CueActions,
  DirectorOptions,
  DirectorState,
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
  connect(options: DirectorOptions, screen?: string): () => void;
  setScreen(screen: string): void;
};

/** Create an isolated director for another provider, app root or test. */
export function createDirector(): Director {
  const listeners = new Set<() => void>();
  let state = idle;
  let session: DirectorOptions | undefined;
  let progress = new Map<string, Set<string>>();
  let pending: { tour: Tour; step: Step; continued: boolean } | undefined;
  let writes = Promise.resolve();
  let queued: (() => void)[] = [];

  function publish(active?: ActiveCue) {
    state = { ready: state.ready, screen: state.screen, active };
    listeners.forEach((listener) => listener());
  }

  function key(options: DirectorOptions, tour: Tour) {
    return JSON.stringify([
      options.namespace ?? 'react-native-cue',
      options.scope ?? null,
      tour.id,
    ]);
  }

  function save(tour: Tour, ids: Set<string>) {
    progress.set(tour.id, ids);
    const options = session;
    const storage = options?.storage;
    if (!options || !storage) return;
    const value = JSON.stringify([...ids]);
    // A slow write for step one must never overwrite a later acknowledgement.
    writes = writes
      .then(() => storage.setItem(key(options, tour), value))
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

  function show(tour?: Tour, step?: Step, continued = false) {
    pending = undefined;
    if (!tour || !step) return publish();
    const screen = route(step);
    if (screen !== state.screen) {
      const navigate = session?.onNavigate;
      if (!navigate) {
        session?.onError?.(new Error(`Cue needs onNavigate to open "${screen}".`));
        return publish();
      }
      pending = { tour, step, continued };
      publish();
      try {
        navigate(screen);
      } catch (error) {
        pending = undefined;
        session?.onError?.(error);
      }
      return;
    }
    const index = tour.steps.indexOf(step);
    const upcoming = tour.steps.slice(index + 1).find((candidate) => unseen(tour, candidate));
    publish({
      tour,
      step,
      index,
      continued,
      upcoming,
      followUp: upcoming ? undefined : eligible(tour),
    });
  }

  function onArrival() {
    if (pending && route(pending.step) === state.screen)
      return show(pending.tour, pending.step, pending.continued);
    const tour = session?.autoStart !== false ? eligible() : undefined;
    show(tour, tour && firstHere(tour));
  }

  function dismiss() {
    pending = undefined;
    publish();
  }

  function advance(continueTour: boolean) {
    const active = state.active;
    if (!active) return;
    const { tour, step, upcoming, followUp } = active;
    save(tour, new Set(progress.get(tour.id)).add(step.id));
    if (upcoming) return show(tour, upcoming, true);
    if (continueTour && followUp) return show(followUp, firstHere(followUp));
    dismiss();
  }

  function whenReady(command: () => void) {
    if (state.ready) command();
    else if (session) queued.push(command);
  }

  function start(id?: string, replay = false) {
    whenReady(() => {
      const tour = id === undefined ? eligible() : session?.tours.find((t) => t.id === id);
      if (!tour) return;
      if (replay) save(tour, new Set());
      const step =
        id === undefined ? firstHere(tour) : tour.steps.find((s) => unseen(tour, s));
      if (step) {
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
    connect(options, screen = 'default') {
      if (session) throw new Error('Use createDirector() for each simultaneous CueProvider.');
      validate(options.tours);
      const current = { ...options };
      session = current;
      progress = new Map();
      state = { ready: false, screen };
      publish();

      async function hydrate() {
        await writes;
        const saved = await Promise.all(
          current.tours.map(async (tour) => {
            try {
              const raw = await current.storage?.getItem(key(current, tour));
              const value: unknown = raw ? JSON.parse(raw) : [];
              return new Set<string>(
                Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [],
              );
            } catch (error) {
              current.onError?.(error);
              return new Set<string>();
            }
          }),
        );
        if (session !== current) return;
        current.tours.forEach((tour, i) => progress.set(tour.id, saved[i]));
        state = { ...state, ready: true };
        const commands = queued;
        queued = [];
        if (commands.length) {
          publish();
          commands.forEach((run) => run());
        } else onArrival();
      }
      void hydrate();
      return () => {
        if (session !== current) return;
        pending = undefined;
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
    start,
    replay: (id) => start(id, true),
    dismiss: () => whenReady(dismiss),
    next: () => advance(false),
    continueTour: () => advance(true),
    skip() {
      const tour = state.active?.tour;
      if (!tour) return;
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
