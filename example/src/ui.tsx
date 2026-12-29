import { type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

export const ink = '#271e3a',
  purple = '#6537ba',
  cream = '#f8f6f1',
  gold = '#ffda74';
export const mono = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});
export type Icon = React.ComponentProps<typeof Feather>['name'];

export function Button({
  ref,
  text,
  onPress,
  icon,
  tone = 'primary',
}: {
  ref?: React.Ref<React.ComponentRef<typeof Pressable>>;
  text: string;
  onPress: () => void;
  icon?: Icon;
  tone?: 'primary' | 'gold' | 'quiet';
}) {
  const color = tone === 'primary' ? 'white' : ink;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={text}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: tone === 'primary' ? purple : tone === 'gold' ? gold : '#eae5f4' },
        pressed && s.pressed,
      ]}
    >
      {icon && <Feather color={color} name={icon} size={17} />}
      <Text style={{ fontSize: 16, fontWeight: '700', color, flexShrink: 1 }}>{text}</Text>
    </Pressable>
  );
}

export function Options<T extends string>({
  items,
  value,
  onChange,
}: {
  items: readonly T[];
  value: T;
  onChange: (item: T) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        borderRadius: 16,
        backgroundColor: '#eae5ef',
        padding: 4,
      }}
    >
      {items.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityState={{ selected: value === item }}
          onPress={() => onChange(item)}
          style={[
            s.button,
            { flex: 1, paddingHorizontal: 4, borderRadius: 13 },
            value === item && { backgroundColor: 'white' },
          ]}
        >
          <Text
            style={{
              textAlign: 'center',
              fontSize: 15,
              color: value === item ? purple : ink,
              fontWeight: '600',
            }}
          >
            {item}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Panel({ children }: { children: ReactNode }) {
  return <View style={s.panel}>{children}</View>;
}

export function Source({ children }: { children: string }) {
  return (
    <View style={{ backgroundColor: ink, borderRadius: 18, padding: 20, gap: 12 }}>
      <View style={s.row}>
        <Feather name="code" size={18} color={gold} />
        <Text style={[s.label, { color: gold }]}>API EXAMPLE</Text>
      </View>
      <Text
        selectable
        style={{ fontFamily: mono, fontSize: 13, lineHeight: 21, color: '#f6ecff' }}
      >
        {children}
      </Text>
    </View>
  );
}

export const s = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, backgroundColor: cream },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  panel: {
    padding: 20,
    gap: 16,
    borderRadius: 22,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#eae6de',
  },
  button: {
    minHeight: 48,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  pressed: { opacity: 0.68 },
  title: { color: ink, fontWeight: '800', fontSize: 30, letterSpacing: -1 },
  heading: { color: ink, fontWeight: '700', fontSize: 19, letterSpacing: -0.4 },
  copy: { color: '#665e73', fontSize: 16, lineHeight: 23 },
  label: { fontSize: 12, letterSpacing: 1.6, fontWeight: '800', color: purple },
  container: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
    gap: 18,
    paddingHorizontal: 20,
    paddingBottom: 42,
  },
});
