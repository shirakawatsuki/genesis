import { useEffect, useState } from 'react';
import { api, toApiError } from '@/api';
import { useT } from '@/i18n';
import { Button, Chip, InlineError, Input, Skeleton, Switch, useToast } from '@/components/ui';
import { formatPrice } from '@/lib/format';
import { prepayAmount } from '@/lib/prepay';
import type { PrepayPolicy } from '@/types';
import s from './dash.module.css';

const PERCENTS = [20, 25, 30];
const EXAMPLE_PRICE = 10000;

/** Кабинет → Услуги: правило предоплаты салона (вкл/выкл, фиксированная сумма или процент) */
export function PrepayPolicyCard({ onSaved }: { onSaved: () => void }) {
  const { t } = useT();
  const toast = useToast();
  const [p, setP] = useState<PrepayPolicy | null>(null);
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.business.prepayPolicy().then((x) => {
      setP(x);
      setAmount(String(x.amount));
    });
  }, []);

  if (!p) return <Skeleton h={180} r={18} style={{ marginBottom: 16 }} />;

  const draft: PrepayPolicy = { ...p, amount: Number(amount || 0) };
  const example = prepayAmount(draft, EXAMPLE_PRICE);

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      const saved = await api.business.updatePrepayPolicy(draft);
      setP(saved);
      toast.show(t('dash.prepay.saved'), 'success');
      onSaved();
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={s.prepayCard} aria-labelledby="prepay-h">
      <div className={s.prepayHead}>
        <div>
          <h2 id="prepay-h">{t('dash.prepay.title')}</h2>
          <p>{t('dash.prepay.text')}</p>
        </div>
        <Switch checked={p.enabled} onChange={(v) => setP({ ...p, enabled: v })} label={t('dash.prepay.enabled')} />
      </div>
      {p.enabled ? (
        <div className={s.prepayBody}>
          <div role="group" aria-label={t('dash.prepay.mode')} className={s.chips}>
            {(['fixed', 'percent'] as const).map((m) => (
              <Chip key={m} selected={p.mode === m} onClick={() => setP({ ...p, mode: m })}>
                {t(`dash.prepay.${m}`)}
              </Chip>
            ))}
          </div>
          {p.mode === 'fixed' ? (
            <Input label={t('dash.prepay.amount')} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 6))} style={{ maxWidth: 220 }} />
          ) : (
            <div role="group" aria-label={t('dash.prepay.percent')} className={s.chips}>
              {PERCENTS.map((x) => (
                <Chip key={x} selected={p.percent === x} onClick={() => setP({ ...p, percent: x })}>
                  {x}%
                </Chip>
              ))}
            </div>
          )}
          <p className={s.prepayExample}>{t('dash.prepay.example', { price: formatPrice(EXAMPLE_PRICE), amount: formatPrice(example), rest: formatPrice(EXAMPLE_PRICE - example) })}</p>
        </div>
      ) : (
        <p className={s.prepayExample}>{t('dash.prepay.off')}</p>
      )}
      {err && <InlineError>{err}</InlineError>}
      <div>
        <Button variant="dark" size="sm" onClick={save} loading={saving}>{t('dash.prepay.save')}</Button>
      </div>
    </section>
  );
}
