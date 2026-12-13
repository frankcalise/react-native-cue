import type { CueStorage } from './types';

/** Use any MMKV instance without importing native code into Cue. */
export function mmkvStorage(instance: {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
}): CueStorage {
  return {
    getItem: (key) => instance.getString(key) ?? null,
    setItem: (key, value) => {
      instance.set(key, value);
    },
  };
}

/** Share across provider remounts for the lifetime of the JS process. */
export function memoryStorage(): CueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}
