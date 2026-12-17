import { useState } from 'react';
import { currentLang, localize as l } from '@/lib/locale';
import { api, toApiError } from '@/api';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Badge, Button, Chip, ErrorState, Icon, InlineError, Input, Modal, Select, Skeleton, Switch, Textarea, useToast } from '@/components/ui';
import { formatDuration, formatPrice } from '@/lib/format';
import { CategoryIcon } from '@/components/icons';
import type { Category, LocalizedText, Service } from '@/types';
import { useDash } from './context';
import { PrepayPolicyCard } from './PrepayPolicyCard';
import { SalonPhotosCard } from './SalonPhotosCard';
import s from './dash.module.css';
import { cx } from '@/lib/cx';

type Draft = { name: string; category: Category; description: string; price: string; duration_min: string; prepay_override: string; master_ids: string[] };

export default function Services() {
  const { t } = useT();
  const toast = useToast();
  const { masters, salon, kind } = useDash();
  // мастер салона видит свои услуги и цены, а меняет их владелец салона
  const readOnly = kind === 'staff';
  const res = useAsync(() => api.business.services(), []);
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const open = (svc: Service | 'new') => {
    setEditing(svc);
    setErr(null);
    setDraft(
      svc === 'new'
        ? { name: '', category: 'nails', description: '', price: '', duration_min: '60', prepay_override: '', master_ids: [masters[0]?.id].filter(Boolean) as string[] }
        : { name: l(svc.name), category: svc.category, description: l(svc.description), price: String(svc.price), duration_min: String(svc.duration_min), prepay_override: svc.prepay_override != null ? String(svc.prepay_override) : '', master_ids: svc.master_ids },
    );
  };

  const save = async () => {
    if (!draft || !editing) return;
    setSaving(true);
    setErr(null);
    const lang = currentLang();
    // редактируется текст на текущем языке; для новой услуги он копируется во все языки
    const text = (v: string, prev?: LocalizedText): LocalizedText => (prev ? { ...prev, [lang]: v.trim() } : { ru: v.trim(), kk: v.trim(), en: v.trim() });
    const prev = editing === 'new' ? undefined : editing;
    const payload = { name: text(draft.name, prev?.name), category: draft.category, description: text(draft.description, prev?.description), price: Number(draft.price), duration_min: Number(draft.duration_min), prepay_override: draft.prepay_override === '' ? null : Number(draft.prepay_override), master_ids: draft.master_ids };
    try {
      if (editing === 'new') {
        const svc = await api.business.createService(payload);
        res.setData((d) => (d ? { items: [...d.items, svc], total: d.total + 1 } : d));
        toast.show(t('dash.svc.created'), 'success');
      } else {
        const svc = await api.business.updateService(editing.id, payload);
        res.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === svc.id ? svc : x)) } : d));
        toast.show(t('dash.svc.saved'), 'success');
      }
      setEditing(null);
    } catch (e) {
      setErr(toApiError(e).detail);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (svc: Service) => {
    try {
      const n = await api.business.updateService(svc.id, { is_active: !svc.is_active });
      res.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === n.id ? n : x)) } : d));
    } catch (e) {
      toast.show(toApiError(e).detail, 'error');
    }
  };

  return (
    <div>
      {readOnly ? (
        <p className={s.toolbar}><Icon name="info" size={16} /> {t('dash.svc.staffNote')}</p>
      ) : (
        <>
          <PrepayPolicyCard onSaved={res.reload} />
          {/* фото загружает салон; у частного мастера — портфолио (пока иллюстрации) */}
          {salon && <SalonPhotosCard theme={salon.categories[0]} />}
          <div className={s.toolbar}>
            <span className={s.grow} />
            <Button onClick={() => open('new')} leading={<Icon name="plus" size={18} />}>{t('dash.svc.add')}</Button>
          </div>
        </>
      )}
      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading ? (
        <div className={s.rows}>{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={72} r={12} />)}</div>
      ) : (
        <ul className={s.rows}>
          {res.data!.items.map((svc) => (
            <li key={svc.id} className={cx(s.svcRow, !svc.is_active && s.inactive)}>
              <div>
                <h3>{l(svc.name)} {!svc.is_active && <Badge>{t('dash.svc.hidden')}</Badge>}</h3>
                <div className={s.svcMeta}>
                  <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><CategoryIcon category={svc.category} size={15} />{t(`cat.${svc.category}` as TKey)}</span>
                  <span><Icon name="clock" size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> {formatDuration(svc.duration_min, t)}</span>
                  {svc.prepay_amount > 0 && <Badge tone="accent">{t('salon.prepay', { amount: formatPrice(svc.prepay_amount) })}</Badge>}
                  <span>{svc.master_ids.map((id) => masters.find((m) => m.id === id)?.name.split(' ')[0]).filter(Boolean).join(', ')}</span>
                </div>
              </div>
              <div className={s.svcSide}>
                <b>{formatPrice(svc.price)}</b>
                {!readOnly && <Switch checked={svc.is_active} onChange={() => toggleActive(svc)} aria-label={`${t('dash.svc.active')}: ${l(svc.name)}`} />}
                {!readOnly && <Button size="sm" variant="secondary" onClick={() => open(svc)} leading={<Icon name="edit" size={15} />}>{t('common.edit')}</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('dash.svc.add') : t('dash.svc.edit')}
        footer={<><Button variant="ghost" onClick={() => setEditing(null)}>{t('common.cancel')}</Button><Button variant="dark" onClick={save} loading={saving}>{t('common.save')}</Button></>}
      >
        {draft && (
          <form className={s.form} onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
            <Input className={s.full} label={t('dash.svc.name')} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} data-autofocus />
            <Select label={t('dash.svc.category')} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as Category })}>
              {api.meta.categories().map((c) => <option key={c.id} value={c.id}>{t(`cat.${c.id}` as TKey)}</option>)}
            </Select>
            <Input label={t('dash.svc.price')} inputMode="numeric" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/\D/g, '') })} />
            <Select label={t('dash.svc.duration')} value={draft.duration_min} onChange={(e) => setDraft({ ...draft, duration_min: e.target.value })}>
              {[15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240].map((m) => <option key={m} value={m}>{formatDuration(m, t)}</option>)}
            </Select>
            <Input label={t('dash.svc.prepay')} hint={t('dash.svc.prepayHint')} inputMode="numeric" value={draft.prepay_override} onChange={(e) => setDraft({ ...draft, prepay_override: e.target.value.replace(/\D/g, '') })} />
            <Textarea className={s.full} label={t('dash.svc.description')} rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            <div className={s.full} role="group" aria-labelledby="svc-masters">
              <span className={s.legendLbl} id="svc-masters">{t('dash.svc.masters')}</span>
              <div className={s.chips}>
                {masters.map((m) => {
                  const on = draft.master_ids.includes(m.id);
                  return <Chip key={m.id} selected={on} onClick={() => setDraft({ ...draft, master_ids: on ? draft.master_ids.filter((x) => x !== m.id) : [...draft.master_ids, m.id] })}>{m.name}</Chip>;
                })}
              </div>
            </div>
            {err && <div className={s.full}><InlineError>{err}</InlineError></div>}
            <button type="submit" hidden />
          </form>
        )}
      </Modal>
    </div>
  );
}
