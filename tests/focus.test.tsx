import { createRef, useState } from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, Pressable, Text, View } from 'react-native';
import {
  CueProvider,
  CueRegion,
  Spotlight,
  createDirector,
  useCueFocus,
  type CardProps,
  type Tour,
} from '../src';

const tours: Tour[] = [
  {
    id: 'intro',
    title: 'Intro',
    steps: [
      { id: 'first', target: 'save', title: 'First', body: 'Step one' },
      { id: 'second', target: 'save', title: 'Second', body: 'Step two' },
    ],
  },
];
function Custom({ step, title }: CardProps) {
  const ref = useCueFocus(step);
  return (
    <Text ref={ref} accessible accessibilityRole="header">
      {title}
    </Text>
  );
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
  View.prototype.getBoundingClientRect = function (this: { props: { testID?: string } }) {
    return this.props.testID === 'save' || this.props.testID === 'share'
      ? { x: 10, y: 40, width: 100, height: 40 }
      : { x: 0, y: 0, width: 390, height: 800 };
  };
});
afterEach(() => {
  delete View.prototype.getBoundingClientRect;
  delete View.prototype.contains;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

it.each(['default', 'custom'])(
  'focuses the %s heading after a closing menu, then restores the trigger',
  async (kind) => {
    const director = createDirector();
    const trigger = createRef<React.ComponentRef<typeof Pressable>>();
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    function Menu() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <Pressable ref={trigger} onPress={() => setOpen(true)}>
            <Text>Menu</Text>
          </Pressable>
          {open && (
            <Pressable
              onPress={() => {
                setOpen(false);
                director.replay('intro');
                // Simulate native focus returning to the menu button after its exit.
                setTimeout(
                  () => AccessibilityInfo.sendAccessibilityEvent(trigger.current!, 'focus'),
                  250,
                );
              }}
            >
              <Text>Start</Text>
            </Pressable>
          )}
          <Spotlight id="save" testID="save">
            <Text>Save</Text>
          </Spotlight>
        </>
      );
    }
    const ui = await render(
      <CueProvider
        director={director}
        tours={tours}
        autoStart={false}
        returnFocusRef={trigger}
        renderCard={kind === 'custom' ? (props) => <Custom {...props} /> : undefined}
      >
        <Menu />
      </CueProvider>,
    );
    await fireEvent.press(ui.getByText('Start'));
    await advance(40);
    await advance(250);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenLastCalledWith(trigger.current, 'focus');
    await advance(150);
    expect(focus).toHaveBeenLastCalledWith(
      expect.objectContaining({ props: expect.objectContaining({ children: 'First' }) }),
      'focus',
    );
    await act(async () => director.next());
    await advance(40);
    await advance(400);
    expect(focus).toHaveBeenLastCalledWith(
      expect.objectContaining({ props: expect.objectContaining({ children: 'Second' }) }),
      'focus',
    );
    await act(async () => director.next());
    await advance(400);
    expect(focus).toHaveBeenCalledTimes(4);
    expect(focus).toHaveBeenLastCalledWith(trigger.current, 'focus');
    await ui.unmount();
  },
);

it('cancels stale focus requests on a delayed navigation handoff and unmount', async () => {
  const director = createDirector();
  const trigger = createRef<React.ComponentRef<typeof Text>>();
  const flow = [
    { ...tours[0], steps: [tours[0].steps[0], { ...tours[0].steps[1], screen: 'Details' }] },
  ];
  const app = (screen: string) => (
    <CueProvider
      director={director}
      screen={screen}
      tours={flow}
      returnFocusRef={trigger}
      onNavigate={jest.fn()}
    >
      <Text ref={trigger}>Menu</Text>
      <Spotlight id="save" testID="save">
        <Text>Save</Text>
      </Spotlight>
    </CueProvider>
  );
  const ui = await render(app('default'));
  await advance(40);
  expect(ui.getByText('First')).toBeTruthy();
  await act(async () => director.next());
  await advance(20); // Flush the frame that removes the previous overlay.
  expect(ui.queryByText('First')).toBeNull();
  await advance(600);
  expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
  await ui.rerender(app('Details'));
  await advance(40);
  expect(ui.getByText('Second')).toBeTruthy();
  await ui.unmount();
  await advance(500);
  expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
});

it('keeps the interactive target and its nested controls accessible, then restores sibling regions', async () => {
  const director = createDirector();
  const flow: Tour[] = [
    {
      ...tours[0],
      steps: [
        { ...tours[0].steps[0], advanceOn: 'target' },
        { ...tours[0].steps[1], target: 'share', advanceOn: 'either' },
      ],
    },
  ];
  // Jest has no native tree. Model a group containing Save and a nested label.
  type MockNode = { props: { testID?: string } };
  View.prototype.contains = function (this: MockNode, other: MockNode) {
    return (
      (this.props.testID === 'group' && other.props.testID === 'save') ||
      (this.props.testID === 'save' && other.props.testID === 'label')
    );
  };
  const ui = await render(
    <CueProvider director={director} tours={flow}>
      <CueRegion testID="nav" importantForAccessibility="yes">
        <Text>Navigation</Text>
      </CueRegion>
      <CueRegion testID="group">
        <Spotlight id="save" testID="save" interactive>
          <Pressable onPress={jest.fn()}>
            <CueRegion testID="label">
              <Text>Save</Text>
            </CueRegion>
          </Pressable>
        </Spotlight>
      </CueRegion>
      <Spotlight id="share" testID="share" interactive>
        <Pressable onPress={jest.fn()}>
          <Text>Share</Text>
        </Pressable>
      </Spotlight>
    </CueProvider>,
  );
  await advance(60);
  expect(ui.getByText('First')).toBeTruthy();
  expect(ui.queryByText('Navigation')).toBeNull();
  expect(ui.getByText('Save')).toBeTruthy();
  expect(ui.queryByText('Share')).toBeNull();
  await fireEvent.press(ui.getByText('Save'));
  await advance(60);
  expect(ui.getByText('Second')).toBeTruthy();
  expect(ui.queryByText('Navigation')).toBeNull();
  expect(ui.queryByText('Save')).toBeNull();
  expect(ui.getByText('Share')).toBeTruthy();
  await fireEvent.press(ui.getByText('Share'));
  await advance(60);
  expect(ui.getByText('Navigation')).toBeTruthy();
  expect(ui.getByTestId('nav').props.importantForAccessibility).toBe('yes');
  expect(ui.getByText('Save')).toBeTruthy();
  expect(ui.getByText('Share')).toBeTruthy();
});

it.each(['done', 'skip'] as const)(
  'focuses a result mounted just after %s on the destination screen',
  async (action) => {
    const director = createDirector();
    const result = createRef<React.ComponentRef<typeof Text>>();
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    const oneStep = [{ ...tours[0], steps: [tours[0].steps[0]] }];
    const app = (message?: string) => (
      <CueProvider director={director} tours={oneStep} returnFocusRef={result}>
        <Spotlight id="save" testID="save">
          <Text>Save</Text>
        </Spotlight>
        {message && (
          <Text accessible ref={result}>
            {message}
          </Text>
        )}
      </CueProvider>
    );
    const ui = await render(app());
    await advance(450);
    expect(ui.getByText('First')).toBeTruthy();
    focus.mockClear();
    await act(async () => {
      if (action === 'done') director.next();
      else director.skip();
    });
    // Expo Router publishes the result in a subsequent render.
    await advance(80);
    expect(result.current).toBeNull();
    expect(focus).not.toHaveBeenCalled();
    await ui.rerender(app(action === 'done' ? 'Guide complete' : 'Guide skipped'));
    await advance(350);
    expect(result.current).not.toBeNull();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith(result.current, 'focus');
  },
);
