import type { AdvanceOn, Tour } from './types';

export type TargetDefinition =
  | string
  | {
      screen: string;
      interactive?: boolean;
      events?: readonly string[];
      manual?: boolean;
    };
export type TargetRegistry = Readonly<Record<string, TargetDefinition>>;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function label(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}
function validId(value: unknown): value is string {
  return label(value, 80) && /^[a-zA-Z0-9._-]+$/.test(value);
}

// A string registration grants presentation only. Never copy capabilities
// from the payload, even if the server sends an entire target definition.
function parseAdvance(value: unknown, definition: TargetDefinition): AdvanceOn | undefined {
  if (value === 'button') return value;
  if (typeof definition === 'string' || !definition.interactive) return;
  if (value === 'target' || value === 'either') return value;
  if (value === 'manual' && definition.manual) return value;
  if (record(value) && validId(value.event) && definition.events?.includes(value.event))
    return { event: value.event };
}

function parseTour<Registry extends TargetRegistry>(raw: unknown, targets: Registry) {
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
    const definition = targets[target];
    const advanceOn = parseAdvance(item.advanceOn, definition);
    if (item.advanceOn !== undefined && !advanceOn) return;
    steps.push({
      id: item.id,
      target,
      screen: typeof definition === 'string' ? definition : definition.screen,
      ...(advanceOn && { advanceOn }),
      title: item.title,
      body: item.body,
    });
  }
  return { id: raw.id, title: raw.title, steps };
}

/** Parse untrusted JSON. Only app-owned targets determine routes. An incompatible
 * tour is dropped as a unit, so a missing target cannot change the next action. */
export function parseTours<const Registry extends TargetRegistry>(
  value: unknown,
  targets: Registry,
) {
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
  targets: TargetRegistry,
  fallback: readonly Tour[] = [],
): Promise<readonly Tour[]> {
  try {
    return parseTours(await read(), targets) ?? fallback;
  } catch {
    return fallback;
  }
}
