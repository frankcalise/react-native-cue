import { fireEvent, render } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { CueProvider, Spotlight, useSpotlightTarget, createDirector, type Tour } from '../src';

// The test renderer has no layout engine. Playwright covers the measured overlay.
beforeEach(() => {
  jest.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(0);
});
afterEach(() => jest.restoreAllMocks());

const tours: Tour[] = [
  {
    id: 'test',
    title: 'Test',
    steps: [
      { id: 'one', target: 'save', advanceOn: 'target', title: 'Save', body: 'Tap Save' },
      { id: 'two', target: 'save', advanceOn: 'target', title: 'Again', body: 'Tap again' },
    ],
  },
];

function InternalControl({ save }: { save: () => void }) {
  const onPress = useSpotlightTarget(save);
  return (
    <Pressable onPress={onPress}>
      <Text>Save</Text>
    </Pressable>
  );
}

it.each(['forwarded', 'internal'])(
  'composes a %s handler without double-advancing',
  async (kind) => {
    const director = createDirector();
    const save = jest.fn();
    const { getByText, unmount } = await render(
      <CueProvider director={director} tours={tours}>
        <Spotlight id="save" interactive>
          {kind === 'forwarded' ? (
            <Pressable onPress={save}>
              <Text>Save</Text>
            </Pressable>
          ) : (
            <InternalControl save={save} />
          )}
        </Spotlight>
      </CueProvider>,
    );
    expect(director.getState().active?.step.id).toBe('one');
    await fireEvent.press(getByText('Save'));
    expect(save).toHaveBeenCalledTimes(1);
    expect(director.getState().active?.step.id).toBe('two');
    await fireEvent.press(getByText('Save'));
    expect(director.getState().active).toBeUndefined();
    await fireEvent.press(getByText('Save'));
    expect(save).toHaveBeenCalledTimes(3);
    await unmount();
  },
);
