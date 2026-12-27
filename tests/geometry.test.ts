import { placement, revealOffset } from '../src/geometry';

const host = { x: 18, y: 50, width: 390, height: 800 };
const target = { x: 48, y: 150, width: 330, height: 100 };
const insets = { top: 59, bottom: 34 };

it('converts window coordinates to the screen origin and leaves safe room below', () => {
  const result = placement(host, target, insets);
  expect(result?.hole).toEqual({ x: 24, y: 94, width: 342, height: 112 });
  expect(result?.card).toEqual({ top: 222, maxHeight: 532 });
});

it('flips above a low control and recalculates on resize', () => {
  const resized = placement({ ...host, height: 300 }, target, { top: 0, bottom: 30 });
  expect(resized?.card).toEqual({ bottom: 222, maxHeight: 66 });
  const result = placement(host, { ...target, y: 680 }, insets);
  expect(result?.card).toEqual({ bottom: 192, maxHeight: 537 });
});

it.each([{ width: 0 }, { height: 0 }, { x: NaN }, { y: Infinity }, { y: -100 }, { x: 500 }])(
  'leaves the screen usable when a target cannot be shown (%o)',
  (override) => {
    expect(placement(host, { ...target, ...override }, insets)).toBeUndefined();
  },
);

describe('automatic vertical scrolling', () => {
  const viewport = { x: 0, y: 100, width: 390, height: 500 };
  const content = { ...viewport, height: 1400 };
  it('leaves visible targets alone', () => {
    expect(revealOffset(viewport, content, target)).toBeUndefined();
  });
  it('accounts for the viewport and existing offset in both directions', () => {
    const scrolled = { ...content, y: -200 };
    expect(revealOffset(viewport, scrolled, { ...target, y: 560 })).toBe(376);
    expect(revealOffset(viewport, scrolled, { ...target, y: -65 })).toBe(119);
  });
  it('clamps to the beginning and end without repeated scrolling', () => {
    expect(revealOffset(viewport, content, { ...target, y: 1400 })).toBe(900);
    const atEnd = { ...content, y: -800 };
    expect(revealOffset(viewport, atEnd, { ...target, y: 500 })).toBeUndefined();
    expect(revealOffset(viewport, atEnd, { ...target, y: -800 })).toBe(0);
  });
});

it('pins the card inside the safe area when a tall target leaves no room on either side', () => {
  const result = placement(host, { ...target, y: 110, height: 675 }, insets);
  expect(result?.card).toEqual({ bottom: 46, maxHeight: 341.5 });
  const lower = placement(host, { ...target, y: 145, height: 675 }, insets);
  expect(lower?.card).toEqual({ top: 71, maxHeight: 341.5 });
  expect(placement({ ...host, height: 100 }, { ...target, y: 60 }, insets)).toBeUndefined();
});
