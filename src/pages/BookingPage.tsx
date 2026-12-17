import { Consent } from '@/components/legal/Consent';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MasterAvatar } from '@/components/cards/MasterAvatar';
import { localize as l } from '@/lib/locale';
import { useCityPath } from '@/hooks/useCity';
import { Link, useSearchParams } from 'react-router-dom';
import { api, FREE_CANCEL_HOURS, HttpError, servicePriceTotal, toApiError } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { useCityMatch } from '@/hooks/useCityMatch';
import { useBackSteps } from '@/hooks/useAppHistory';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Card, EmptyState, ErrorState, Icon, InlineError, Input, PhoneInput, Skeleton, Stepper, Textarea } from '@/components/ui';
import { SlotPicker } from '@/components/booking/SlotPicker';
import { PrepayPayment } from '@/components/booking/PrepayPayment';
import { CategoryIcon } from '@/components/icons';
import { formatDate, formatDuration, formatPrice, formatServicePrice, formatSlot, formatSlotInline } from '@/lib/format';
import { compressImage } from '@/lib/image';
import { validateKzPhone, formatPhoneInput, displayPhone } from '@/lib/phone';
import { parseIso, toIso } from '@/lib/dates';
import { discountOf, type Promotion } from '@/api/remote/promotions';
import { PromoPicker, promoLabel } from '@/components/booking/PromoPicker';
import { downloadIcs } from '@/lib/ics';
import type { BookingExpanded, Category, Master, PaymentMethod, Salon, Service, Slot } from '@/types';
import s from './Booking.module.css';

type StepKey = 'service' | 'master' | 'reference' | 'time' | 'contacts' | 'pay';
const BASE_STEPS: StepKey[] = ['service', 'master', 'time', 'contacts', 'pay'];
const REF_STEPS: StepKey[] = ['service', 'master', 'reference', 'time', 'contacts', 'pay'];
const MAX_PHOTOS = 3;
interface Ctx {
  salon: Salon | null;
  masters: Master[];
  services: Service[];
}

export default function BookingPage() {
  const { t } = useT();
  const cp = useCityPath();
  const [sp] = useSearchParams();
  const salonId = sp.get('salon_id');
  const masterParam = sp.get('master_id');
  const serviceParam = sp.get('service_id');
  const startsParam = sp.get('starts_at');
  const promoParam = sp.get('promo');

  const ctx = useAsync<Ctx | null>(async () => {
    if (salonId) {
      const d = await api.salons.get(salonId);
      return { salon: d.salon, masters: d.masters, services: d.services };
    }
    if (masterParam) {
      const d = await api.masters.get(masterParam);
      if (d.salon) {
        const sd = await api.salons.get(d.salon.id);
        return { salon: sd.salon, masters: sd.masters, services: sd.services };
      }
      return { salon: null, masters: [d.master], services: d.services };
    }
    return null;
  }, [salonId, masterParam]);

  useCityMatch(ctx.data ? (ctx.data.salon?.city ?? ctx.data.masters[0]?.city) : undefined);

  if (ctx.error) return <Page sand><div className="wrap"><ErrorState message={ctx.error.detail} onRetry={ctx.reload} /></div></Page>;
  if (ctx.loading) {
    return (
      <Page sand>
        <div className="wrap">
          <Skeleton h={40} w="40%" />
          <Skeleton h={420} r={24} style={{ marginTop: 24 }} />
        </div>
      </Page>
    );
  }
  if (!ctx.data) {
    return (
      <Page sand>
        <div className="wrap">
          <EmptyState icon="calendar" title={t('booking.noContext')} text={t('booking.noContextText')} actions={<><Button to={cp('/catalog')} variant="dark">{t('nav.catalog')}</Button><Button to={cp('/map')} variant="secondary">{t('nav.map')}</Button></>} />
        </div>
      </Page>
    );
  }
  return <Flow ctx={ctx.data} initial={{ master: masterParam, service: serviceParam, starts: startsParam, promo: promoParam }} />;
}

function Flow({ ctx, initial }: { ctx: Ctx; initial: { master: string | null; service: string | null; starts: string | null; promo: string | null } }) {
  const { t, plural } = useT();
  const isPrivate = !ctx.salon;
  const providerName = ctx.salon?.name ?? ctx.masters[0]?.name ?? '';
  const providerHref = ctx.salon ? `/${ctx.salon.city}/salon/${ctx.salon.id}` : `/${ctx.masters[0]?.city}/master/${ctx.masters[0]?.id}`;
  const profile = useMemo(() => api.bookings.profile(), []);

  // --- initial state from URL ---
  const init = useMemo(() => {
    let svc = ctx.services.find((x) => x.id === initial.service) ?? null;
    let consultFor0: string | null = null;
    let notice0: string | null = null;
    if (svc?.requires_consultation && svc.consultation_service_id) {
      const consult = ctx.services.find((x) => x.id === svc!.consultation_service_id);
      if (consult) {
        notice0 = t('booking.consultSwitched', { name: l(svc.name), consult: l(consult.name) });
        consultFor0 = l(svc.name);
        svc = consult;
      }
    }
    let master: string | 'any' | null = isPrivate ? ctx.masters[0]?.id ?? null : ctx.masters.some((m) => m.id === initial.master) ? initial.master : null;
    let notice: string | null = notice0;
    if (svc && master && master !== 'any' && !svc.master_ids.includes(master)) {
      notice = t('booking.masterReset', { name: ctx.masters.find((m) => m.id === master)?.name ?? '' });
      master = null;
    }
    let slot: Slot | null = null;
    if (!consultFor0 && svc && master && master !== 'any' && initial.starts && /T\d{2}:\d{2}/.test(initial.starts)) {
      const { date, minutes } = parseIso(initial.starts);
      slot = { master_id: master, starts_at: toIso(date, minutes), ends_at: toIso(date, minutes + svc.duration_min) };
    }
    const key: StepKey = !svc ? 'service' : !master ? 'master' : svc.needs_reference ? 'reference' : !slot ? 'time' : 'contacts';
    const step = (svc?.needs_reference ? REF_STEPS : BASE_STEPS).indexOf(key);
    return { svc, master, slot, step, notice, consultFor: consultFor0 };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [step, setStep] = useState<number>(init.step);
  const [serviceId, setServiceId] = useState<string | null>(init.svc?.id ?? null);
  const [masterId, setMasterId] = useState<string | 'any' | null>(init.master);
  const [slot, setSlot] = useState<Slot | null>(init.slot);
  const [notice, setNotice] = useState<string | null>(init.notice);
  const [name, setName] = useState(profile?.name ?? '');
  const [phone, setPhone] = useState(profile ? formatPhoneInput(profile.phone) : '');
  const [comment, setComment] = useState('');
  const [consultFor, setConsultFor] = useState<string | null>(init.consultFor);
  const [refText, setRefText] = useState('');
  const [refPhotos, setRefPhotos] = useState<string[]>([]);
  const [refBusy, setRefBusy] = useState(false);
  const [refErr, setRefErr] = useState<string | null>(null);
  const [ageOk, setAgeOk] = useState(false);
  const [ageTouched, setAgeTouched] = useState(false);
  const [touched, setTouched] = useState({ name: false, phone: false });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ detail: string; conflict: boolean } | null>(null);
  const [result, setResult] = useState<BookingExpanded | null>(null);
  // акции: подходящие к услуге и дню визита; undefined — выбрать самую выгодную, null — без акции
  const [promos, setPromos] = useState<Promotion[]>([]);
  const [promoChoice, setPromoChoice] = useState<string | null | undefined>(initial.promo ?? undefined);
  const linked = useAsync(() => (initial.promo && api.promotions.available() ? api.promotions.get(initial.promo) : Promise.resolve(null)), []);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step, result]);

  const service = ctx.services.find((x) => x.id === serviceId) ?? null;
  const visitDate = slot ? parseIso(slot.starts_at).date : null;
  useEffect(() => {
    if (!api.promotions.available() || !serviceId || !visitDate) {
      setPromos([]);
      return;
    }
    let alive = true;
    api.promotions.list({ service_id: serviceId, visit_date: visitDate }).then((r) => alive && setPromos(r.items)).catch(() => alive && setPromos([]));
    return () => { alive = false; };
  }, [serviceId, visitDate]);
  const stepKeys = service?.needs_reference ? REF_STEPS : BASE_STEPS;
  const key = stepKeys[Math.min(step, stepKeys.length - 1)];
  const goTo = (k: StepKey) => setStep(stepKeys.indexOf(k));
  const eligible = service ? ctx.masters.filter((m) => service.master_ids.includes(m.id)) : [];
  const master = masterId && masterId !== 'any' ? ctx.masters.find((m) => m.id === masterId) ?? null : null;
  const slotMaster = slot ? ctx.masters.find((m) => m.id === slot.master_id) ?? null : null;

  const chooseService = (picked: string) => {
    let svc = ctx.services.find((x) => x.id === picked)!;
    setNotice(null);
    setConsultFor(null);
    // крупная работа (тату-сеанс, перекрытие) — сначала консультация
    if (svc.requires_consultation && svc.consultation_service_id) {
      const consult = ctx.services.find((x) => x.id === svc.consultation_service_id);
      if (consult) {
        setConsultFor(l(svc.name));
        setNotice(t('booking.consultSwitched', { name: l(svc.name), consult: l(consult.name) }));
        svc = consult;
      }
    }
    const id = svc.id;
    setServiceId(id);
    setSlot(null);
    // мастер, который не делает новую услугу, сбрасывается — нельзя попасть к мастеру без нужной услуги
    if (masterId && masterId !== 'any' && !svc.master_ids.includes(masterId)) {
      if (isPrivate) return;
      setNotice((n) => (n ? n + ' ' : '') + t('booking.masterReset', { name: ctx.masters.find((m) => m.id === masterId)?.name ?? '' }));
      setMasterId(null);
    }
    if (masterId === 'any' && svc.master_ids.length < 2) setMasterId(null);
  };

  const nameErr = name.trim().length < 2 ? t('booking.err.name') : null;
  const phoneCode = validateKzPhone(phone);
  const phoneErr = phoneCode === 'required' ? t('booking.err.phoneRequired') : phoneCode === 'incomplete' ? t('booking.err.phoneIncomplete') : phoneCode === 'operator' ? t('booking.err.phoneOperator') : null;

  const canNext = key === 'service' ? !!service : key === 'master' ? !!masterId : key === 'time' ? !!slot : key === 'reference' ? !refBusy : true;

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setRefErr(null);
    const free = MAX_PHOTOS - refPhotos.length;
    if (files.length > free) setRefErr(t('booking.referenceTooMany', { n: MAX_PHOTOS }));
    setRefBusy(true);
    const out: string[] = [];
    for (const f of Array.from(files).slice(0, Math.max(0, free))) {
      try {
        out.push(await compressImage(f));
      } catch {
        setRefErr(t('booking.referenceBadFile'));
      }
    }
    setRefPhotos((p) => [...p, ...out].slice(0, MAX_PHOTOS));
    setRefBusy(false);
  };

  const next = () => {
    if (key === 'contacts') {
      setTouched({ name: true, phone: true });
      if (nameErr || phoneErr) {
        document.getElementById(nameErr ? 'bk-name' : 'bk-phone')?.focus();
        return;
      }
    }
    if (key === 'service' && isPrivate && !masterId) setMasterId(ctx.masters[0].id);
    setStep((x) => Math.min(stepKeys.length - 1, x + 1));
  };
  const back = () => setStep((x) => Math.max(0, x - 1));
  // на мобильном внизу закреплены «Назад / Далее» — уведомления и плавающие кнопки поднимаются над ними
  useEffect(() => {
    document.documentElement.style.setProperty('--float-lift', '76px');
    return () => {
      document.documentElement.style.removeProperty('--float-lift');
    };
  }, []);
  // «Назад» в шапке и системный жест — на предыдущий шаг (выбранное сохраняется)
  useBackSteps(result ? 0 : step, back);

  const checkAge = () => {
    if (service?.min_age && !ageOk) {
      setAgeTouched(true);
      document.getElementById('bk-age')?.focus();
      return false;
    }
    return true;
  };

  const submit = async (prepay: boolean, method?: PaymentMethod) => {
    if (!service || !slot) return;
    if (!checkAge()) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const b = await api.bookings.create({
        service_id: service.id,
        master_id: masterId === 'any' ? 'any' : slot.master_id,
        starts_at: slot.starts_at,
        client_name: name,
        phone,
        comment: consultFor ? `${t('booking.consultBadge', { name: consultFor })}. ${comment}`.trim() : comment,
        prepay,
        payment_method: method,
        reference_text: refText,
        reference_photos: refPhotos,
        age_confirmed: ageOk,
        promotion_id: promo?.id ?? null,
      });
      setResult(b);
    } catch (e) {
      const err = toApiError(e);
      setSubmitError({ detail: err.detail, conflict: e instanceof HttpError && e.status === 409 });
    } finally {
      setSubmitting(false);
    }
  };

  const STEP_LABEL: Record<StepKey, TKey> = { service: 'booking.step.service', master: 'booking.step.master', reference: 'booking.step.reference', time: 'booking.step.time', contacts: 'booking.step.contacts', pay: 'booking.step.pay' };
  const STEP_TITLE: Record<StepKey, TKey> = { service: 'booking.chooseService', master: 'booking.chooseMaster', reference: 'booking.referenceTitle', time: 'booking.chooseTime', contacts: 'booking.yourContacts', pay: 'booking.payTitle' };
  const total = service ? servicePriceTotal(service) : 0;
  const best = promos.reduce<Promotion | null>((a, p) => (!a || discountOf(p, total) > discountOf(a, total) ? p : a), null);
  const promo = promoChoice === null ? null : promos.find((p) => p.id === promoChoice) ?? best;
  const discount = promo ? discountOf(promo, total) : 0;
  const price = total - discount;
  const deposit = service ? Math.min(service.prepay_amount, price) : 0;
  const rest = service ? Math.max(0, price - deposit) : 0;
  const needPrepay = !!service && service.prepay_amount > 0 && deposit > 0;
  // последний шаг: «Предоплата», если её берёт салон, иначе «Подтверждение»
  if (!needPrepay) {
    STEP_LABEL.pay = 'booking.step.confirm';
    STEP_TITLE.pay = 'booking.confirmTitle';
  } else {
    STEP_LABEL.pay = 'booking.step.prepay';
    STEP_TITLE.pay = 'booking.prepayTitle';
  }
  const steps = stepKeys.map((k) => t(STEP_LABEL[k]));
  const policy = ctx.salon?.prepay_policy ?? ctx.masters[0]?.prepay_policy ?? null;
  const address = ctx.salon?.address ?? ctx.masters[0]?.address ?? '';

  if (result) {
    const when = formatSlot(result.starts_at, t);
    const whenInline = formatSlotInline(result.starts_at, t);
    return (
      <Page sand>
        <div className="wrap">
          <div className={s.panel}>
            <div className={s.done}>
              <div className={s.check}><Icon name="check" size={36} /></div>
              <h2 ref={headingRef} tabIndex={-1}>{t('booking.doneTitle')}</h2>
              <p>{t('booking.doneText', { name: result.client_name, when: whenInline, phone: displayPhone(result.phone) })}</p>
              {result.payment_status === 'paid' && <Badge tone="success" dot>{t('booking.doneDeposit', { amount: formatPrice(result.prepaid_amount) })}</Badge>}
              {result.payment_status === 'pending' && <Badge tone="warning" dot>{t('booking.donePending', { amount: formatPrice(result.prepay_amount) })}</Badge>}
              <Card variant="sand" className={s.doneCard}>
                <SummaryRows service={result.service} master={result.master} when={when} where={`${result.salon?.name ?? result.master.name}, ${result.salon?.address ?? result.master.address ?? ''}`} />
              </Card>
              <div className={s.doneActions}>
                <Button variant="dark" to="/me">{t('booking.toMyBookings')}</Button>
                <Button
                  variant="secondary"
                  leading={<Icon name="calendar" size={18} />}
                  onClick={() => downloadIcs({ id: result.id, title: `${l(result.service.name)} — ${result.salon?.name ?? result.master.name}`, starts_at: result.starts_at, ends_at: result.ends_at, location: result.salon?.address ?? result.master.address ?? '', description: `${t('booking.step.master')}: ${result.master.name}` })}
                >
                  {t('booking.addCalendar')}
                </Button>
                <Button variant="ghost" to={providerHref}>{t('booking.again')}</Button>
              </div>
            </div>
          </div>
        </div>
      </Page>
    );
  }

  const byCat = ctx.services.reduce<Record<string, Service[]>>((acc, x) => {
    (acc[x.category] ??= []).push(x);
    return acc;
  }, {});

  return (
    <Page sand>
      <div className="wrap">
        <div className={s.top}>
          <h1>{t('booking.title')}</h1>
          <p><Link to={providerHref}>{providerName}</Link> · {address}</p>
        </div>

        <div className={s.layout}>
          <div className={s.panel}>
            <Stepper steps={steps} current={step} label={t('booking.steps')} />
            <h2 ref={headingRef} tabIndex={-1}>{t(STEP_TITLE[key])}</h2>

            {notice && (key === 'service' || key === 'master') && <div className={s.notice} role="status"><Icon name="info" size={16} /> {notice}</div>}
            {linked.data && !promo && key !== 'pay' && (
              <div className={s.notice} role="status"><Icon name="sparkles" size={16} /> {t('promo.linked', { title: linked.data.title, discount: promoLabel(linked.data), from: formatDate(linked.data.starts_on), to: formatDate(linked.data.ends_on) })}</div>
            )}

            {key === 'service' && (
              <div role="radiogroup" aria-label={t('booking.chooseService')}>
                {Object.entries(byCat).map(([cat, list]) => (
                  <div key={cat}>
                    <p className={s.catTitle}><CategoryIcon category={cat as Category} size={16} /> {t(`cat.${cat as Category}` as TKey)}</p>
                    <div className={s.opts}>
                      {list.map((x) => (
                        <button key={x.id} type="button" role="radio" aria-checked={x.id === serviceId} className={s.opt} onClick={() => chooseService(x.id)}>
                          <span className={s.radio} aria-hidden="true" />
                          <div>
                            <p>{l(x.name)}</p>
                            <span className={s.sub}>{formatDuration(x.duration_min, t)} · <b>{formatServicePrice(x, t)}</b>{x.prepay_amount > 0 ? ` · ${t('salon.prepay', { amount: formatPrice(x.prepay_amount) })}` : ''}</span>
                            {(x.requires_consultation || x.min_age) && (
                              <span className={s.optBadges}>
                                {x.requires_consultation && <Badge tone="accent">{t('svc.consultFirst')}</Badge>}
                                {x.min_age && <Badge>{t('svc.age18')}</Badge>}
                              </span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {key === 'master' && service && (
              eligible.length === 0 ? (
                <EmptyState icon="user" title={t('booking.noMasters')} text={t('booking.noMastersText')} actions={<Button variant="dark" onClick={() => goTo('service')}>{t('booking.chooseService')}</Button>} />
              ) : (
                <>
                  <p className={s.hint}><Icon name="filter" size={14} /> {t('booking.onlyFor', { name: l(service.name) })}</p>
                  <div className={s.opts} role="radiogroup" aria-label={t('booking.chooseMaster')}>
                    {eligible.length > 1 && (
                      <button type="button" role="radio" aria-checked={masterId === 'any'} className={s.opt} onClick={() => { setMasterId('any'); setSlot(null); }}>
                        <span className={s.anyIcon}><Icon name="sparkles" size={20} /></span>
                        <div><p>{t('booking.anyMaster')}</p><span className={s.sub}>{t('booking.anyMasterText')}</span></div>
                      </button>
                    )}
                    {eligible.map((m) => (
                      <button key={m.id} type="button" role="radio" aria-checked={masterId === m.id} className={s.opt} onClick={() => { setMasterId(m.id); setSlot(null); }}>
                        <MasterAvatar master={m} size={44} />
                        <div>
                          <p>{m.name}</p>
                          <span className={s.sub}>{l(m.role)} · ★ {m.rating.toFixed(1)} · {plural(m.experience_years, 'plural.years')}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )
            )}

            {key === 'reference' && (
              <div className={s.refStep}>
                <p className={s.hint}><Icon name="info" size={14} /> {t('booking.referenceHint')}</p>
                <Textarea id="bk-ref" label={t('booking.referenceText')} placeholder={t('booking.referencePh')} value={refText} onChange={(e) => setRefText(e.target.value)} maxLength={600} rows={4} />
                <div>
                  <span className={s.refLabel} id="bk-photos-label">{t('booking.referencePhotos')}</span>
                  <ul className={s.refGrid} aria-labelledby="bk-photos-label">
                    {refPhotos.map((src, i) => (
                      <li key={i} className={s.refThumb}>
                        <img src={src} alt={`${t('booking.reference')} ${i + 1}`} />
                        <button type="button" onClick={() => setRefPhotos((p) => p.filter((_, j) => j !== i))} aria-label={t('booking.referenceRemove', { n: i + 1 })}>
                          <Icon name="x" size={14} />
                        </button>
                      </li>
                    ))}
                    {refPhotos.length < MAX_PHOTOS && (
                      <li>
                        <label className={s.refAdd}>
                          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} disabled={refBusy} />
                          <Icon name={refBusy ? 'refresh' : 'plus'} size={22} />
                          <span>{refBusy ? t('booking.referenceProcessing') : t('booking.referenceAdd')}</span>
                        </label>
                      </li>
                    )}
                  </ul>
                  <p className={s.consent}>{t('booking.referenceLimit', { n: MAX_PHOTOS })}</p>
                  {refErr && <div style={{ marginTop: 8 }}><InlineError>{refErr}</InlineError></div>}
                </div>
              </div>
            )}

            {key === 'time' && service && masterId && (
              <SlotPicker serviceId={service.id} masterId={masterId} value={slot} onChange={setSlot} idPrefix="bk" />
            )}

            {key === 'contacts' && (
              <form onSubmit={(e) => { e.preventDefault(); next(); }} noValidate>
                <div className={s.form}>
                  <Input id="bk-name" label={t('booking.name')} placeholder={t('booking.namePh')} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setTouched((x) => ({ ...x, name: true }))} error={touched.name ? nameErr : null} required />
                  <PhoneInput id="bk-phone" label={t('booking.phone')} value={phone} onChange={setPhone} onBlur={() => setTouched((x) => ({ ...x, phone: true }))} hint={t('booking.phoneHint')} error={touched.phone ? phoneErr : null} required />
                  <Textarea label={t('booking.comment')} placeholder={t('booking.commentPh')} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} rows={3} />
                </div>
                <Consent className={s.consent} text={t('booking.consent')} />
                <button type="submit" hidden />
              </form>
            )}

            {key === 'pay' && service && slot && (
              <div>
                {service.min_age && (
                  <div className={s.age}>
                    <label className={s.ageRow}>
                      <input id="bk-age" type="checkbox" checked={ageOk} onChange={(e) => { setAgeOk(e.target.checked); setAgeTouched(true); }} aria-invalid={ageTouched && !ageOk ? true : undefined} aria-describedby="bk-age-note" />
                      <span>{service.minor_with_parent ? t('booking.age18OrParent') : t('booking.age18')}</span>
                    </label>
                    <p id="bk-age-note" className={s.ageNote}>{service.minor_with_parent ? t('booking.parentNote') : t('booking.tattooAgeNote')}</p>
                    {ageTouched && !ageOk && <InlineError>{t('booking.ageRequired')}</InlineError>}
                  </div>
                )}
                {needPrepay ? (
                  <>
                    <div className={s.split} role="note">
                      <Icon name="wallet" size={20} />
                      <div>
                        <b>
                          {rest > 0
                            ? t(isPrivate ? 'booking.prepaySplitPrivate' : 'booking.prepaySplit', { amount: formatPrice(deposit), rest: formatPrice(rest) })
                            : t('booking.prepayFull', { amount: formatPrice(deposit) })}
                        </b>
                        <span>
                          {service.needs_reference ? t('booking.depositRequired') + '. ' : ''}
                          {policy?.enabled && service.prepay_override == null
                            ? (policy.mode === 'fixed' ? t('booking.policyFixed', { name: providerName, amount: formatPrice(policy.amount) }) : t('booking.policyPercent', { name: providerName, percent: policy.percent })) + '. '
                            : ''}
                          {t('booking.prepayWhy')}
                        </span>
                      </div>
                    </div>
                    <div className={s.rules}>
                      <h3>{t('booking.rules.title')}</h3>
                      <ul>
                        <li><Icon name="check" size={16} /> {t('booking.rules.refund', { h: FREE_CANCEL_HOURS })}</li>
                        <li><Icon name="alert" size={16} /> {t('booking.rules.kept', { h: FREE_CANCEL_HOURS })}</li>
                        <li><Icon name="refresh" size={16} /> {t('booking.rules.reschedule')}</li>
                      </ul>
                    </div>
                    <PrepayPayment
                      amount={deposit}
                      seed={`${service.id}-${slot.starts_at}`}
                      busy={submitting}
                      canProceed={checkAge}
                      onPaid={(m) => submit(true, m)}
                      secondary={
                        !service.needs_reference && (
                          <div className={s.later}>
                            <Button variant="ghost" onClick={() => submit(false)} disabled={submitting}>{t('booking.payLater')}</Button>
                            <p>{t('booking.payLaterHint')}</p>
                          </div>
                        )
                      }
                    />
                  </>
                ) : (
                  <>
                    <div className={s.why}><Icon name="wallet" size={18} /> <span><b>{t('booking.noPrepay')}.</b> {t('booking.noPrepayText')}</span></div>
                    <Button block size="lg" onClick={() => submit(false)} loading={submitting}>{t('booking.confirm')}</Button>
                  </>
                )}
                {submitError && (
                  <div style={{ marginTop: 16, display: 'grid', gap: 10 }}>
                    <InlineError>{submitError.detail}</InlineError>
                    {submitError.conflict && (
                      <Button variant="dark" onClick={() => { setSlot(null); setSubmitError(null); goTo('time'); }}>{t('booking.slotTaken')}</Button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className={s.nav}>
              {step > 0 ? (
                <Button variant="ghost" onClick={back} leading={<Icon name="chevronLeft" size={18} />} disabled={submitting}>{t('common.back')}</Button>
              ) : <span />}
              {key !== 'pay' && (
                <Button variant="dark" onClick={next} disabled={!canNext} trailing={<Icon name="chevronRight" size={18} />}>{t('common.next')}</Button>
              )}
            </div>
          </div>

          <aside className={s.summary} aria-label={t('booking.summary')}>
            <Card variant="white">
              <h3>{t('booking.summary')}</h3>
              <SummaryRows
                service={service}
                master={slotMaster ?? master}
                anyMaster={masterId === 'any' && !slotMaster}
                when={slot ? formatSlot(slot.starts_at, t) : null}
                where={`${providerName}${address ? ', ' + address : ''}`}
              />
              {refPhotos.length > 0 && (
                <div className={s.sumRef}>
                  <span>{t('booking.reference')}</span>
                  <div>{refPhotos.map((src, i) => <img key={i} src={src} alt="" />)}</div>
                </div>
              )}
              {service && (
                <>
                  {promos.length > 0 && <PromoPicker promos={promos} total={total} value={promo?.id ?? null} onChange={setPromoChoice} />}
                  <div className={s.sumTotal}>
                    <span>{t('booking.price')}</span>
                    {discount > 0 ? <b><s className={s.oldPrice}>{formatPrice(total)}</s> {formatPrice(price)}</b> : <b>{formatServicePrice(service, t)}</b>}
                  </div>
                  {service.prepay_amount > 0 && (
                    <>
                      <div className={s.sumRow}><span>{t('booking.deposit')}</span><b>{formatPrice(deposit)}</b></div>
                      <div className={s.sumRow}><span>{t('booking.rest')}</span><b>{formatPrice(rest)}</b></div>
                    </>
                  )}
                </>
              )}
              <p className={s.policy}><Icon name="shield" size={16} /> {t('booking.cancelPolicy', { h: FREE_CANCEL_HOURS })}</p>
            </Card>
          </aside>
        </div>
      </div>
    </Page>
  );
}

function SummaryRows({ service, master, anyMaster, when, where }: { service: Service | null; master: Master | null; anyMaster?: boolean; when: string | null; where: string }) {
  const { t } = useT();
  return (
    <>
      <div className={s.sumRow}><span>{t('booking.step.service')}</span><b>{service ? `${l(service.name)}, ${formatDuration(service.duration_min, t)}` : '—'}</b></div>
      <div className={s.sumRow}><span>{t('booking.step.master')}</span><b>{master ? master.name : anyMaster ? t('booking.anyMaster') : '—'}</b></div>
      <div className={s.sumRow}><span>{t('booking.when')}</span><b>{when ?? '—'}</b></div>
      <div className={s.sumRow}><span>{t('booking.where')}</span><b>{where}</b></div>
    </>
  );
}
