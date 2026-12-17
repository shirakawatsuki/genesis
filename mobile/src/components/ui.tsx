import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { c, f, r } from '@/lib/theme';
import { useT } from '@/lib/i18n';
import { ApiError } from '@/lib/api';

/** Фон всех экранов: тёмно-синий с фиолетовым свечением, как на сайте */
export function Screen({ children, scroll = true, refresh }: { children: ReactNode; scroll?: boolean; refresh?: ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <LinearGradient colors={['rgba(62,123,250,0.22)', 'rgba(124,92,255,0.10)', 'rgba(7,11,22,0)']} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.7 }} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {scroll ? (
          <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={refresh as never}>
            {children}
          </ScrollView>
        ) : (
          <View style={[s.content, { flex: 1 }]}>{children}</View>
        )}
      </SafeAreaView>
    </View>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={s.h1}>{children}</Text>;
}

export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.h2, style]}>{children}</Text>;
}

export function P({ children, muted, style, numberOfLines }: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return (
    <Text style={[s.p, muted && { color: c.muted }, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

export function B({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.p, { fontFamily: f.sansBold }, style]}>{children}</Text>;
}

/** Стеклянная карточка */
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [s.card, pressed && { backgroundColor: c.glassStrong }, style]}>
        {children}
      </Pressable>
    );
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const off = disabled || loading;
  const inner = loading ? <ActivityIndicator color={c.ink} /> : <Text style={[s.btnText, small && { fontSize: 14 }]}>{title}</Text>;
  const pad = small ? { paddingVertical: 8, paddingHorizontal: 14 } : { paddingVertical: 14, paddingHorizontal: 18 };
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: !!off }} style={({ pressed }) => [{ opacity: off ? 0.5 : pressed ? 0.85 : 1 }, small && { alignSelf: 'flex-start' }]}>
      {variant === 'primary' ? (
        <LinearGradient colors={[c.glowA, c.glowB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.btn, pad]}>
          {inner}
        </LinearGradient>
      ) : (
        <View style={[s.btn, pad, { backgroundColor: c.glassStrong, borderWidth: 1, borderColor: variant === 'danger' ? 'rgba(255,138,128,0.5)' : c.border }]}>{inner}</View>
      )}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, sub }: { label: string; active?: boolean; onPress?: () => void; sub?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipText, active && { color: '#fff' }]}>{label}</Text>
      {sub ? <Text style={[s.chipSub, active && { color: '#E6ECFF' }]}>{sub}</Text> : null}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#6F7A99" style={s.input} {...props} />
    </View>
  );
}

export function Badge({ text, tone = 'info' }: { text: string; tone?: 'info' | 'success' | 'warning' | 'danger' | 'muted' }) {
  const color = { info: c.accent, success: c.success, warning: c.warning, danger: c.danger, muted: c.muted }[tone];
  return (
    <View style={[s.badge, { borderColor: color }]}>
      <Text style={{ color, fontFamily: f.sansBold, fontSize: 12 }}>{text}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ paddingVertical: 40 }}>
      <ActivityIndicator color={c.accent} size="large" />
    </View>
  );
}

export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }}>
      <P muted style={{ textAlign: 'center' }}>{text}</P>
      {action}
    </Card>
  );
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useT();
  const offline = error instanceof ApiError && error.status === 0;
  const detail = error instanceof ApiError && error.detail ? error.detail : '';
  return (
    <Card style={{ gap: 10, alignItems: 'center' }}>
      <B>{offline ? t('common.offline') : t('common.error')}</B>
      {detail && !offline ? <P muted>{detail}</P> : null}
      <Button title={t('common.retry')} onPress={onRetry} variant="secondary" small />
    </Card>
  );
}

export function InlineError({ text }: { text: string | null }) {
  if (!text) return null;
  return <Text style={{ color: c.danger, fontFamily: f.sans, fontSize: 14 }}>{text}</Text>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, style]}>{children}</View>;
}

export const s = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  h1: { fontFamily: f.serif, fontSize: 30, color: c.ink, letterSpacing: -0.5 },
  h2: { fontFamily: f.serif, fontSize: 20, color: c.ink },
  p: { fontFamily: f.sans, fontSize: 15, lineHeight: 21, color: c.ink },
  card: { backgroundColor: c.glass, borderColor: c.border, borderWidth: 1, borderRadius: r.lg, padding: 16, gap: 6 },
  btn: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontFamily: f.sansBold, fontSize: 16 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.glass, paddingVertical: 8, paddingHorizontal: 14, alignItems: 'center' },
  chipActive: { backgroundColor: c.glowB, borderColor: c.glowB },
  chipText: { color: c.ink, fontFamily: f.sansBold, fontSize: 14 },
  chipSub: { color: c.muted, fontFamily: f.sans, fontSize: 12 },
  label: { color: c.muted, fontFamily: f.sansBold, fontSize: 13 },
  input: { borderRadius: r.md, borderWidth: 1, borderColor: c.border, backgroundColor: 'rgba(255,255,255,0.06)', color: c.ink, fontFamily: f.sans, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
});
