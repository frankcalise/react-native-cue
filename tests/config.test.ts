import { loadTours, parseTours } from '../src/config';
const targets = { alarm: 'Settings' };
const step = {
  id: 'one',
  target: 'alarm',
  title: 'key',
  body: 'Tip',
  screen: 'Remote',
  onClick: 'ignored',
};
const tour = { id: 'tips', title: 'Walkthrough', steps: [step] };
const data = { schemaVersion: 1, tours: [tour] };
it('uses allowlisted screens, strips unexpected fields and rejects duplicates', () => {
  const parsed = parseTours({ ...data, tours: [tour, tour] }, targets);
  expect(parsed).toHaveLength(1);
  expect(parsed?.[0].steps).toEqual([
    { id: 'one', target: 'alarm', title: 'key', body: 'Tip', screen: 'Settings' },
  ]);
});
it.each([
  { target: 'unknown' },
  { target: 'toString' },
  { title: '' },
  { body: 'a'.repeat(601) },
  { id: 'one' },
])('drops the entire incompatible tour for %p', (override) => {
  expect(
    parseTours(
      { ...data, tours: [{ ...tour, steps: [step, { ...step, id: 'two', ...override }] }] },
      targets,
    ),
  ).toEqual([]);
});
it('falls back for network and schema errors but respects an explicit empty list', async () => {
  const fallback = [tour];
  expect(
    await loadTours(
      async () => {
        throw Error('offline');
      },
      targets,
      fallback,
    ),
  ).toBe(fallback);
  expect(await loadTours(async () => ({ ...data, schemaVersion: 2 }), targets, fallback)).toBe(
    fallback,
  );
  expect(await loadTours(async () => ({ ...data, tours: [] }), targets, fallback)).toEqual([]);
});

const interactive = { alarm: { screen: 'Settings', interactive: true, events: ['saved'] } };
const remote = (advanceOn: unknown) => ({
  ...data,
  tours: [
    { ...tour, steps: [{ ...step, interactive: true, events: ['untrusted'], advanceOn }] },
  ],
});

it('requires app permission for each capability in remote steps', () => {
  for (const mode of ['target', 'either', { event: 'saved' }]) {
    expect(parseTours(remote(mode), targets)).toEqual([]);
    expect(parseTours(remote(mode), interactive)?.[0].steps[0]).toMatchObject({
      advanceOn: mode,
      screen: 'Settings',
    });
  }
  expect(parseTours(remote('button'), targets)).toHaveLength(1);
  expect(parseTours(remote('manual'), interactive)).toEqual([]);
  expect(
    parseTours(remote('manual'), { alarm: { ...interactive.alarm, manual: true } }),
  ).toHaveLength(1);
  expect(
    parseTours(remote({ event: 'saved', onPress: 'remote' }), interactive)?.[0].steps[0]
      .advanceOn,
  ).toEqual({ event: 'saved' });
});
it.each(['tap', 42, null, {}, { event: '' }, { event: 'untrusted' }, { event: 'toString' }])(
  'rejects malformed or unapproved advance rules %p',
  (mode) => {
    expect(parseTours(remote(mode), interactive)).toEqual([]);
  },
);
