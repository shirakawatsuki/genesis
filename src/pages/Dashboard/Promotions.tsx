import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, toApiError } from '@/api';
import type { Promotion, PromotionInput, PromotionState } from '@/api/remote/promotions';
import { promoLabel } from '@/components/booking/PromoPicker';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Badge, Button, EmptyState, ErrorState, Icon, InlineError, Input, Modal, Skeleton, Switch, Tabs, Textarea, useToast, type BadgeTone } from '@/components/ui';
import { addDays, todayKey } from '@/lib/dates';
import { formatDate, formatPrice } from '@/lib/format';
import { localize as l } from '@/lib/locale';
import type { Service } from '@/types';
import d from './dash.module.css';
import s from './promotions.module.css';

const TONE: Record<PromotionState, BadgeTone> = { running: 'success', scheduled: 'accent', exhausted: 'warning', ended: 'neutral', inactive: 'neutral' };

const signed = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100))}%`);

/** Управление акциями: в кабинете — акции салона/частного мастера, у администратора — акции всей платформы. */
export function PromotionsManager({ admin = false }: { admin?: boolean }) {
  const { t } = useT();
  const toast = useToast();
  const src = admin ? api.promotions.admin : api.promotions.business;
  const res = useAsync(() => src.list(), [admin]);
  const services = useAsync(() => (admin ? Promise.resolve({ items: [] as Service[], total: 0 }) : api.business.services()), [admin]);
  const [sp, setSp] = useSearchParams();
  const [editing, setEditing] = useState<Promotion | 'new' | null>(null);
  const [prefill, setPrefill] = useState<Partial<PromotionInput> | null>(null);

  // переход из рекомендации аналитики: /dashboard/promotions?new=1&from=…&to=…&discount=…
  useEffect(() => {
    if (sp.get('new') !== '1') return;
    const from = sp.get('from') ?? todayKey();
    setPrefill({
      starts_on: from < todayKey() ? todayKey() : from,
      ends_on: sp.get('to') ?? addDays(from, 13),
      discount_pct: Number(sp.get('discount')) || 15,
      title: sp.get('title') ?? '',
      weekdays: sp.get('weekday') ? [Number(sp.get('weekday'))] : [],
    });
    setEditing('new');
    sp.delete('new');
    setSp(sp, { replace: true });
  }, [sp, setSp]);

  const toggle = async (p: Promotion) => {
    try {
      await src.update(p.id, { is_active: !p.is_active });
      res.reload();
    } catch (e) {
      toast.show(toApiError(e).detail, 'error');
    }
  };
  const remove = async (p: Promotion) => {
    try {
      await src.remove(p.id);
      toast.show(t('promo.deleted'), 'success');
      res.reload();
    } catch (e) {
      toast.show(toApiError(e).detail, 'error');
    }
  };

  if (!api.promotions.available()) {
    return <EmptyState icon="sparkles" title={t('promo.demoTitle')} text={t('promo.demoText')} />;
  }
  return (
    <div>
      <div className={d.toolbar} style={{ justifyContent: 'space-between' }}>
        <p className="muted" style={{ margin: 0, maxWidth: 640 }}>{t(admin ? 'promo.adminIntro' : 'promo.intro')}</p>
        <Button variant="dark" onClick={() => { setPrefill(null); setEditing('new'); }} leading={<Icon name="plus" size={18} />}>{t('promo.new')}</Button>
      </div>
      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading || !res.data ? <Skeleton h={220} r={18} /> : res.data.items.length === 0 ? (
        <EmptyState icon="sparkles" title={t('promo.empty')} text={t('promo.emptyText')} />
      ) : (
        <ul className={s.list}>
          {res.data.items.map((p) => <PromoCard key={p.id} p={p} onEdit={() => setEditing(p)} onToggle={() => toggle(p)} onDelete={() => remove(p)} />)}
        </ul>
      )}
      {editing && (
        <PromoForm
          admin={admin}
          initial={editing === 'new' ? null : editing}
          prefill={prefill}
          services={services.data?.items ?? []}
          onClose={() => setEditing(null)}
          onSaved={(p, created) => {
            setEditing(null);
            res.reload();
            toast.show(created ? t('promo.created', { n: p.notified ?? 0 }) : t('promo.saved'), 'success');
          }}
        />
      )}
    </div>
  );
}

function PromoCard({ p, onEdit, onToggle, onDelete }: { p: Promotion; onEdit: () => void; onToggle: () => void; onDelete: () => void }) {
  const { t } = useT();
  const st = p.stats;
  const used = st ? st.bookings + st.cancelled > 0 : true;
  return (
    <li className={s.card}>
      <div className={s.head}>
        <div>
          <h3>{p.title}</h3>
          <p className="muted">{formatDate(p.starts_on)} — {formatDate(p.ends_on)}{p.weekdays.length ? ` · ${p.weekdays.map((w) => t(`weekday.short.${w}` as TKey)).join(', ')}` : ''} · {p.service_ids.length ? p.services.map((x) => l(x.name)).join(', ') : t('promo.allServices')}</p>
        </div>
        <div className={s.badges}>
          <span className={s.discount}>{promoLabel(p)}</span>
          <Badge tone={TONE[p.state]} dot>{t(`promo.state.${p.state}`)}</Badge>
        </div>
      </div>
      {p.description && <p className={s.desc}>{p.description}</p>}
      {st && (
        <dl className={s.stats}>
          <div><dt>{t('promo.st.bookings')}</dt><dd>{st.bookings}{p.max_uses !== null ? <small> / {p.max_uses}</small> : null}</dd></div>
          <div><dt>{t('promo.st.revenue')}</dt><dd>{formatPrice(st.revenue)}</dd></div>
          <div><dt>{t('promo.st.discount')}</dt><dd>{formatPrice(st.discount_total)}</dd></div>
          <div><dt>{t('promo.st.newClients')}</dt><dd>{st.new_clients}</dd></div>
          <div><dt>{t('promo.st.cancelled')}</dt><dd>{st.cancelled}</dd></div>
          {st.uplift && <div title={t('promo.st.upliftHint', { days: st.uplift.days, during: st.uplift.during, before: st.uplift.before })}><dt>{t('promo.st.uplift')}</dt><dd>{signed(st.uplift.change)}</dd></div>}
        </dl>
      )}
      <div className={s.actions}>
        <Button size="sm" variant="secondary" onClick={onEdit} leading={<Icon name="edit" size={16} />}>{t('common.edit')}</Button>
        <Switch checked={p.is_active} onChange={onToggle} label={t('promo.active')} />
        {!used && <Button size="sm" variant="ghost" onClick={onDelete} leading={<Icon name="trash" size={16} />}>{t('promo.delete')}</Button>}
      </div>
    </li>
  );
}

function PromoForm({ admin, initial, prefill, services, onClose, onSaved }: {
  admin: boolean;
  initial: Promotion | null;
  prefill: Partial<PromotionInput> | null;
  services: Service[];
  onClose: () => void;
  onSaved: (p: Promotion, created: boolean) => void;
}) {
  const { t } = useT();
  const today = todayKey();
  const [title, setTitle] = useState(initial?.title ?? prefill?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [mode, setMode] = useState<'pct' | 'fixed'>(initial?.discount_fixed ? 'fixed' : 'pct');
  const [amount, setAmount] = useState(String(initial?.discount_pct ?? initial?.discount_fixed ?? prefill?.discount_pct ?? 15));
  const [startsOn, setStartsOn] = useState(initial?.starts_on ?? prefill?.starts_on ?? today);
  const [endsOn, setEndsOn] = useState(initial?.ends_on ?? prefill?.ends_on ?? addDays(today, 13));
  const [maxUses, setMaxUses] = useState(initial?.max_uses ? String(initial.max_uses) : '');
  const [ids, setIds] = useState<string[]>(initial?.service_ids ?? []);
  const [days, setDays] = useState<number[]>(initial?.weekdays ?? prefill?.weekdays ?? []);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const active = useMemo(() => services.filter((x) => x.is_active !== false), [services]);

  const save = async () => {
    const n = Number(amount);
    if (title.trim().length < 3) return setErr(t('promo.err.title'));
    if (!Number.isFinite(n) || n <= 0 || (mode === 'pct' && n > 90)) return setErr(t(mode === 'pct' ? 'promo.err.pct' : 'promo.err.fixed'));
    if (endsOn < startsOn) return setErr(t('promo.err.dates'));
    setErr(null);
    setBusy(true);
    const body: PromotionInput = {
      title: title.trim(), description: description.trim(), service_ids: ids, weekdays: days,
      discount_pct: mode === 'pct' ? Math.round(n) : null, discount_fixed: mode === 'fixed' ? Math.round(n) : null,
      starts_on: startsOn, ends_on: endsOn, max_uses: maxUses ? Math.max(1, Math.round(Number(maxUses))) : null,
      is_active: initial?.is_active ?? true,
    };
    try {
      const src = admin ? api.promotions.admin : api.promotions.business;
      const p = initial ? await src.update(initial.id, body) : await src.create({ ...body, notify_clients: notify });
      onSaved(p, !initial);
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} wide title={t(initial ? 'promo.edit' : 'promo.new')} footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="dark" onClick={save} loading={busy}>{t('common.save')}</Button></>}>
      <div className={s.form}>
        <Input label={t('promo.f.title')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={t('promo.f.titlePh')} />
        <Textarea label={t('promo.f.description')} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={600} rows={2} />
        <div className={s.row}>
          <div>
            <span className={s.label}>{t('promo.f.discount')}</span>
            <Tabs aria-label={t('promo.f.discount')} value={mode} onChange={setMode} items={[{ value: 'pct', label: '%' }, { value: 'fixed', label: '₸' }]} />
          </div>
          <Input label={mode === 'pct' ? t('promo.f.pct') : t('promo.f.fixed')} type="number" inputMode="numeric" min={1} max={mode === 'pct' ? 90 : undefined} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Input label={t('promo.f.maxUses')} type="number" inputMode="numeric" min={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} hint={t('promo.f.maxUsesHint')} />
        </div>
        <div className={s.row}>
          <Input label={t('promo.f.from')} type="date" value={startsOn} min={initial ? undefined : today} onChange={(e) => setStartsOn(e.target.value)} />
          <Input label={t('promo.f.to')} type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} />
        </div>
        <fieldset className={s.services}>
          <legend>{t('promo.f.weekdays')}</legend>
          <p className="muted">{t('promo.f.weekdaysHint')}</p>
          <div className={s.chips}>
            {[1, 2, 3, 4, 5, 6, 7].map((w) => (
              <label key={w} className={s.chip}>
                <input type="checkbox" checked={days.includes(w)} onChange={(e) => setDays(e.target.checked ? [...days, w].sort() : days.filter((x) => x !== w))} />
                <span>{t(`wd.long.${w}` as TKey)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {admin ? <p className="muted">{t('promo.f.platformScope')}</p> : (
          <fieldset className={s.services}>
            <legend>{t('promo.f.services')}</legend>
            <p className="muted">{t('promo.f.servicesHint')}</p>
            <div className={s.chips}>
              {active.map((x) => (
                <label key={x.id} className={s.chip}>
                  <input type="checkbox" checked={ids.includes(x.id)} onChange={(e) => setIds(e.target.checked ? [...ids, x.id] : ids.filter((i) => i !== x.id))} />
                  <span>{l(x.name)} · {formatPrice(x.price)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {!initial && <Switch checked={notify} onChange={setNotify} label={t(admin ? 'promo.f.notifyAll' : 'promo.f.notify')} />}
        {err && <InlineError>{err}</InlineError>}
      </div>
    </Modal>
  );
}

export default function PromotionsPage() {
  return <PromotionsManager />;
}
