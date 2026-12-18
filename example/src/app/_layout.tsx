import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { Slot, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

export default function RootLayout() {
  const path = usePathname();
  const initial = useRef(true);
  useEffect(() => {
    // On iOS, Expo Go may give Router an empty synchronous launch URL.
    // Recover only a missed guide link, once, before the first navigation.
    if (!initial.current) return;
    if (path !== '/' || Platform.OS !== 'ios' || !Constants.expoGoConfig) {
      initial.current = false;
      return;
    }
    let cancelled = false;
    void Linking.getInitialURL()
      .then((url) => {
        if (cancelled) return;
        initial.current = false;
        const guide = url?.match(/\/--\/guide\/([a-zA-Z0-9._-]+)\/?(?:[?#]|$)/);
        if (guide) router.replace('/guide/' + guide[1]);
      })
      .catch(() => {
        initial.current = false;
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  return (
    <>
      <StatusBar style="dark" />
      <Slot />
    </>
  );
}
