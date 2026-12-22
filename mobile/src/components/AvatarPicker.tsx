import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { api, ApiError, type User } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { c, f } from '@/lib/theme';

const SIZE = 84;

function initials(u: User) {
  const parts = u.name.trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') : u.phone.slice(-2);
}

/** Фото профиля: выбор из галереи, обрезка до квадрата 320 px, загрузка; удаление */
export function AvatarPicker({ user, onChange }: { user: User; onChange: (u: User) => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<User>) => {
    setBusy(true);
    setErr(null);
    try {
      onChange(await fn());
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail || t('common.offline') : t('profile.photo.error'));
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErr(t('profile.photo.denied'));
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    const a = res.canceled ? null : res.assets[0];
    if (!a) return;
    await run(async () => {
      const side = Math.min(a.width, a.height);
      const out = await manipulateAsync(
        a.uri,
        [{ crop: { originX: (a.width - side) / 2, originY: (a.height - side) / 2, width: side, height: side } }, { resize: { width: Math.min(320, side) } }],
        { compress: 0.8, format: SaveFormat.JPEG, base64: true },
      );
      if (!out.base64) throw new Error('encode');
      return api.setAvatar(`data:image/jpeg;base64,${out.base64}`);
    });
  };

  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Pressable onPress={pick} disabled={busy} accessibilityRole="button" accessibilityLabel={t(user.avatar ? 'profile.photo.change' : 'profile.photo.add')}>
        <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, overflow: 'hidden', borderWidth: 1, borderColor: c.border }}>
          {user.avatar ? (
            <Image source={{ uri: user.avatar }} style={{ width: SIZE, height: SIZE }} />
          ) : (
            <LinearGradient colors={[c.glowA, c.glowB]} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontFamily: f.sansBold, fontSize: 28 }}>{initials(user)}</Text>
            </LinearGradient>
          )}
          {busy && (
            <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(7,11,22,0.55)' }}>
              <ActivityIndicator color={c.ink} />
            </View>
          )}
        </View>
        <View style={{ position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: c.navy, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: c.ink, fontSize: 14, lineHeight: 16 }}>＋</Text>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Pressable onPress={pick} disabled={busy} hitSlop={8}>
          <Text style={{ color: c.accent, fontFamily: f.sansBold, fontSize: 14 }}>{t(user.avatar ? 'profile.photo.change' : 'profile.photo.add')}</Text>
        </Pressable>
        {user.avatar ? (
          <Pressable onPress={() => run(() => api.setAvatar(null))} disabled={busy} hitSlop={8}>
            <Text style={{ color: c.danger, fontFamily: f.sansBold, fontSize: 14 }}>{t('profile.photo.remove')}</Text>
          </Pressable>
        ) : null}
      </View>
      {err ? <Text style={{ color: c.danger, fontFamily: f.sans, fontSize: 13, textAlign: 'center' }}>{err}</Text> : null}
    </View>
  );
}
