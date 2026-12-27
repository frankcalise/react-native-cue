import { createRef } from 'react';
import { act, render } from '@testing-library/react-native';
import { BackHandler, Dimensions, Text, View, type ScrollViewInstance } from 'react-native';
import {
  CueProvider,
  CueScrollView,
  Spotlight,
  createDirector,
  useCueReveal,
  type TargetUnavailable,
  type Tour,
} from '../src';

const tour: Tour = {
  id: 'tools',
  title: 'Tools',
  steps: [{ id: 'first', target: 'row', title: 'A tip', body: 'The body' }],
};
const tours = [tour];
const host = { x: 0, y: 0, width: 390, height: 800 };
const target = { x: 20, y: 200, width: 260, height: 56 };
let measure: () => typeof target;
const frames = new Map<number, FrameRequestCallback>();
let id = 0;
async function advance(count: number) {
  await act(async () => {
    for (let n = 0; n < count; n++) {
      const batch = [...frames.values()];
      frames.clear();
      batch.forEach((fn) => fn(n * 16));
    }
  });
}

beforeEach(() => {
  jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((fn) => {
    frames.set(++id, fn);
    return id;
  });
  jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((handle) => {
    if (handle != null) frames.delete(handle);
  });
  // RN's Jest View has native refs but no layout engine.
  measure = () => target;
  View.prototype.getBoundingClientRect = function (this: { props: { testID?: string } }) {
    return this.props.testID === 'row' ? measure() : host;
  };
});
afterEach(() => {
  frames.clear();
  delete View.prototype.getBoundingClientRect;
  jest.restoreAllMocks();
});

function Row() {
  return (
    <Spotlight testID="row" id="row">
      <Text>Original</Text>
    </Spotlight>
  );
}

it('lets the app dismiss a pending play when the target never mounts', async () => {
  const director = createDirector();
  const fail = jest.fn((_event: TargetUnavailable) => director.dismiss());
  await render(
    <CueProvider director={director} tours={[]} onTargetUnavailable={fail}>
      <View />
    </CueProvider>,
  );
  let play!: ReturnType<typeof director.play>;
  await act(async () => {
    play = director.play(tour);
  });
  await advance(59);
  expect(fail).not.toHaveBeenCalled();
  await advance(1);
  expect(fail).toHaveBeenCalledWith(
    expect.objectContaining({ tour, step: tour.steps[0], reason: 'missing' }),
  );
  await expect(play).resolves.toBe('dismissed');
});

it.each(['offscreen', 'unmeasurable', 'unstable'] as const)(
  'reports %s once and allows explicit remeasurement',
  async (reason) => {
    let y = 0;
    measure = () =>
      reason === 'unstable'
        ? { ...target, y: ++y }
        : reason === 'offscreen'
          ? { ...target, y: 900 }
          : { ...target, width: 0 };
    const director = createDirector();
    const fail = jest.fn((_event: TargetUnavailable) => {});
    const ui = await render(
      <CueProvider director={director} tours={tours} onTargetUnavailable={fail}>
        <Row />
      </CueProvider>,
    );
    await advance(120);
    expect(fail).toHaveBeenCalledTimes(1);
    expect(fail.mock.calls[0][0].reason).toBe(reason);
    expect(ui.queryByText('A tip')).toBeNull();
    expect(director.getState().active?.step.id).toBe('first');
    measure = () => target;
    fail.mock.calls[0][0].retry();
    await advance(2);
    expect(ui.getByText('A tip')).toBeTruthy();
  },
);

it('releases Back and the input shield while suspended, then resumes the same step', async () => {
  const director = createDirector();
  const back = new Set<Parameters<typeof BackHandler.addEventListener>[1]>();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, listener) => {
    back.add(listener);
    return { remove: () => back.delete(listener) };
  });
  const app = (suspended: boolean) => (
    <CueProvider director={director} tours={tours} suspended={suspended}>
      <Row />
    </CueProvider>
  );
  const ui = await render(app(false));
  await advance(2);
  const active = director.getState().active;
  expect(ui.getByText('A tip')).toBeTruthy();
  expect(back.size).toBe(1);
  await ui.rerender(app(true));
  await advance(70);
  expect(back.size).toBe(0);
  expect(ui.queryByText('A tip')).toBeNull();
  expect(ui.getByText('Original')).toBeTruthy();
  await ui.rerender(app(false));
  await advance(2);
  expect(director.getState().active).toBe(active);
  expect(ui.getByText('A tip')).toBeTruthy();
  await act(async () => {
    expect([...back][0]({ type: 'hardwareBackPress', timeStamp: 42 })).toBe(true);
  });
  expect(director.getState().active).toBeUndefined();
});

it('reveals a virtual row before it mounts and on resize, ignoring other screens and rerenders', async () => {
  const director = createDirector();
  const reveal = jest.fn();
  const wrong = jest.fn();
  function List() {
    useCueReveal({ row: () => reveal() });
    useCueReveal({ row: wrong }, 'Other');
    return null;
  }
  const app = (mounted: boolean) => (
    <CueProvider director={director} tours={tours}>
      <List />
      {mounted && <Row />}
    </CueProvider>
  );
  const ui = await render(app(false));
  expect(reveal).toHaveBeenCalledTimes(1);
  await advance(4);
  await ui.rerender(app(true));
  await advance(2);
  expect(ui.getByText('A tip')).toBeTruthy();
  expect(reveal).toHaveBeenCalledTimes(1);
  const window = Dimensions.get('window');
  try {
    await act(async () => {
      Dimensions.set({ window: { ...window, width: window.width + 1 } });
    });
    expect(reveal).toHaveBeenCalledTimes(2);
    expect(wrong).not.toHaveBeenCalled();
  } finally {
    await act(async () => {
      Dimensions.set({ window });
    });
  }
});

it('forwards and clears the actual scroll view ref', async () => {
  const ref = createRef<ScrollViewInstance>();
  const ui = await render(<CueScrollView ref={ref} />);
  expect(ref.current?.scrollTo).toEqual(expect.any(Function));
  await ui.unmount();
  expect(ref.current).toBeNull();
});
