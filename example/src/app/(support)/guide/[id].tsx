import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { parseTours, useDirector, type Tour } from 'react-native-cue';
import { Stage } from '../../../stage';
import { getGuide } from '../../../support-api';
import { SupportPage } from '../../../support-ui';
import { Button, Panel, Source, gold, purple, s } from '../../../ui';

const targets = {
  'tracker-link': { screen: 'Today', interactive: true },
  'daily-goal': 'Tracker',
  'edit-goal': { screen: 'Tracker', interactive: true },
  'goal-options': { screen: 'Tracker', interactive: true, events: ['goal-changed'] },
};

type Preview = Tour | 'loading' | 'missing' | 'incompatible' | 'error';

export default function GuideRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // A new link must never briefly expose the previous guide's launch button.
  return <Guide key={id} id={id} />;
}

function Guide({ id }: { id: string }) {
  const { play } = useDirector();
  const [preview, setPreview] = useState<Preview>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    setPreview('loading');
    getGuide(id, request.signal, attempt)
      .then((payload) => {
        if (request.signal.aborted) return;
        if (payload === null) return setPreview('missing');
        const tour = parseTours(payload, targets)?.[0];
        setPreview(tour ?? 'incompatible');
      })
      .catch(() => {
        if (!request.signal.aborted) setPreview('error');
      });
    return () => request.abort();
  }, [id, attempt]);

  return (
    <SupportPage title="Guided support">
      {preview === 'loading' ? (
        <Panel>
          <ActivityIndicator color={purple} accessibilityLabel="Loading guide" />
        </Panel>
      ) : typeof preview === 'string' ? (
        <Panel>
          <Text style={s.heading} accessibilityRole="alert">
            {preview === 'error'
              ? 'Couldn’t load this guide'
              : preview === 'missing'
                ? 'This link is unavailable'
                : 'This guide needs a newer app'}
          </Text>
          <Text style={s.copy}>
            {preview === 'error'
              ? 'Check your connection and try again.'
              : preview === 'missing'
                ? 'The link may have expired. Ask support for a new one.'
                : 'Update the app or ask support for a compatible guide.'}
          </Text>
          {preview === 'error' && (
            <Button text="Try again" onPress={() => setAttempt((n) => n + 1)} />
          )}
          <Button
            tone="quiet"
            text="Open sample guide"
            onPress={() => router.replace('/guide/8f3k29')}
          />
        </Panel>
      ) : (
        <>
          <View
            style={{
              backgroundColor: '#301e54',
              borderRadius: 24,
              overflow: 'hidden',
              padding: 24,
              gap: 12,
            }}
          >
            <View
              pointerEvents="none"
              style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '75%' }}
            >
              <Stage />
            </View>
            <View style={s.row}>
              <Feather name="life-buoy" size={17} color={gold} />
              <Text style={[s.label, { color: gold }]}>SUPPORT GUIDE</Text>
            </View>
            <Text
              accessibilityRole="header"
              style={[s.title, { color: 'white', maxWidth: '64%' }]}
            >
              {preview.title}
            </Text>
            <Text style={[s.copy, { color: '#f4eaff' }]}>{preview.steps.length} steps</Text>
          </View>
          <Panel>
            <Button
              text="Show me"
              icon="play"
              onPress={() => {
                void play(preview, {
                  onComplete: () => router.setParams({ guide: 'completed' }),
                  onSkip: () => router.setParams({ guide: 'skipped' }),
                });
              }}
            />
            <Button text="Not now" tone="quiet" onPress={() => router.replace('/')} />
          </Panel>
          <Text style={s.label}>WALKTHROUGH</Text>
          <Panel>
            {preview.steps.map((step, i) => (
              <View key={step.id} style={s.row}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: '#eee8fb',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={[s.heading, { color: purple, fontSize: 16 }]}>{i + 1}</Text>
                </View>
                <Text style={[s.heading, s.fill, { fontSize: 16 }]}>{step.title}</Text>
                <Text style={[s.copy, { fontSize: 14 }]}>{step.screen}</Text>
              </View>
            ))}
          </Panel>
          <Text style={s.copy}>
            The mock guide chooses when to wait for a tap, a goal change or Next. Your buttons
            keep their usual behavior.
          </Text>
          <Button
            text={
              id === 'flexible' ? 'Require the Tracker button' : 'Try either Tracker button'
            }
            icon="repeat"
            tone="quiet"
            onPress={() =>
              router.replace(id === 'flexible' ? '/guide/8f3k29' : '/guide/flexible')
            }
          />
          <Source>{`cue-playground://guide/${id}

// From the mock support service
{ "target": "tracker-link", "advanceOn": "${preview.steps[0].advanceOn}" }
{ "target": "goal-options",
  "advanceOn": { "event": "goal-changed" } }

// In the app
<Spotlight id="tracker-link" interactive>
  <Button onPress={openTracker} />
</Spotlight>`}</Source>
        </>
      )}
    </SupportPage>
  );
}
