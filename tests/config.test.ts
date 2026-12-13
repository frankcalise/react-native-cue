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
