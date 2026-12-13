import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from '../src/motion';

afterEach(() => jest.restoreAllMocks());

it('stays still while loading and follows live motion changes', async () => {
  let notify!: (value: boolean) => void;
  let resolve!: (value: boolean) => void;
  const initial = new Promise<boolean>((done) => {
    resolve = done;
  });
  const remove = jest.fn();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(initial);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_, fn) => {
    notify = fn as (value: boolean) => void;
    return { remove };
  });
  const { result, unmount } = await renderHook(() => useReducedMotion());
  const second = await renderHook(() => useReducedMotion());
  expect(AccessibilityInfo.addEventListener).toHaveBeenCalledTimes(1);
  expect(result.current).toBe(true);
  await act(async () => resolve(false));
  expect(result.current).toBe(false);
  await act(async () => notify(true));
  expect(result.current).toBe(true);
  await unmount();
  expect(remove).not.toHaveBeenCalled();
  await second.unmount();
  expect(remove).toHaveBeenCalled();
});

it('a stale read cannot reenable animation after a preference change', async () => {
  let notify!: (value: boolean) => void;
  let resolve!: (value: boolean) => void;
  const initial = new Promise<boolean>((done) => {
    resolve = done;
  });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(initial);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_, fn) => {
    notify = fn as (value: boolean) => void;
    return { remove: jest.fn() };
  });
  const { result, unmount } = await renderHook(() => useReducedMotion());
  await act(async () => {
    notify(true);
    resolve(false);
  });
  expect(result.current).toBe(true);
  await unmount();
});
