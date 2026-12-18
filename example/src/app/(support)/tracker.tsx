import { useState } from 'react';
import { Spotlight } from 'react-native-cue';
import { Stat, Week } from '../../demos';
import { GuideFooter, SupportPage } from '../../support-ui';
import { Button, Options, Panel } from '../../ui';

export default function Tracker() {
  const [goal, setGoal] = useState('8,000');
  const [editing, setEditing] = useState(false);
  return (
    <SupportPage title="Tracker">
      <Week />
      <Panel>
        <Spotlight id="daily-goal">
          <Stat icon="target" title="Daily step goal" value={goal + ' steps'} />
        </Spotlight>
        {editing && (
          <Options items={['6,000', '8,000', '10,000']} value={goal} onChange={setGoal} />
        )}
        <Spotlight id="edit-goal">
          <Button
            text={editing ? 'Finish editing' : 'Edit goal'}
            icon={editing ? 'check' : 'edit-2'}
            onPress={() => setEditing(!editing)}
          />
        </Spotlight>
      </Panel>
      <GuideFooter />
    </SupportPage>
  );
}
