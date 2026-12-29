import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { createContext, useContext, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { CueRegion, CueScrollView } from 'react-native-cue';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, purple, s } from './ui';

// The preview's Show me button unmounts during navigation. The destination
// screen supplies the result that receives focus after Done or Skip.
export const GuideResultRef = createContext<
  React.RefObject<React.ComponentRef<typeof Text> | null> | undefined
>(undefined);

export function SupportPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SafeAreaView style={s.page}>
      <CueScrollView contentContainerStyle={[s.container, { paddingTop: 12 }]}>
        <CueRegion style={{ gap: s.container.gap }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="All examples"
            onPress={() => router.replace('/')}
            style={[s.row, { alignSelf: 'flex-start', minHeight: 44 }]}
          >
            <Feather name="arrow-left" size={20} color={purple} />
            <Text style={{ color: purple, fontSize: 16, fontWeight: '600' }}>
              All examples
            </Text>
          </Pressable>
          <Text accessibilityRole="header" style={s.title}>
            {title}
          </Text>
        </CueRegion>
        {children}
      </CueScrollView>
    </SafeAreaView>
  );
}

export function GuideFooter() {
  const { guide } = useLocalSearchParams();
  const result = useContext(GuideResultRef);
  return (
    <CueRegion style={{ gap: 14 }}>
      {(guide === 'completed' || guide === 'skipped') && (
        <View style={[s.row, { justifyContent: 'center' }]}>
          <Feather
            name={guide === 'completed' ? 'check-circle' : 'skip-forward'}
            color={purple}
            size={18}
          />
          <Text
            ref={result}
            accessible
            accessibilityLiveRegion={Platform.OS === 'web' ? 'polite' : undefined}
            style={s.copy}
          >
            {guide === 'completed' ? 'Guide complete' : 'Guide skipped'}
          </Text>
        </View>
      )}
      <Button
        text="Open support link"
        icon="link"
        tone="quiet"
        onPress={() => router.replace('/guide/8f3k29')}
      />
    </CueRegion>
  );
}
