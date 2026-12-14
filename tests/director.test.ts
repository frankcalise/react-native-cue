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
