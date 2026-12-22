import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { api, API_URL, ApiError, type NotifyPrefs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { LANGS, useT, type Key } from '@/lib/i18n';
import { registerPush, type PushState } from '@/lib/push';
import { c } from '@/lib/theme';
import { AvatarPicker } from '@/components/AvatarPicker';
import { B, Button, Card, Chip, Field, H1, H2, InlineError, P, Row, Screen } from '@/components/ui';

const LANG_NAME = { ru: 'Русский', kk: 'Қазақша', en: 'English' } as const;

export default function ProfileTab() {
  const { user } = useAuth();
  return user ? <Profile /> : <SignIn />;
}

function LangPicker() {
  const { t, lang, setLang } = useT();
  return (
    <View style={{ gap: 8 }}>
      <B>{t('profile.lang')}</B>
      <Row>
        {LANGS.map((l) => (
          <Chip key={l} label={LANG_NAME[l]} active={lang === l} onPress={() => setLang(l)} />
        ))}
      </Row>
    </View>
  );
}

/** Вход по паролю или по коду из SMS (в демо код приходит в ответе сервера) */
function SignIn() {
  const { t } = useT();
  const { signIn } = useAuth();
  const [mode, setMode] = useState<'password' | 'code'>('password');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<{ phone: string; demo: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail || t('common.offline') : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <H1>{t('auth.title')}</H1>
      <P muted>{t('auth.text')}</P>
      <Card style={{ gap: 12 }}>
        {mode === 'password' ? (
          <>
            <Field label={t('auth.login')} value={login} onChangeText={setLogin} autoCapitalize="none" keyboardType="email-address" autoComplete="username" placeholder="+7 7XX XXX XX XX" />
            <Field label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
            <InlineError text={err} />
            <Button title={t('auth.submit')} loading={busy} disabled={!login || !password} onPress={() => run(async () => { const r = await api.login(login.trim(), password); await signIn(r.token, r.user); })} />
          </>
        ) : !sent ? (
          <>
            <Field label={t('auth.phone')} value={login} onChangeText={setLogin} keyboardType="phone-pad" autoComplete="tel" placeholder="+7 7XX XXX XX XX" />
            <InlineError text={err} />
            <Button title={t('auth.sendCode')} loading={busy} disabled={!login} onPress={() => run(async () => { const r = await api.sendCode(login.trim()); setSent({ phone: r.phone, demo: r.demo_code }); })} />
            <P muted style={{ fontSize: 13 }}>{t('auth.registerHint')}</P>
          </>
        ) : (
          <>
            {sent.demo && <P style={{ color: c.warning }}>{t('auth.demoCode', { code: sent.demo })}</P>}
            <Field label={t('auth.code')} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} />
            <InlineError text={err} />
            <Button title={t('auth.submit')} loading={busy} disabled={code.length < 4} onPress={() => run(async () => { const r = await api.verify(sent.phone, code.trim()); await signIn(r.token, r.user); })} />
          </>
        )}
        <Button
          title={mode === 'password' ? t('auth.byCode') : t('auth.byPassword')}
          variant="secondary"
          small
          onPress={() => {
            setMode(mode === 'password' ? 'code' : 'password');
            setSent(null);
            setErr(null);
          }}
        />
      </Card>
      <Card>
        <LangPicker />
      </Card>
      <P muted style={{ fontSize: 12 }}>{t('profile.server', { url: API_URL })}</P>
    </Screen>
  );
}

function Profile() {
  const { t, lang } = useT();
  const { user, setUser, signOut } = useAuth();
  const [push, setPush] = useState<PushState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [out, setOut] = useState(false);

  // телефон регистрируется для push после входа и при смене языка (тексты push — на языке приложения)
  useEffect(() => {
    registerPush(lang).then(setPush);
  }, [lang, user?.id]);

  if (!user) return null;
  const keys: (keyof NotifyPrefs)[] = user.role === 'client' ? ['bookings', 'reminders', 'promotions', 'push'] : ['bookings', 'reminders', 'promotions', 'schedule', 'push'];

  const toggle = async (k: keyof NotifyPrefs, v: boolean) => {
    const prev = user;
    setUser({ ...user, notify: { ...user.notify, [k]: v } });
    setErr(null);
    try {
      setUser(await api.updateMe({ notify: { ...user.notify, [k]: v } }));
    } catch (e) {
      setUser(prev);
      setErr(e instanceof ApiError ? e.detail || t('common.offline') : t('common.error'));
    }
  };

  const pushText =
    !push ? '' : push.status === 'on' ? t('profile.push.on') : push.status === 'denied' ? t('profile.push.denied') : t('profile.push.unavailable', { reason: push.reason === 'noDevice' ? t('profile.push.noDevice') : push.reason === 'noProject' ? t('profile.push.noProject') : t('common.offline') });

  return (
    <Screen>
      <AvatarPicker user={user} onChange={setUser} />
      <View style={{ alignItems: 'center', gap: 2 }}>
        <H1>{user.name}</H1>
        <P muted>
          {user.phone} · {t(`profile.role.${user.role}` as Key)}
        </P>
      </View>
      <Card style={{ gap: 12 }}>
        <H2>{t('profile.notify')}</H2>
        {keys.map((k) => (
          <Row key={k} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <P style={{ flex: 1 }}>{t(`profile.notify.${k}` as Key)}</P>
            <Switch value={user.notify?.[k] ?? true} onValueChange={(v) => toggle(k, v)} trackColor={{ true: c.glowB }} />
          </Row>
        ))}
        <InlineError text={err} />
        {pushText ? <P muted style={{ fontSize: 13, color: push?.status === 'on' ? c.success : c.muted }}>{pushText}</P> : null}
      </Card>
      <Card>
        <LangPicker />
      </Card>
      <Button title={t('profile.logout')} variant="danger" loading={out} onPress={async () => { setOut(true); await signOut(); setOut(false); }} />
      <P muted style={{ fontSize: 12 }}>{t('profile.server', { url: API_URL })}</P>
    </Screen>
  );
}
