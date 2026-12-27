export type Rect = { x: number; y: number; width: number; height: number };

export function placement(
  host: Rect,
  target: Rect,
  insets: { top: number; bottom: number },
  padding = 6,
  minimumHeight = 64,
) {
  if (![host, target].every((r) => [r.x, r.y, r.width, r.height].every(Number.isFinite)))
    return;
  const { width, height } = host;
  const x = target.x - host.x;
  const y = target.y - host.y;
  if (
    target.width <= 0 ||
    target.height <= 0 ||
    x >= width ||
    y >= height ||
    x + target.width <= 0 ||
    y + target.height <= 0
  )
    return;

  const left = Math.max(2, x - padding);
  const top = Math.max(2, y - padding);
  const right = Math.min(width - 2, x + target.width + padding);
  const bottom = Math.min(height - 2, y + target.height + padding);
  const above = top - insets.top - 28;
  const below = height - insets.bottom - bottom - 28;
  if (right <= left || bottom <= top) return;
  // If neither side fits, pin to the farther safe edge. Leave as much of
  // the target visible as possible, including a tappable area on large rows.
  const available = height - insets.top - insets.bottom - 24;
  if (available < 64) return;
  const hole = { x: left, y: top, width: right - left, height: bottom - top };
  if (Math.max(above, below) < minimumHeight) {
    const maxHeight = Math.min(available, Math.max(minimumHeight, available / 2));
    const card =
      below >= above
        ? { bottom: insets.bottom + 12, maxHeight }
        : { top: insets.top + 12, maxHeight };
    return { hole, card };
  }
  return {
    hole,
    card:
      below >= above
        ? { top: bottom + 16, maxHeight: below }
        : { bottom: height - top + 16, maxHeight: above },
  };
}

// A scroll viewport can be smaller than the screen (safe areas, fixed footers).
// Return an absolute content offset, preserving the current position when possible.
export function revealOffset(viewport: Rect, content: Rect, target: Rect) {
  const top = target.y - viewport.y;
  const bottom = top + target.height;
  if (target.height <= 0 || viewport.height <= 0 || !Number.isFinite(bottom)) return;
  if (top >= -1 && bottom <= viewport.height + 1) return;
  const offset = viewport.y - content.y;
  const limit = Math.max(0, content.height - viewport.height);
  const desired =
    top < 0 || target.height > viewport.height
      ? offset + top - 16
      : offset + bottom - viewport.height + 16;
  const y = Math.min(limit, Math.max(0, desired));
  if (Math.abs(y - offset) > 1) return y;
}
