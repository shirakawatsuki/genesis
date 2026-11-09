import { Consent } from '@/components/legal/Consent';
import { useState } from 'react';
import { api, toApiError, type AuthUser } from '@/api';
import { useT } from '@/i18n';
import { Button, Icon, InlineError, Input, PhoneInput } from '@/components/ui';
import { formatPhoneInput, validateKzPhone } from '@/lib/phone';
import s from './PhoneLogin.module.css';

interface Props {
  title: string;
  text?: string;
  /** номер по умолчанию (демо-владелец салона) */
  defaultPhone?: string;
  onDone: (user: AuthUser) => void;
}

/** Вход по номеру: телефон → код (в демо код приходит в ответе сервера и подставляется сам) */
export function PhoneLogin({ title, text, defaultPhone, onDone }: Props) {
  const { t } = useT();
  const [phone, setPhone] = useState(defaultPhone ? formatPhoneInput(defaultPhone) : '');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const send = async () => {
    if (validateKzPhone(phone)) return setErr(t('auth.badPhone'));
    setBusy(true);
    setErr(null);
    try {
      const r = await api.auth.requestCode(phone);
      setDemoCode(r.demo_code);
      if (r.demo_code) setCode(r.demo_code);
      setStep('code');
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setErr(null);
    try {
      onDone(await api.auth.verify(phone, code));
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={s.card} onSubmit={(e) => { e.preventDefault(); if (step === 'phone') send(); else verify(); }}>
      <span className={s.icon} aria-hidden="true"><Icon name="shield" size={20} /></span>
      <h2>{title}</h2>
      {text && <p className={s.text}>{text}</p>}
      {step === 'phone' ? (
        <PhoneInput label={t('auth.phone')} value={phone} onChange={setPhone} autoFocus={!defaultPhone} />
      ) : (
        <>
          <Input label={t('auth.code')} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="one-time-code" autoFocus />
          {demoCode && <p className={s.demo}><Icon name="info" size={16} /> {t('auth.demoCode', { code: demoCode })}</p>}
        </>
      )}
      {step === 'phone' && <Consent className={s.consent} text={t('auth.consent')} />}
      {err && <InlineError>{err}</InlineError>}
      <div className={s.actions}>
        {step === 'code' && <Button variant="ghost" type="button" onClick={() => { setStep('phone'); setCode(''); setErr(null); }}>{t('auth.changePhone')}</Button>}
        <Button type="submit" loading={busy} disabled={step === 'code' && code.length < 4}>{step === 'phone' ? t('auth.getCode') : t('auth.login')}</Button>
      </div>
    </form>
  );
}
