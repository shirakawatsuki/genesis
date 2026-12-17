import { Consent } from '@/components/legal/Consent';
import { useState, type FormEvent } from 'react';
import { api, toApiError, type AuthUser } from '@/api';
import { useT, type TKey } from '@/i18n';
import { Button, Chip, Icon, InlineError, Input, PhoneInput, Tabs } from '@/components/ui';
import { formatPhoneInput, validateKzPhone } from '@/lib/phone';
import { CATEGORIES } from '@/data/categories';
import { useCity } from '@/hooks/useCity';
import type { Category, City } from '@/types';
import s from './PhoneLogin.module.css';

type Mode = 'password' | 'code' | 'register' | 'reset';

interface Props {
  title: string;
  text?: string;
  /** номер по умолчанию (демо-владелец салона) */
  defaultPhone?: string;
  /** с какого режима открыть */
  defaultMode?: Mode;
  /** при регистрации сразу выбрана роль «мастер» (вход в кабинет) */
  preferMaster?: boolean;
  onDone: (user: AuthUser) => void;
}

const PW_MIN = 8;

/**
 * Вход и регистрация. Один аккаунт для сайта и приложения:
 * — по телефону или e-mail и паролю;
 * — по одноразовому коду из SMS (в демо код приходит в ответе сервера и подставляется сам);
 * — регистрация клиента или мастера (номер подтверждается кодом);
 * — восстановление пароля по коду.
 */
export function PhoneLogin({ title, text, defaultPhone, defaultMode = 'password', preferMaster, onDone }: Props) {
  const { t } = useT();
  const { city } = useCity();
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [phone, setPhone] = useState(defaultPhone ? formatPhoneInput(defaultPhone) : '');
  const [login, setLogin] = useState(defaultPhone ? formatPhoneInput(defaultPhone) : '');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'client' | 'master'>(preferMaster ? 'master' : 'client');
  const [regCity, setRegCity] = useState<City>(city);
  const [cats, setCats] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const switchMode = (m: Mode) => {
    setMode(m);
    setErr(null);
    setCode('');
    setCodeSent(false);
    setDemoCode(null);
    setPassword('');
    setPassword2('');
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };

  const pwProblem = (pw: string): string | null => {
    if (pw.length < PW_MIN) return t('auth.pwShort', { n: PW_MIN });
    if (/^\d+$/.test(pw) || /^\p{L}+$/u.test(pw)) return t('auth.pwMix');
    return null;
  };

  const sendCode = () => {
    if (validateKzPhone(phone)) return setErr(t('auth.badPhone'));
    return run(async () => {
      const r = await api.auth.requestCode(phone, mode === 'register' ? 'register' : mode === 'reset' ? 'reset' : 'login');
      setDemoCode(r.demo_code);
      if (r.demo_code) setCode(r.demo_code);
      setCodeSent(true);
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'password') {
      if (!login.trim() || !password) return setErr(t('auth.fillLogin'));
      return run(async () => onDone(await api.auth.login(login.trim(), password)));
    }
    if (!codeSent) return sendCode();
    if (mode === 'code') return run(async () => onDone(await api.auth.verify(phone, code)));
    const problem = pwProblem(password);
    if (problem) return setErr(problem);
    if (password !== password2) return setErr(t('auth.pwMismatch'));
    if (mode === 'reset') return run(async () => onDone(await api.auth.reset(phone, code, password)));
    if (name.trim().length < 2) return setErr(t('auth.nameShort'));
    if (role === 'master' && cats.length === 0) return setErr(t('auth.pickCategory'));
    return run(async () =>
      onDone(await api.auth.register({ phone, code, password, name: name.trim(), email: email.trim() || undefined, role, city: regCity, categories: role === 'master' ? cats : [] })),
    );
  };

  const submitLabel =
    mode === 'password' ? t('auth.login') : !codeSent ? t('auth.getCode') : mode === 'code' ? t('auth.login') : mode === 'reset' ? t('auth.resetSave') : t('auth.registerBtn');

  const codeField = codeSent && (
    <>
      <Input label={t('auth.code')} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="one-time-code" autoFocus />
      {demoCode && <p className={s.demo}><Icon name="info" size={16} /> {t('auth.demoCode', { code: demoCode })}</p>}
    </>
  );

  const newPasswordFields = codeSent && (
    <>
      <Input label={mode === 'reset' ? t('auth.newPassword') : t('auth.password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" hint={t('auth.pwHint', { n: PW_MIN })} />
      <Input label={t('auth.password2')} type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" />
    </>
  );

  return (
    <form className={s.card} onSubmit={submit} noValidate>
      <span className={s.icon} aria-hidden="true"><Icon name="shield" size={20} /></span>
      <h2>{mode === 'register' ? t('auth.registerTitle') : mode === 'reset' ? t('auth.resetTitle') : title}</h2>
      {text && mode !== 'register' && mode !== 'reset' && <p className={s.text}>{text}</p>}

      {(mode === 'password' || mode === 'code') && (
        <Tabs
          aria-label={t('auth.howLabel')}
          idPrefix="auth"
          variant="underline"
          value={mode}
          onChange={switchMode}
          items={[{ value: 'password', label: t('auth.byPassword') }, { value: 'code', label: t('auth.byCode') }]}
        />
      )}

      {mode === 'password' && (
        <>
          <Input label={t('auth.loginField')} value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoFocus={!defaultPhone} placeholder="+7 7XX XXX XX XX" />
          <Input label={t('auth.password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus={!!defaultPhone} />
          <Button variant="link" type="button" className={s.forgot} onClick={() => switchMode('reset')}>{t('auth.forgot')}</Button>
        </>
      )}

      {mode !== 'password' && (
        <PhoneInput label={t('auth.phone')} value={phone} onChange={(v) => { setPhone(v); if (codeSent) { setCodeSent(false); setCode(''); } }} autoFocus={!codeSent && !defaultPhone} />
      )}

      {mode === 'code' && codeField}

      {mode === 'reset' && (
        <>
          {!codeSent && <p className={s.text}>{t('auth.resetText')}</p>}
          {codeField}
          {newPasswordFields}
        </>
      )}

      {mode === 'register' && (
        <>
          {codeField}
          {codeSent && (
            <>
              <fieldset className={s.roles}>
                <legend>{t('auth.iAm')}</legend>
                <Chip selected={role === 'client'} onClick={() => setRole('client')} type="button">{t('auth.roleClient')}</Chip>
                <Chip selected={role === 'master'} onClick={() => setRole('master')} type="button">{t('auth.roleMaster')}</Chip>
              </fieldset>
              <Input label={t('auth.name')} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
              <Input label={t('auth.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" hint={t('auth.emailHint')} />
              <fieldset className={s.roles}>
                <legend>{t('auth.city')}</legend>
                {(['almaty', 'astana'] as City[]).map((c) => (
                  <Chip key={c} selected={regCity === c} onClick={() => setRegCity(c)} type="button">{t(`city.${c}` as TKey)}</Chip>
                ))}
              </fieldset>
              {role === 'master' && (
                <fieldset className={s.roles}>
                  <legend>{t('auth.categories')}</legend>
                  {CATEGORIES.map((c) => (
                    <Chip key={c.id} selected={cats.includes(c.id)} type="button" onClick={() => setCats((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id]))}>
                      {t(`cat.${c.id}` as TKey)}
                    </Chip>
                  ))}
                </fieldset>
              )}
              {newPasswordFields}
            </>
          )}
        </>
      )}

      {(mode === 'code' || mode === 'register') && !codeSent && <Consent className={s.consent} text={t('auth.consent')} />}
      {err && <InlineError>{err}</InlineError>}

      <div className={s.actions}>
        {codeSent && <Button variant="ghost" type="button" onClick={() => { setCodeSent(false); setCode(''); setErr(null); }}>{t('auth.changePhone')}</Button>}
        <Button type="submit" loading={busy} disabled={codeSent && code.length < 4}>{submitLabel}</Button>
      </div>

      <p className={s.switch}>
        {mode === 'register' || mode === 'reset' ? (
          <>{t('auth.haveAccount')} <Button variant="link" type="button" onClick={() => switchMode('password')}>{t('auth.login')}</Button></>
        ) : (
          <>{t('auth.noAccount')} <Button variant="link" type="button" onClick={() => switchMode('register')}>{t('auth.register')}</Button></>
        )}
      </p>
    </form>
  );
}
