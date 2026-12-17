import { localize as l } from '@/lib/locale';
import { api } from '@/api';
import { useT } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Avatar, Badge, EmptyState, ErrorState, Modal, Skeleton } from '@/components/ui';
import { formatPrice, formatSlot } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import { StatusBadge } from './shared';
import s from './dash.module.css';

/** История клиента: сколько раз был, на что тратит, какие услуги любит, все записи */
export function ClientHistoryModal({ phone, onClose }: { phone: string | null; onClose: () => void }) {
  const { t } = useT();
  const res = useAsync(() => (phone ? api.business.clientHistory(phone) : Promise.resolve(null)), [phone]);
  const h = res.data;
  return (
    <Modal open={!!phone} onClose={onClose} title={h ? h.name : t('dash.hist.title')} wide>
      {res.error ? (
        <ErrorState message={res.error.detail} onRetry={res.reload} />
      ) : !h ? (
        <Skeleton h={320} r={16} />
      ) : (
        <div className={s.hist}>
          <div className={s.who}>
            <Avatar name={h.name} size={44} />
            <div><b>{h.name}</b><small><a href={`tel:${h.phone}`}>{displayPhone(h.phone)}</a></small></div>
          </div>
          <dl className={s.kpis}>
            <div><dt>{t('dash.clients.visits')}</dt><dd>{h.visits}</dd></div>
            <div><dt>{t('dash.clients.spent')}</dt><dd>{formatPrice(h.total_spent)}</dd></div>
            <div><dt>{t('dash.hist.avg')}</dt><dd>{h.avg_check ? formatPrice(h.avg_check) : '—'}</dd></div>
            <div><dt>{t('dash.hist.missed')}</dt><dd>{h.no_shows} / {h.cancelled}</dd></div>
          </dl>
          <p className="muted" style={{ fontSize: 14 }}>
            {h.first_visit_at && t('dash.hist.since', { date: formatSlot(h.first_visit_at, t) })}
            {h.next_visit_at && <> · {t('dash.clients.next')}: {formatSlot(h.next_visit_at, t)}</>}
          </p>
          {h.favorite_services.length > 0 && (
            <div className={s.favs}>
              <b>{t('dash.hist.favorite')}</b>
              {h.favorite_services.map((f) => <Badge key={f.service_id} tone="accent">{l(f.name)} × {f.count}</Badge>)}
            </div>
          )}
          {h.bookings.length === 0 ? <EmptyState icon="list" title={t('dash.emptyBookings')} /> : (
            <ul className={s.histList}>
              {h.bookings.map((b) => (
                <li key={b.id}>
                  <span className={s.histDate}>{formatSlot(b.starts_at, t)}</span>
                  <span className={s.histSvc}>{l(b.service.name)} · {b.master.name}{b.cancel_reason ? <small> — «{b.cancel_reason}»</small> : null}</span>
                  <span className={s.histPrice}>{formatPrice(b.price)}</span>
                  <StatusBadge b={b} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
