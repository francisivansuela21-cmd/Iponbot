import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';

export const C = {
  bg: '#0B1220',
  card: '#131C2E',
  cardAlt: '#1A2540',
  border: '#24324F',
  text: '#E8EEF9',
  sub: '#8C9AB8',
  green: '#22C55E',
  red: '#EF4444',
  blue: '#3B82F6',
  gold: '#F5B941',
};

export const plColor = (v: number) => (v > 0.004 ? C.green : v < -0.004 ? C.red : C.text);

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Title({ children }: { children: React.ReactNode }) {
  return <Text style={s.title}>{children}</Text>;
}

export function Label({ children }: { children: React.ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

export function Sub({ children, style }: { children: React.ReactNode; style?: any }) {
  return <Text style={[s.sub, style]}>{children}</Text>;
}

export function Button({ title, onPress, color = C.blue, outline, loading, disabled, style }: { title: string; onPress: () => void; color?: string; outline?: boolean; loading?: boolean; disabled?: boolean; style?: ViewStyle }) {
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        s.btn,
        outline ? { borderColor: color, borderWidth: 1.5, backgroundColor: 'transparent' } : { backgroundColor: color },
        (pressed || off) && { opacity: 0.6 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={outline ? color : '#fff'} /> : <Text style={[s.btnText, outline && { color }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Label>{label}</Label>
      <TextInput placeholderTextColor="#55627F" style={s.input} autoCapitalize="none" autoCorrect={false} {...props} />
      {hint ? <Sub style={{ marginTop: 4 }}>{hint}</Sub> : null}
    </View>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={s.error}>
      <Text style={{ color: '#FECACA' }}>{message}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: C.border },
  title: { color: C.text, fontSize: 17, fontWeight: '700', marginBottom: 10 },
  label: { color: C.sub, fontSize: 13, marginBottom: 6, fontWeight: '600' },
  sub: { color: C.sub, fontSize: 12.5, lineHeight: 18 },
  btn: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  input: { backgroundColor: C.cardAlt, color: C.text, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, borderWidth: 1, borderColor: C.border },
  error: { backgroundColor: '#3B1219', borderColor: '#7F1D1D', borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
});
