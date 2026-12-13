import type { Tour } from './types';

type Targets = Readonly<Record<string, string>>;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function label(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}
function validId(value: unknown): value is string {
  return label(value, 80) && /^[a-zA-Z0-9._-]+$/.test(value);
}

function parseTour<Registry extends Targets>(raw: unknown, targets: Registry) {
  if (
    !record(raw) ||
    !validId(raw.id) ||
    !label(raw.title, 100) ||
    !Array.isArray(raw.steps) ||
    !raw.steps.length ||
    raw.steps.length > 30
  )
    return;
  const steps: Tour['steps'][number][] = [];
  for (const item of raw.steps as unknown[]) {
    if (
      !record(item) ||
      !validId(item.id) ||
      !validId(item.target) ||
      !Object.prototype.hasOwnProperty.call(targets, item.target) ||
      !label(item.title, 120) ||
      !label(item.body, 600) ||
      steps.some((step) => step.id === item.id)
    )
      return;
    const target = item.target as keyof Registry & string;
    steps.push({
      id: item.id,
      target,
      screen: targets[target],
      title: item.title,
      body: item.body,
    });
  }
  return { id: raw.id, title: raw.title, steps };
}

/** Parse untrusted JSON. Only app-owned targets determine routes. An incompatible
 * tour is dropped as a unit, so a missing target cannot change the next action. */
export function parseTours<const Registry extends Targets>(value: unknown, targets: Registry) {
  if (
    !record(value) ||
    value.schemaVersion !== 1 ||
    !Array.isArray(value.tours) ||
    value.tours.length > 50
  )
    return;
  const tours: Tour[] = [];
  const ids = new Set<string>();
  for (const raw of value.tours as unknown[]) {
    const tour = parseTour(raw, targets);
    if (!tour || ids.has(tour.id)) continue;
    ids.add(tour.id);
    tours.push(tour);
  }
  return tours;
}

/** Fetch one immutable visit's configuration. Network policy belongs to the app. */
export async function loadTours(
  read: () => Promise<unknown>,
  targets: Targets,
  fallback: readonly Tour[] = [],
): Promise<readonly Tour[]> {
  try {
    return parseTours(await read(), targets) ?? fallback;
  } catch {
    return fallback;
  }
}
