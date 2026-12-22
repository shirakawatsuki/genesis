import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, toApiError, type AuthUser, type NotifyPrefs } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Button, Chip, EmptyState, ErrorState, Icon, InlineError, Input, Skeleton, Switch, useToast } from '@/components/ui';
import { displayPhone } from '@/lib/phone';
import { browserNotifyState, setBrowserNotify } from '@/components/notifications/NotificationBell';
import { formatSlot } from '@/lib/format';
import { toIsoLocal } from '@/lib/dates';
import { squareJpeg } from '@/lib/image';
import { UserAvatar } from '@/components/layout/AccountMenu';
import type { City } from '@/types';
import s from './ProfilePanel.module.css';

const NOTIFY_KEYS: Array<keyof NotifyPrefs> = ['bookings', 'reminders', 'promotions', 'schedule', 'push'];
const KNOWN_ACTIONS = new Set([
  'register', 'login_password', 'login_code', 'logout', 'login_locked', 'password_reset', 'password_change', 'profile_update', 'master_phone',
  'booking_create', 'booking_cancel', 'booking_move', 'booking_pay', 'booking_confirm', 'booking_status', 'time_off_add', 'time_off_remove',
  'schedule_update', 'promotion_create', 'promotion_update', 'avatar_update', 'avatar_remove',
]);

/** Фото профиля: выбор файла, сжатие на устройстве, загрузка и удаление */
function AvatarEdit({ user }: { user: AuthUser }) {
  const { t } = useT();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: TKey) => {
    setBusy(true);
    try {
      await fn();
      toast.show(t(ok), 'success');
    } catch (e) {
      toast.show(e instanceof Error && ['not-image', 'decode', 'canvas', 'no-canvas'].includes(e.message) ? t('profile.photo.bad') : toApiError(e).detail, 'error');
    } finally {
      setBusy(false);
    }
  };
  const pick = (file?: File) => file && run(async () => api.auth.setAvatar(await squareJpeg(file)), 'profile.photo.saved');
  return (
    <div className={s.photo}>
      <button type="button" className={s.photoBtn} onClick={() => input.current?.click()} disabled={busy} aria-label={t(user.avatar ? 'profile.photo.change' : 'profile.photo.add')}>
        <UserAvatar user={user} size={76} />
        <span className={s.photoCam} aria-hidden="true"><Icon name="camera" size={15} /></span>
      </button>
      <div className={s.photoText}>
        <b>{t('profile.photo')}</b>
        <span className={s.muted}>{t('profile.photo.hint')}</span>
        <div className={s.photoActions}>
          <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>{t(user.avatar ? 'profile.photo.change' : 'profile.photo.add')}</Button>
          {user.avatar && <Button size="sm" variant="link" disabled={busy} onClick={() => run(() => api.auth.setAvatar(null), 'profile.photo.removed')}>{t('profile.photo.remove')}</Button>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

/** Системные уведомления браузера на этом устройстве: запрос разрешения и выключатель */
function BrowserNotify() {
  const { t } = useT();
  const [state, setState] = useState(browserNotifyState);
  if (state === 'unsupported') return null;
  const ask = async () => {
    await Notification.requestPermission().catch(() => undefined);
    if (Notification.permission === 'granted') setBrowserNotify(true);
    setState(browserNotifyState());
  };
  return (
    <div className={s.browser}>
      {state === 'on' || state === 'off' ? (
        <Switch
          checked={state === 'on'}
          onChange={(v) => { setBrowserNotify(v); setState(browserNotifyState()); }}
          label={<span>{t('profile.browser.on')}</span>}
        />
      ) : (
        <>
          <span className={s.muted}>{t(state === 'denied' ? 'profile.browser.denied' : 'profile.browser.text')}</span>
          {state === 'default' && <Button size="sm" variant="secondary" onClick={ask}>{t('profile.browser.ask')}</Button>}
        </>
      )}
    </div>
  );
}

/** Профиль: личные данные, уведомления, пароль и журнал действий (только с сервером) */
export function ProfilePanel({ user }: { user: AuthUser }) {
  const { t } = useT();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? '');
  const [city, setCity] = useState<City | null>(user.city ?? null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const log = useAsync(() => api.auth.activity(0, 30), [user.id, user.has_password, user.name, user.email]);

  // данные с сервера: аккаунт мог измениться на другом устройстве
  useEffect(() => {
    api.auth.refresh().catch(() => undefined);
  }, []);
  useEffect(() => {
    setName(user.name);
    setEmail(user.email ?? '');
    setCity(user.city ?? null);
  }, [user.name, user.email, user.city]);

  const dirty = name.trim() !== user.name || email.trim() !== (user.email ?? '') || city !== (user.city ?? null);

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      await api.auth.update({ name: name.trim(), email: email.trim(), ...(city ? { city } : {}) });
      toast.show(t('profile.saved'), 'success');
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (k: keyof NotifyPrefs, v: boolean) => {
    try {
      await api.auth.update({ notify: { ...user.notify!, [k]: v } });
    } catch (e) {
      toast.show(toApiError(e).detail, 'error');
    }
  };

  const changePw = async () => {
    setPwBusy(true);
    setPwErr(null);
    try {
      await api.auth.changePassword(user.has_password ? cur : null, pw);
      setCur('');
      setPw('');
      toast.show(t('profile.pwSaved'), 'success');
    } catch (e) {
      setPwErr(toApiError(e).detail);
    } finally {
      setPwBusy(false);
    }
  };

  const navigate = useNavigate();
  const roleLabel = user.is_admin ? t('profile.role.admin') : user.role === 'owner' ? t('profile.role.owner') : user.role === 'master' ? (user.salon_id ? t('profile.role.staff') : t('profile.role.master')) : t('profile.role.client');

  return (
    <div className={s.grid}>
      <section className={s.card} aria-labelledby="pf-data">
        <h2 id="pf-data">{t('profile.data')}</h2>
        <AvatarEdit user={user} />
        <dl className={s.facts}>
          <div><dt>{t('auth.phone')}</dt><dd>{displayPhone(user.phone)}</dd></div>
          <div><dt>{t('profile.role')}</dt><dd>{roleLabel}{user.is_admin && <> · <Button variant="link" onClick={() => navigate('/admin')}>{t('admin.open')}</Button></>}</dd></div>
          {user.created_at && <div><dt>{t('profile.since')}</dt><dd>{formatSlot(toIsoLocal(user.created_at), t)}</dd></div>}
        </dl>
        <Input label={t('auth.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
        <Input label={t('auth.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" hint={t('profile.emailHint')} />
        <div className={s.chips} role="group" aria-label={t('auth.city')}>
          <span className={s.label}>{t('auth.city')}</span>
          {(['almaty', 'astana'] as City[]).map((c) => (
            <Chip key={c} type="button" selected={city === c} onClick={() => setCity(c)}>{t(`city.${c}` as TKey)}</Chip>
          ))}
        </div>
        {err && <InlineError>{err}</InlineError>}
        <div className={s.actions}>
          <Button onClick={save} loading={saving} disabled={!dirty || name.trim().length < 2}>{t('common.save')}</Button>
        </div>
      </section>

      <section className={s.card} aria-labelledby="pf-notify">
        <h2 id="pf-notify">{t('profile.notify')}</h2>
        <p className={s.muted}>{t('profile.notifyText')}</p>
        <ul className={s.switches}>
          {NOTIFY_KEYS.filter((k) => k !== 'schedule' || user.role !== 'client').map((k) => (
            <li key={k}>
              <Switch checked={user.notify?.[k] ?? true} onChange={(v) => toggle(k, v)} label={<span>{t(`profile.notify.${k}` as TKey)}</span>} />
            </li>
          ))}
        </ul>
        <BrowserNotify />
      </section>

      <section className={s.card} aria-labelledby="pf-pw">
        <h2 id="pf-pw">{user.has_password ? t('profile.pwChange') : t('profile.pwSet')}</h2>
        {!user.has_password && <p className={s.muted}>{t('profile.pwSetText')}</p>}
        <form className={s.form} onSubmit={(e) => { e.preventDefault(); changePw(); }}>
          <input type="text" name="username" autoComplete="username" value={user.phone} readOnly hidden />
          {user.has_password && <Input label={t('profile.pwCurrent')} type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" />}
          <Input label={t('auth.newPassword')} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" hint={t('auth.pwHint', { n: 8 })} />
          {pwErr && <InlineError>{pwErr}</InlineError>}
          <div className={s.actions}>
            <Button type="submit" variant="dark" loading={pwBusy} disabled={pw.length < 8 || (user.has_password && !cur)}>{t('common.save')}</Button>
          </div>
          {user.has_password && <p className={s.muted}><Icon name="shield" size={14} /> {t('profile.pwOthers')}</p>}
        </form>
      </section>

      <section className={s.card} aria-labelledby="pf-log">
        <h2 id="pf-log">{t('profile.activity')}</h2>
        {log.error ? (
          <ErrorState message={log.error.detail} onRetry={log.reload} />
        ) : !log.data ? (
          <div className={s.form}>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={36} r={10} />)}</div>
        ) : log.data.length === 0 ? (
          <EmptyState icon="clock" title={t('profile.activityEmpty')} />
        ) : (
          <ol className={s.log}>
            {log.data.map((a) => (
              <li key={a.id}>
                <span>{KNOWN_ACTIONS.has(a.action) ? t(`activity.${a.action}` as TKey) : a.action}</span>
                {typeof a.meta.client === 'string' && <small className={s.device}>{t(`profile.client.${a.meta.client}` as TKey)}</small>}
                <time dateTime={a.created_at}>{formatSlot(toIsoLocal(a.created_at), t)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
