import { router } from 'expo-router';
import { View } from 'react-native';
import { CueRegion, Spotlight } from 'react-native-cue';
import { Stat } from '../../demos';
import { GuideFooter, SupportPage } from '../../support-ui';
import { Button, purple, s } from '../../ui';

export default function Today() {
  return (
    <SupportPage title="Today">
      <CueRegion style={s.panel}>
        <Stat icon="sun" title="Today’s steps" value="7,250 of 8,000" />
        <View style={{ height: 12, borderRadius: 12, backgroundColor: '#eee8fb' }}>
          <View
            style={{ height: 12, width: '90.625%', borderRadius: 12, backgroundColor: purple }}
          />
        </View>
      </CueRegion>
      <Spotlight id="tracker-link" interactive>
        <Button
          text="View Tracker"
          icon="bar-chart-2"
          onPress={() => router.replace('/tracker')}
        />
      </Spotlight>
      <GuideFooter />
    </SupportPage>
  );
}
