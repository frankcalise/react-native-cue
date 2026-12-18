import { createDirector, type Director } from '../src/director';
import { memoryStorage, mmkvStorage } from '../src/storage';
import type { Tour, CueStorage } from '../src/types';

const a = { id: 'a', title: 'A', body: 'First' };
const b = { id: 'b', title: 'B', body: 'Last' };
const tour: Tour = { id: 'main', title: 'Main', steps: [a, b] };
const extra: Tour = { id: 'bonus', title: 'Bonus', steps: [a] };
function ready(d: Director) {
  return new Promise<void>((resolve) => {
    if (d.getState().ready) return resolve();
    const off = d.subscribe(() => {
      if (d.getState().ready) {
        off();
        resolve();
      }
    });
  });
}

it('waits for storage and resumes at the first unseen step, even with commands queued', async () => {
  let finish!: (value: string) => void;
  const read = new Promise<string>((resolve) => {
    finish = resolve;
  });
  const d = createDirector();
  d.connect({ tours: [tour], storage: { getItem: () => read, setItem: jest.fn() } });
  d.start('main');
  expect(d.getState()).toMatchObject({ ready: false, active: undefined });
  finish('["a"]');
  await ready(d);
  expect(d.getState().active?.step).toEqual(b);
  d.dismiss();
  d.start();
  expect(d.getState().active?.step).toEqual(b);
  d.next();
  d.start();
  expect(d.getState().active).toBeUndefined();
});

it('waits for focused screen, then resumes explicit handoff even in manual mode', async () => {
  const d = createDirector(),
    navigate = jest.fn();
  const flow = { ...tour, steps: [a, { ...b, screen: 'Tracker' }] };
  d.connect({ tours: [flow], onNavigate: navigate, autoStart: false });
  await ready(d);
  expect(d.getState().active).toBeUndefined();
  d.start('main');
  expect(d.getState().active?.continued).toBe(false);
  d.next();
  expect(navigate).toHaveBeenCalledWith('Tracker');
  expect(d.getState().active).toBeUndefined();
  d.setScreen('Tracker');
  expect(d.getState().active?.step.id).toBe('b');
  expect(d.getState().active?.continued).toBe(true);
  d.dismiss();
  d.start('main');
  expect(d.getState().active?.continued).toBe(false);
});

it('picks by array order, offers the next tour and leaves other screens eligible after Done', async () => {
  const d = createDirector();
  const third = { ...tour, id: 'elsewhere', steps: [{ ...a, screen: 'Other' }] };
  d.connect({ tours: [tour, extra, third] });
  await ready(d);
  expect(d.getState().active?.tour.id).toBe('main');
  d.next();
  expect(d.getState().active?.followUp).toBe(extra);
  d.continueTour();
  expect(d.getState().active?.tour).toBe(extra);
  d.next();
  expect(d.getState().active).toBeUndefined();
  d.setScreen('Other');
  expect(d.getState().active?.tour).toBe(third);
});

it('skips existing steps, preserves unrelated tours and shows new features with a new id', async () => {
  const d = createDirector(),
    storage = memoryStorage();
  const off = d.connect({ tours: [tour, extra], storage });
  await ready(d);
  d.skip();
  expect(d.getState().active).toBeUndefined();
  d.start();
  expect(d.getState().active?.tour).toBe(extra);
  off();
  d.connect({ tours: [{ ...tour, steps: [a, b, { ...a, id: 'c' }] }], storage });
  await ready(d);
  expect(d.getState().active?.step.id).toBe('c');
  d.reset('main');
  d.start();
  expect(d.getState().active?.step).toBe(a);
});

it('supports a sync MMKV-shaped instance, scoped progress and explicit replay', async () => {
  const data = new Map<string, string>();
  const storage = mmkvStorage({
    getString: (key) => data.get(key),
    set: (key, v) => data.set(key, v),
  });
  const d = createDirector();
  const options = { tours: [tour], storage };
  let off = d.connect(options);
  await ready(d);
  d.next();
  off();
  off = d.connect({ ...options, scope: 'other' });
  await ready(d);
  expect(d.getState().active?.step).toBe(a);
  d.skip();
  off();
  d.connect(options);
  await ready(d);
  expect(d.getState().active?.step).toBe(b);
  d.replay('main');
  expect(d.getState().active?.step).toBe(a);
  await d.flush();
  expect(data.size).toBe(2);
});

it('serializes writes even with a slow async adapter', async () => {
  let finish!: () => void;
  const wait = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const values: string[] = [];
  const storage: CueStorage = {
    getItem: async () => null,
    setItem: async (_, value) => {
      values.push(value);
      await wait;
    },
  };
  const d = createDirector();
  d.connect({ tours: [tour], storage });
  await ready(d);
  d.next();
  d.next();
  await Promise.resolve();
  expect(values).toEqual(['["a"]']);
  finish();
  await d.flush();
  expect(values).toEqual(['["a"]', '["a","b"]']);
});

it('ignores stale reads from a previous session', async () => {
  const d = createDirector();
  let resolve!: (value: string) => void;
  const read = new Promise<string>((done) => {
    resolve = done;
  });
  const off = d.connect({
    tours: [tour],
    storage: { getItem: () => read, setItem: jest.fn() },
  });
  await Promise.resolve();
  off();
  d.connect({ tours: [extra] });
  await ready(d);
  resolve('["a"]');
  await read;
  await Promise.resolve();
  await Promise.resolve();
  expect(d.getState().active?.tour).toBe(extra);
});

it('reports broken storage and continues in memory', async () => {
  const d = createDirector(),
    onError = jest.fn();
  d.connect({
    tours: [tour],
    storage: {
      getItem: () => '{',
      setItem: async () => {
        throw Error('full');
      },
    },
    onError,
  });
  await ready(d);
  d.next();
  await d.flush();
  expect(d.getState().active?.step).toBe(b);
  expect(onError).toHaveBeenCalledTimes(2);
});

it('rejects duplicate ids and concurrent providers', () => {
  const d = createDirector();
  expect(() => d.connect({ tours: [tour, tour] })).toThrow(/unique tour/);
  expect(() => d.connect({ tours: [{ ...tour, steps: [a, a] }] })).toThrow(/unique step/);
  d.connect({ tours: [] });
  expect(() => d.connect({ tours: [] })).toThrow(/simultaneous/);
});

it('plays a temporary tour from the beginning without changing onboarding or offering a follow-up', async () => {
  const d = createDirector();
  const storage = { getItem: jest.fn(() => '["a"]'), setItem: jest.fn() };
  const onComplete = jest.fn();
  const onSkip = jest.fn();
  d.connect({ tours: [tour, extra], storage });
  const result = d.play(tour, { onComplete, onSkip });
  await ready(d);
  expect(d.getState().active?.step).toBe(a);
  d.next();
  expect(d.getState().active?.step).toBe(b);
  expect(d.getState().active?.followUp).toBeUndefined();
  d.next();
  d.next();
  await expect(result).resolves.toBe('completed');
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(onSkip).not.toHaveBeenCalled();
  d.start('main');
  expect(d.getState().active?.step).toBe(b);
  const replay = d.play(tour, { persist: false, onComplete, onSkip });
  d.skip();
  await expect(replay).resolves.toBe('skipped');
  await d.flush();
  expect(onSkip).toHaveBeenCalledTimes(1);
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(storage.getItem).toHaveBeenCalledTimes(2);
});

it('requests the first route and hands off a stand-alone guide without registering it', async () => {
  const d = createDirector();
  const onNavigate = jest.fn();
  d.connect({ tours: [], onNavigate }, 'Guide');
  await ready(d);
  const result = d.play({
    ...tour,
    steps: [
      { ...a, screen: 'Today' },
      { ...b, screen: 'Tracker' },
    ],
  });
  expect(onNavigate).toHaveBeenCalledWith('Today');
  expect(d.getState().active).toBeUndefined();
  d.setScreen('Today');
  expect(d.getState().active?.step.id).toBe('a');
  d.next();
  expect(onNavigate).toHaveBeenLastCalledWith('Tracker');
  d.setScreen('Tracker');
  expect(d.getState().active?.continued).toBe(true);
  d.next();
  await expect(result).resolves.toBe('completed');
  d.start('main');
  expect(d.getState().active).toBeUndefined();
});

it('settles plays on replacement, dismissal, route changes and disconnects, including during hydration', async () => {
  const d = createDirector();
  const off = d.connect({ tours: [extra] });
  const loading = d.play(tour);
  off();
  await expect(loading).resolves.toBe('dismissed');
  await expect(d.play(tour)).resolves.toBe('dismissed');
  const close = d.connect({ tours: [extra] });
  await ready(d);
  const first = d.play(tour);
  const second = d.play(tour);
  await expect(first).resolves.toBe('dismissed');
  d.start('bonus');
  await expect(second).resolves.toBe('dismissed');
  const third = d.play(tour);
  d.setScreen('Other');
  await expect(third).resolves.toBe('dismissed');
  d.setScreen('default');
  const last = d.play(tour);
  close();
  await expect(last).resolves.toBe('dismissed');
});

it('resumes only unfinished persistent plays and keeps their storage separate from matching tour IDs', async () => {
  const storage = memoryStorage();
  const d = createDirector();
  const options = { tours: [tour], storage };
  const disconnect = d.connect(options);
  await ready(d);
  const first = d.play(tour, { persist: true });
  await activeStep(d);
  d.next();
  d.dismiss();
  await expect(first).resolves.toBe('dismissed');
  disconnect();
  d.connect(options);
  await ready(d);
  expect(d.getState().active?.step.id).toBe('a');
  const second = d.play(tour, { persist: true });
  expect(await activeStep(d)).toBe('b');
  d.next();
  await expect(second).resolves.toBe('completed');
  const third = d.play(tour, { persist: true });
  expect(await activeStep(d)).toBe('a');
  d.skip();
  await expect(third).resolves.toBe('skipped');
});

function activeStep(d: Director) {
  return new Promise<string>((resolve) => {
    const off = d.subscribe(() => {
      const active = d.getState().active;
      if (active) {
        off();
        resolve(active.step.id);
      }
    });
  });
}

it('rejects invalid tours before interruption and settles failed navigation', async () => {
  const d = createDirector();
  const onError = jest.fn();
  d.connect({ tours: [extra], onError });
  await ready(d);
  await expect(d.play({ ...tour, steps: [] })).rejects.toThrow(/at least one/);
  expect(d.getState().active?.tour).toBe(extra);
  await expect(d.play({ ...tour, steps: [{ ...a, screen: 'Other' }] })).resolves.toBe(
    'dismissed',
  );
  expect(onError).toHaveBeenCalledTimes(1);
});

it('leaves target navigation to the host press and rejects stale and unrelated signals', async () => {
  const d = createDirector();
  const onNavigate = jest.fn();
  d.connect({ tours: [], onNavigate });
  await ready(d);
  const done = d.play({
    ...tour,
    steps: [
      { ...a, advanceOn: 'target' },
      { ...b, screen: 'Other', advanceOn: { event: 'saved' } },
      { ...a, id: 'end', screen: 'Other', advanceOn: 'manual' },
    ],
  });
  const first = d.getState().active!;
  d.next();
  d.continueTour();
  d.emit('saved');
  expect(d.getState().active).toBe(first);
  d.targetPressed(first);
  expect(onNavigate).not.toHaveBeenCalled();
  expect(d.getState().active).toBeUndefined();
  d.setScreen('Other');
  const second = d.getState().active!;
  d.targetPressed(first);
  d.targetPressed(second);
  d.next();
  d.emit('failed');
  expect(d.getState().active).toBe(second);
  d.emit('saved');
  d.emit('saved');
  expect(d.getState().active?.step.id).toBe('end');
  d.next();
  await expect(done).resolves.toBe('completed');
});

it('either supports the CTA and the target, while a normal step ignores target activation', async () => {
  const d = createDirector();
  const onNavigate = jest.fn();
  const steps: Tour['steps'] = [
    { ...a, advanceOn: 'either' },
    { ...b, screen: 'Other' },
  ];
  d.connect({ tours: [{ ...tour, steps }], onNavigate });
  await ready(d);
  d.next();
  expect(onNavigate).toHaveBeenCalledWith('Other');
  d.setScreen('Other');
  d.targetPressed(d.getState().active!);
  expect(d.getState().active?.step).toBe(steps[1]);
  d.setScreen('default');
  d.replay('main');
  const first = d.getState().active!;
  d.targetPressed(first);
  d.targetPressed(first);
  expect(onNavigate).toHaveBeenCalledTimes(1);
  d.setScreen('Other');
  expect(d.getState().active?.step).toBe(steps[1]);
});
