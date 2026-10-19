import { useState, type ReactNode } from 'react';
import type { PaymentMethod } from '@/types';
import { useT } from '@/i18n';
import { Badge, Button, Icon } from '@/components/ui';
import { formatPrice } from '@/lib/format';
import { DemoQr } from './DemoQr';
import s from './booking.module.css';

interface Props {
  amount: number;
  /** для узора демо-QR */
  seed: string;
  /** вызывается после «Я оплатил(а)»; оплата в демо имитируется */
  onPaid: (method: PaymentMethod) => Promise<void> | void;
  /** проверка перед переходом к оплате (напр. подтверждение возраста); false — остаться */
  canProceed?: () => boolean;
  /** под основной кнопкой на шаге выбора способа (напр. «Оплачу позже») */
  secondary?: ReactNode;
  busy?: boolean;
}

const METHODS: PaymentMethod[] = ['kaspi_qr', 'card'];

/** Предоплата: выбор способа (Kaspi QR — основной, карта) → демо-экран оплаты → «Я оплатил(а)» */
export function PrepayPayment({ amount, seed, onPaid, canProceed, secondary, busy }: Props) {
  const { t } = useT();
  const [method, setMethod] = useState<PaymentMethod>('kaspi_qr');
  const [phase, setPhase] = useState<'choose' | 'pay'>('choose');
  const [checking, setChecking] = useState(false);

  const paid = async () => {
    setChecking(true);
    try {
      await new Promise((r) => setTimeout(r, 1200)); // демо: «проверяем оплату»
      await onPaid(method);
    } finally {
      setChecking(false);
    }
  };

  if (phase === 'choose') {
    return (
      <div className={s.payBox}>
        <p className={s.payLabel} id="pay-method">{t('booking.method.title')}</p>
        <div className={s.methods} role="radiogroup" aria-labelledby="pay-method">
          {METHODS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={method === m} className={s.method} onClick={() => setMethod(m)}>
              <span className={s.methodIcon} aria-hidden="true"><Icon name={m === 'kaspi_qr' ? 'grid' : 'wallet'} size={20} /></span>
              <span className={s.methodText}>
                <b>{t(`booking.method.${m}`)}{m === 'kaspi_qr' && <Badge tone="accent">{t('booking.method.main')}</Badge>}</b>
                <span>{t(`booking.method.${m}Text`)}</span>
              </span>
              <span className={s.methodRadio} aria-hidden="true" />
            </button>
          ))}
        </div>
        <Button block size="lg" onClick={() => { if (!canProceed || canProceed()) setPhase('pay'); }} disabled={busy}>
          {t('booking.toPay', { amount: formatPrice(amount) })}
        </Button>
        {secondary}
      </div>
    );
  }

  return (
    <div className={s.payBox}>
      <div className={s.payScreen}>
        <Badge tone="warning">{t('booking.demoNoCharge')}</Badge>
        <div className={s.payAmount}>{formatPrice(amount)}</div>
        {method === 'kaspi_qr' ? (
          <>
            <DemoQr seed={seed} label={t('booking.qrAlt', { amount: formatPrice(amount) })} />
            <p className={s.qrCaption}>{t('booking.method.kaspi_qr')}</p>
            <p className={s.payHint}>{t('booking.qrScan')}</p>
          </>
        ) : (
          <>
            <div className={s.cardMock} aria-hidden="true"><Icon name="wallet" size={28} /><span>•••• •••• •••• ••••</span></div>
            <p className={s.qrCaption}>{t('booking.cardDemoTitle')}</p>
            <p className={s.payHint}>{t('booking.cardDemoText')}</p>
          </>
        )}
        {checking || busy ? (
          <p className={s.checking} role="status">{t('booking.checkingPay')}</p>
        ) : (
          <>
            <Button block size="lg" onClick={paid} leading={<Icon name="check" size={18} />}>{t('booking.iPaid')}</Button>
            <Button variant="ghost" size="sm" onClick={() => setPhase('choose')}>{t('booking.changeMethod')}</Button>
          </>
        )}
      </div>
    </div>
  );
}
