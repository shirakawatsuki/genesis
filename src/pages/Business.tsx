import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, toApiError } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useViewMode } from '@/hooks/useViewMode';
import { useCity } from '@/hooks/useCity';
import { Section, SectionHead } from '@/components/layout/Page';
import { Accordion, Button, Card, Chip, Icon, InlineError, Input, PhoneInput, Select, type IconName } from '@/components/ui';
import { formatPrice } from '@/lib/format';
import { validateKzPhone } from '@/lib/phone';
import s from './Business.module.css';

const TARIFFS = [
  { id: 'free', monthly: 0, featured: false },
  { id: 'master', monthly: 4900, featured: true },
  { id: 'salon', monthly: 14900, featured: false },
] as const;
const YEARLY_DISCOUNT = 0.2;

export default function Business() {
  const { t } = useT();
  const { setMode } = useViewMode();
  const navigate = useNavigate();
  const [yearly, setYearly] = useState(false);

  const openDemo = () => {
    setMode('master');
    navigate('/dashboard');
  };

  const features: Array<[IconName, string]> = [['calendar', 'f1'], ['shield', 'f2'], ['users', 'f3'], ['message', 'f4'], ['map', 'f5'], ['home', 'f6']];
  const compare: Array<[string, 'yes' | 'no' | 'partial' | 'soon', 'yes' | 'no' | 'partial']> = [
    ['r1', 'yes', 'no'], ['r2', 'yes', 'partial'], ['r3', 'yes', 'no'], ['r4', 'yes', 'partial'], ['r5', 'yes', 'no'], ['r6', 'yes', 'partial'], ['r7', 'soon', 'no'],
  ];

  return (
    <>
      <div className={`${s.dark} on-dark`}>
        <div className={s.orb} aria-hidden="true" />
        <div className={`wrap ${s.heroGrid}`}>
          <div>
            <span className={s.eyebrow}>{t('biz.eyebrow')}</span>
            <h1>{t('biz.title1')} <em>{t('biz.title2')}</em></h1>
            <p className={s.lead}>{t('biz.lead')}</p>
            <div className={s.ctas}>
              <Button size="lg" to="#connect">{t('biz.cta')}</Button>
              <Button size="lg" variant="glass" onClick={openDemo} leading={<Icon name="eye" size={18} />}>{t('biz.demo')}</Button>
            </div>
          </div>
          <div className={s.preview} aria-hidden="true">
            <Card variant="glass"><span>{t('biz.preview.today')}</span><b>14</b><small>+3</small></Card>
            <Card variant="glass"><span>{t('biz.preview.noshow')}</span><b>4%</b><small>−11%</small></Card>
            <Card variant="glass" className={s.previewWide}>
              <span>{t('biz.preview.revenue')}</span><b>{formatPrice(486000)}</b>
              <div className={s.bars}>{[40, 62, 55, 80, 70, 95, 60].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
            </Card>
            <Card variant="glass" featured className={s.previewWide}><span>{t('biz.preview.saved')}</span><b>{formatPrice(38000)}</b></Card>
          </div>
        </div>
      </div>

      <Section>
        <SectionHead title={t('biz.features.title')} text={t('biz.features.text')} />
        <ul className={s.features}>
          {features.map(([ic, k]) => (
            <li key={k}>
              <Card variant="white">
                <div className={s.fIcon}><Icon name={ic} size={22} /></div>
                <h3>{t(`biz.${k}.t` as TKey)}</h3>
                <p>{t(`biz.${k}.d` as TKey)}</p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section sand>
        <SectionHead title={t('home.why.title')} />
        <ul className={s.why}>
          {(['home', 'clock', 'shield', 'globe'] as IconName[]).map((ic, i) => (
            <li key={ic} style={{ display: 'flex' }}>
              <Card variant="white">
                <div className={s.whyIcon}><Icon name={ic} size={22} /></div>
                <h3>{t(`home.why.${i + 1}.t` as TKey)}</h3>
                <p>{t(`home.why.${i + 1}.d` as TKey)}</p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <div className={`${s.biz} on-dark`}>
          <div>
            <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#8FB1FF' }}>{t('home.biz.eyebrow')}</span>
            <h2 style={{ marginTop: 10 }}>{t('home.biz.title')}</h2>
            <p>{t('home.biz.text')}</p>
            <div className={s.bizActions}>
              <Button to="#connect">{t('home.biz.cta')}</Button>
              <Button variant="glass" onClick={openDemo} leading={<Icon name="eye" size={18} />}>{t('biz.demo')}</Button>
            </div>
          </div>
          <div className={s.bizStats}>
            <Card variant="glass"><b>−60%</b><span>{t('home.biz.s1')}</span></Card>
            <Card variant="glass"><b>15 {t('common.min')}</b><span>{t('home.biz.s2')}</span></Card>
            <Card variant="glass"><b>0 ₸</b><span>{t('home.biz.s3')}</span></Card>
          </div>
        </div>
      </Section>
      <Section sand>
        <SectionHead title={t('biz.compare.title')} text={t('biz.compare.text')} />
        <div className={s.tableWrap} tabIndex={0} role="region" aria-label={t('biz.compare.title')}>
          <table className={s.table}>
            <thead>
              <tr><th scope="col">{t('biz.compare.col1')}</th><th scope="col">{t('biz.compare.col2')}</th><th scope="col">{t('biz.compare.col3')}</th></tr>
            </thead>
            <tbody>
              {compare.map(([k, g, o]) => (
                <tr key={k}>
                  <th scope="row">{t(`biz.compare.${k}` as TKey)}</th>
                  <td><Mark v={g} /></td>
                  <td><Mark v={o} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <section id="tariffs" className={`${s.tariffDark} on-dark`} style={{ padding: '88px 0' }}>
        <div className="wrap">
          <SectionHead title={<span style={{ color: 'var(--ink-on-dark)' }}>{t('biz.tariffs.title')}</span>} text={<span style={{ color: 'var(--muted-on-dark)' }}>{t('biz.tariffs.text')}</span>} center />
          <div className={s.toggle}>
            <div className={s.toggleSeg} role="group" aria-label={t('biz.tariffs.title')}>
              <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>{t('biz.tariffs.monthly')}</button>
              <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>{t('biz.tariffs.yearly')} <em>{t('biz.tariffs.save')}</em></button>
            </div>
          </div>
          <ul className={s.tariffs}>
            {TARIFFS.map((tr) => {
              const perMonth = yearly ? Math.round((tr.monthly * (1 - YEARLY_DISCOUNT)) / 100) * 100 : tr.monthly;
              return (
                <li key={tr.id} style={{ display: 'flex' }}>
                  <Card variant="glass" featured={tr.featured} interactive className={s.tariff}>
                    <span className={s.eyebrow} style={{ visibility: tr.featured ? 'visible' : 'hidden' }}>{t('biz.tariffs.popular')}</span>
                    <h3>{t(`biz.t.${tr.id}.name` as TKey)}</h3>
                    <p className={s.who}>{t(`biz.t.${tr.id}.who` as TKey)}</p>
                    <div className={s.price} aria-live="polite">
                      {formatPrice(perMonth)}
                      {tr.monthly > 0 && <span>{t('biz.tariffs.perMonth')}</span>}
                      {yearly && tr.monthly > 0 && <s>{formatPrice(tr.monthly)}</s>}
                    </div>
                    <p className={s.billed}>{yearly && tr.monthly > 0 ? t('biz.tariffs.billedYearly', { total: formatPrice(perMonth * 12) }) : ''}</p>
                    <ul className={s.flist}>
                      {[1, 2, 3, 4].map((n) => (
                        <li key={n}><span className={s.check}><Icon name="check" size={12} /></span>{t(`biz.t.${tr.id}.f${n}` as TKey)}</li>
                      ))}
                    </ul>
                    <Button variant={tr.featured ? 'primary' : 'glass'} block to="#connect">{t('biz.tariffs.choose')}</Button>
                  </Card>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <Section>
        <div className={s.faqWrap}>
          <SectionHead title={t('biz.faq.title')} />
          <Accordion items={[1, 2, 3, 4, 5].map((n) => ({ q: t(`biz.faq.q${n}` as TKey), a: t(`biz.faq.a${n}` as TKey) }))} />
        </div>
      </Section>

      <Section sand id="connect">
        <div className={s.connect}>
          <SectionHead title={t('biz.connect.title')} text={t('biz.connect.text')} />
          <ConnectForm />
        </div>
      </Section>
    </>
  );
}

function Mark({ v }: { v: 'yes' | 'no' | 'partial' | 'soon' }) {
  const { t } = useT();
  if (v === 'yes') return <span className={s.yes}><Icon name="check" size={16} /> {t('biz.compare.yes')}</span>;
  if (v === 'soon') return <span className={s.soon}>{t('biz.compare.soon')}</span>;
  if (v === 'partial') return <span className={s.no}><Icon name="minus" size={16} /> {t('biz.compare.partial')}</span>;
  return <span className={s.no}><Icon name="x" size={16} /> {t('biz.compare.no')}</span>;
}

function ConnectForm() {
  const { t } = useT();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [kind, setKind] = useState<'salon' | 'private' | 'home'>('salon');
  const [masters, setMasters] = useState('2');
  const [district, setDistrict] = useState('');
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const { city } = useCity();

  const nameErr = name.trim().length < 2 ? t('biz.connect.errName') : null;
  const pc = validateKzPhone(phone);
  const phoneErr = pc === 'required' ? t('booking.err.phoneRequired') : pc === 'incomplete' ? t('booking.err.phoneIncomplete') : pc === 'operator' ? t('booking.err.phoneOperator') : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (nameErr || phoneErr) return;
    setSending(true);
    setError(null);
    try {
      await api.business.createLead({ name, phone, kind, masters_count: Number(masters), district: district || null });
      setDone(true);
    } catch (err) {
      setError(toApiError(err).detail);
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <Card variant="white">
        <div className={s.done} role="status">
          <div className={s.doneIcon}><Icon name="check" size={30} /></div>
          <h3>{t('biz.connect.done')}</h3>
          <p className="muted">{t('biz.connect.doneText')}</p>
          <Button variant="secondary" onClick={() => { setDone(false); setName(''); setPhone(''); setTouched(false); }}>{t('biz.connect.another')}</Button>
        </div>
      </Card>
    );
  }

  return (
    <Card variant="white">
      <form className={s.form} onSubmit={submit} noValidate>
        <Input className={s.full} label={t('biz.connect.name')} value={name} onChange={(e) => setName(e.target.value)} error={touched ? nameErr : null} autoComplete="organization" />
        <PhoneInput className={s.full} label={t('booking.phone')} value={phone} onChange={setPhone} error={touched ? phoneErr : null} />
        <div className={s.full} role="group" aria-labelledby="lead-kind">
          <p className={s.legend} id="lead-kind">{t('biz.connect.type')}</p>
          <div className={s.kinds}>
            {(['salon', 'private', 'home'] as const).map((k) => (
              <Chip key={k} selected={kind === k} onClick={() => { setKind(k); if (k !== 'salon') setMasters('1'); }}>{t(`biz.connect.type.${k}` as TKey)}</Chip>
            ))}
          </div>
        </div>
        <Select label={t('biz.connect.masters')} value={masters} onChange={(e) => setMasters(e.target.value)} disabled={kind !== 'salon'}>
          {['1', '2', '3', '4', '5', '6+'].map((n) => <option key={n} value={n === '6+' ? '6' : n}>{n}</option>)}
        </Select>
        <Select label={t('biz.connect.district')} value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">{t('home.search.anyDistrict')}</option>
          {api.meta.districts(city).map((d) => <option key={d.id} value={d.id}>{t(`district.${d.id}` as TKey)}</option>)}
        </Select>
        {error && <div className={s.full}><InlineError>{error}</InlineError></div>}
        <Button type="submit" className={s.full} size="lg" loading={sending}>{t('biz.connect.submit')}</Button>
      </form>
    </Card>
  );
}
