import {
  createDirector,
  type DirectorOptions,
  CueProvider,
  type CueProviderProps,
  type Step,
  type Tour,
} from '../src';

type Tabs = { Today: undefined; Tracker: undefined };
type Screen = keyof Tabs;
const step: Step<Screen> = { id: 'week', screen: 'Tracker', title: 'Week', body: 'Your week' };
const tours: Tour<Screen>[] = [{ id: 'intro', title: 'Intro', steps: [step] }];

const navigate = (_name: Screen) => {};
const options: DirectorOptions<Screen> = { tours, onNavigate: navigate };
const disconnect = createDirector().connect(options, 'Today');
disconnect();
// Inference from the tour list and explicit JSX parameters both constrain the destination.
<CueProvider tours={tours} onNavigate={(name) => navigate(name)}>
  {null}
</CueProvider>;
<CueProvider<Screen> tours={tours} screen="Today" onNavigate={(name) => navigate(name)}>
  {null}
</CueProvider>;

// @ts-expect-error A misspelled step destination is not a tab.
tours.push({ id: 'typo', title: 'Typo', steps: [{ ...step, screen: 'Traker' }] });
// @ts-expect-error Only a tab can be focused.
<CueProvider<Screen> tours={tours} screen="Other">
  {null}
</CueProvider>;
// @ts-expect-error The handler must accept every supported tab.
const wrong: CueProviderProps<Screen>['onNavigate'] = (_name: 'Tracker') => {};
void wrong;

const dynamic: Tour = {
  ...tours[0],
  steps: [
    { ...step, screen: 'Any route' },
    { id: 'basic', title: 'Basic', body: 'No screen' },
  ],
};
<CueProvider tours={[dynamic]} screen="Any route">
  {null}
</CueProvider>;
