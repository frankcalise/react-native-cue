import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Playground } from './src/playground';
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Playground />
    </SafeAreaProvider>
  );
}
