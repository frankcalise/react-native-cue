import { Slot, router, usePathname } from 'expo-router';
import { useRef, useState } from 'react';
import { CueProvider, createDirector } from 'react-native-cue';
import { MovingSpotlight } from 'react-native-cue/reanimated';
import type { Text } from 'react-native';
import { GuideResultRef } from '../../support-ui';

const tours = [] as const;

// Keep the provider alive across the preview, Today and Tracker routes.
// Only this app knows the URLs that correspond to Cue's screen names.
export default function SupportLayout() {
  const [director] = useState(createDirector);
  const result = useRef<React.ComponentRef<typeof Text>>(null);
  const path = usePathname();
  const screen = path === '/today' ? 'Today' : path === '/tracker' ? 'Tracker' : 'Guide';

  return (
    <CueProvider
      director={director}
      tours={tours}
      returnFocusRef={result}
      screen={screen}
      onNavigate={(destination) => {
        if (destination === 'Today') router.replace('/today');
        else if (destination === 'Tracker') router.replace('/tracker');
        else throw new Error('Unknown support destination');
      }}
      spotlightTransition={MovingSpotlight}
    >
      <GuideResultRef.Provider value={result}>
        <Slot />
      </GuideResultRef.Provider>
    </CueProvider>
  );
}
