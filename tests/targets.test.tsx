import { createRef } from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import {
  AccessibilityInfo,
  BackHandler,
  Dimensions,
  Platform,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import {
  CueProvider,
  CueScrollView,
  Spotlight,
  createDirector,
  useCueReveal,
  type SpotlightTransitionProps,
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
let now = 0;
async function advance(count: number, frameMs = 16) {
  await act(async () => {
    for (let n = 0; n < count; n++) {
      const batch = [...frames.values()];
      frames.clear();
      now += frameMs;
      batch.forEach((fn) => fn(now));
    }
  });
}

beforeEach(() => {
  now = 0;
  jest.spyOn(performance, 'now').mockImplementation(() => now);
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

it.each([30, 60, 120])(
  'waits one second for a missing target at %i Hz, then lets the app dismiss play',
  async (hz) => {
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
    await advance(hz - 1, 1000 / hz);
    expect(fail).not.toHaveBeenCalled();
    await advance(1, 1001 - now);
    expect(fail).toHaveBeenCalledWith(
      expect.objectContaining({ tour, step: tour.steps[0], reason: 'missing' }),
    );
    await expect(play).resolves.toBe('dismissed');
  },
);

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

it('refreshes a settled target after a delayed scroll without replaying reveal or polling', async () => {
  const director = createDirector();
  const reveal = jest.fn();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const mask = jest.fn((_props: SpotlightTransitionProps) => null);
  const read = jest.fn(() => target);
  measure = read;
  let refresh!: () => void;
  function List() {
    refresh = useCueReveal({ row: reveal });
    return <Row />;
  }
  const ui = await render(
    <CueProvider director={director} tours={tours} spotlightTransition={mask}>
      <List />
    </CueProvider>,
  );
  await advance(2);
  expect(ui.getByText('A tip')).toBeTruthy();
  expect(mask.mock.calls.at(-1)?.[0].hole.y).toBe(194);
  const count = read.mock.calls.length;
  await advance(120);
  expect(read).toHaveBeenCalledTimes(count);
  read.mockReturnValue({ ...target, y: 420 });
  refresh();
  refresh();
  await advance(2);
  expect(read).toHaveBeenCalledTimes(count + 2);
  expect(mask.mock.calls.at(-1)?.[0].hole.y).toBe(414);
  expect(ui.getByText('A tip')).toBeTruthy();
  expect(reveal).toHaveBeenCalledTimes(1);
  await ui.unmount();
  refresh();
  expect(frames.size).toBe(0);
});

it('rechecks after scroll and content size events and preserves application callbacks', async () => {
  const director = createDirector();
  const scroll = jest.fn();
  const resize = jest.fn();
  const ui = await render(
    <CueProvider director={director} tours={tours}>
      <CueScrollView testID="list" onScroll={scroll} onContentSizeChange={resize}>
        <Row />
      </CueScrollView>
    </CueProvider>,
  );
  const list = ui.getByTestId('list');
  await advance(2);
  expect(ui.getByText('A tip')).toBeTruthy();
  measure = () => ({ ...target, y: 900 });
  const event = { nativeEvent: { contentOffset: { x: 0, y: 50 } } };
  await fireEvent.scroll(list, event);
  await advance(2);
  expect(scroll.mock.calls[0][0]).toMatchObject(event);
  expect(ui.queryByText('A tip')).toBeNull();
  measure = () => ({ ...target, y: 420 });
  await fireEvent(list, 'contentSizeChange', 390, 1200);
  await advance(2);
  expect(resize).toHaveBeenCalledWith(390, 1200);
  expect(ui.getByText('A tip')).toBeTruthy();
});

it('allows a virtual target to mount after 60 frames on a 120 Hz device', async () => {
  const director = createDirector();
  const fail = jest.fn();
  const app = (mounted: boolean) => (
    <CueProvider director={director} tours={tours} onTargetUnavailable={fail}>
      {mounted && <Row />}
    </CueProvider>
  );
  const ui = await render(app(false));
  await advance(90, 1000 / 120);
  await ui.rerender(app(true));
  await advance(2, 1000 / 120);
  expect(fail).not.toHaveBeenCalled();
  expect(ui.getByText('A tip')).toBeTruthy();
});

it('gives retry a full second even when a layout refresh is already pending', async () => {
  const director = createDirector();
  const fail = jest.fn((_event: TargetUnavailable) => {});
  let refresh!: () => void;
  function List() {
    refresh = useCueReveal({});
    return null;
  }
  await render(
    <CueProvider director={director} tours={tours} onTargetUnavailable={fail}>
      <List />
    </CueProvider>,
  );
  await advance(10, 100);
  expect(fail).toHaveBeenCalledTimes(1);
  refresh();
  await advance(5, 100);
  fail.mock.calls[0][0].retry();
  await advance(9, 100);
  expect(fail).toHaveBeenCalledTimes(1);
  await advance(1, 100);
  expect(fail).toHaveBeenCalledTimes(2);
});

async function renderScrollStep(
  advanceOn: 'target' | 'either',
  initialY = target.y,
  autoStart = true,
) {
  const director = createDirector();
  const ref = createRef<ScrollViewInstance>();
  const flow = [{ ...tour, steps: [{ ...tour.steps[0], advanceOn }] }];
  let offset = 0;
  const scrollTo = jest.fn(({ y }: { y: number }) => {
    offset = y;
  });
  const onScroll = jest.fn();
  const onBegin = jest.fn();
  const onEnd = jest.fn();
  const fail = jest.fn();
  let y = initialY;
  measure = () => ({ ...target, y: y - offset });
  const ui = await render(
    <CueProvider
      director={director}
      tours={flow}
      autoStart={autoStart}
      onTargetUnavailable={fail}
    >
      <CueScrollView
        ref={ref}
        testID="list"
        onScroll={onScroll}
        onScrollBeginDrag={onBegin}
        onScrollEndDrag={onEnd}
        onMomentumScrollEnd={onEnd}
      >
        <Spotlight testID="row" id="row" interactive>
          <Text>Control</Text>
        </Spotlight>
      </CueScrollView>
    </CueProvider>,
  );
  Object.assign(ref.current!, {
    getInnerViewRef: () => ({
      contains: () => true,
      parentElement: { getBoundingClientRect: () => host },
      getBoundingClientRect: () => ({ ...host, height: 1600, y: -offset }),
    }),
    scrollTo,
  });
  const list = ui.getByTestId('list');
  const event = () => ({ nativeEvent: { contentOffset: { x: 0, y: offset } } });
  return {
    ui,
    list,
    director,
    scrollTo,
    onBegin,
    onScroll,
    onEnd,
    fail,
    event,
    moveTarget: (nextY: number) => {
      y = nextY;
    },
    scrollBy: async (dy: number) => {
      offset += dy;
      await fireEvent.scroll(list, event());
    },
  };
}

it.each(['entry', 'content resize'] as const)(
  'keeps the reveal queued on %s when a scroll event arrives before measurement',
  async (trigger) => {
    const { ui, list, scrollTo, fail, moveTarget, scrollBy } = await renderScrollStep(
      'target',
      trigger === 'entry' ? 1100 : target.y,
    );
    if (trigger === 'content resize') {
      await advance(2);
      expect(ui.getByText('A tip')).toBeTruthy();
      moveTarget(1100);
      await fireEvent(list, 'contentSizeChange', 390, 1600);
    }
    await scrollBy(10);
    await advance(70);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 372, animated: false });
    expect(ui.getByText('A tip')).toBeTruthy();
    expect(fail).not.toHaveBeenCalled();
  },
);

it('defers a reveal when a step starts during a drag, even between scroll events', async () => {
  const { ui, list, director, onBegin, onEnd, scrollTo, event, scrollBy, fail } =
    await renderScrollStep('target', 1100, false);
  await fireEvent(list, 'scrollBeginDrag', event());
  expect(onBegin).toHaveBeenCalledWith(expect.objectContaining(event()));
  await act(async () => {
    director.replay(tour.id);
  });
  await advance(2);
  expect(scrollTo).not.toHaveBeenCalled();
  await scrollBy(25);
  await fireEvent(list, 'contentSizeChange', 390, 1600);
  // Holding the drag longer than the timeout must not dismiss the tour.
  await advance(75);
  expect(fail).not.toHaveBeenCalled();
  expect(scrollTo).not.toHaveBeenCalled();
  await fireEvent(list, 'scrollEndDrag', event());
  expect(onEnd).toHaveBeenCalledWith(expect.objectContaining(event()));
  await scrollBy(5);
  await advance(70);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(ui.getByText('A tip')).toBeTruthy();
  expect(fail).not.toHaveBeenCalled();
});

it.each([
  ['target', 'scrollEndDrag'],
  ['either', 'momentumScrollEnd'],
] as const)(
  'measures %s steps without fighting a drag and reveals again on %s',
  async (advanceOn, end) => {
    const { ui, list, director, scrollTo, onScroll, onEnd, event, scrollBy } =
      await renderScrollStep(advanceOn);
    await advance(2);
    expect(ui.getByText('A tip')).toBeTruthy();
    // Exercise a full drag and trailing momentum events without a drag callback.
    if (end === 'scrollEndDrag') await fireEvent(list, 'scrollBeginDrag', event());
    for (let i = 1; i <= 12; i++) {
      await scrollBy(25);
      await advance(1);
    }
    expect(onScroll).toHaveBeenCalledTimes(12);
    expect(scrollTo).not.toHaveBeenCalled();
    await advance(2);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(ui.queryByText('A tip')).toBeNull();
    // A momentum-end reveal can also arrive while measurement is still pending.
    await fireEvent(list, end, event());
    await advance(3);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 184, animated: false });
    expect(ui.getByText('A tip')).toBeTruthy();
    expect(director.getState().active?.step.id).toBe('first');
  },
);

describe('drag cancellation', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.useFakeTimers({
      doNotFake: [
        'performance',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'queueMicrotask',
        'nextTick',
        'setImmediate',
        'clearImmediate',
      ],
    });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function elapse(ms: number) {
    now += ms;
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
    await advance(3);
  }

  it('recovers a step started after a drag with no end event', async () => {
    const { ui, list, director, event, scrollTo, fail } = await renderScrollStep(
      'target',
      1100,
      false,
    );
    await fireEvent(list, 'scrollBeginDrag', event());
    await act(async () => {
      director.replay(tour.id);
    });
    await advance(2);
    await elapse(2000);
    expect(scrollTo).not.toHaveBeenCalled();
    await elapse(1100);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(ui.getByText('A tip')).toBeTruthy();
    expect(fail).not.toHaveBeenCalled();
  });

  it('reports a target that still cannot be revealed after recovery', async () => {
    const { list, event, scrollTo, fail } = await renderScrollStep('target', 1100);
    scrollTo.mockImplementation(() => {});
    await fireEvent(list, 'scrollBeginDrag', event());
    await advance(2);
    await elapse(3100);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(fail).not.toHaveBeenCalled();
    await elapse(1100);
    expect(fail).toHaveBeenCalledTimes(1);
    expect(fail).toHaveBeenCalledWith(expect.objectContaining({ reason: 'offscreen' }));
  });

  it('keeps waiting for a stationary finger on iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const { list, event, scrollTo, fail } = await renderScrollStep('target', 1100);
    await fireEvent(list, 'scrollBeginDrag', event());
    await advance(2);
    await elapse(4500);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(fail).not.toHaveBeenCalled();
    await fireEvent(list, 'scrollEndDrag', event());
    await advance(3);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('waits for movement to stop and cancels recovery on a normal release', async () => {
    const { ui, list, event, scrollBy, scrollTo, fail } = await renderScrollStep(
      'target',
      1100,
    );
    await fireEvent(list, 'scrollBeginDrag', event());
    await advance(2);
    await elapse(2000);
    await scrollBy(25);
    await advance(1);
    await elapse(2000);
    expect(scrollTo).not.toHaveBeenCalled();
    await fireEvent(list, 'scrollEndDrag', event());
    await advance(3);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(ui.getByText('A tip')).toBeTruthy();
    await scrollBy(-100);
    await advance(2);
    await elapse(4000);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(fail).toHaveBeenCalledTimes(1);
  });

  it.each(['dismiss', 'unmount'] as const)(
    'drops the pending recovery on %s',
    async (action) => {
      const { ui, list, director, event, scrollTo, fail } = await renderScrollStep(
        'target',
        1100,
      );
      await fireEvent(list, 'scrollBeginDrag', event());
      const before = jest.getTimerCount();
      await advance(2);
      expect(jest.getTimerCount()).toBe(before + 1);
      if (action === 'unmount') {
        await ui.unmount();
      } else {
        await act(async () => {
          director.dismiss();
        });
      }
      expect(jest.getTimerCount()).toBeLessThanOrEqual(before);
      await elapse(4000);
      expect(scrollTo).not.toHaveBeenCalled();
      expect(fail).not.toHaveBeenCalled();
    },
  );
});
