import { useMemo, useState } from 'react';
import { api } from '@/api';
import { useT } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Avatar, Badge, Button, EmptyState, ErrorState, Input, Skeleton, Switch, useToast } from '@/components/ui';
import { diffDays, parseIso, todayKey } from '@/lib/dates';
import { formatDate, formatPrice, formatSlot } from '@/lib/format';
import { displayPhone, phoneDigits } from '@/lib/phone';
import type { Client } from '@/types';
import s from './dash.module.css';

export default function Clients() {
  const { t } = useT();
  const toast = useToast();
  const res = useAsync(() => api.business.clients(), []);
  const [q, setQ] = useState('');
  const [lapsed, setLapsed] = useState(false);

  const items = useMemo(() => {
    let list = res.data?.items ?? [];
    if (lapsed) list = list.filter((c) => c.is_lapsed);
    const n = q.trim().toLowerCase();
    if (n) {
      const digits = n.replace(/\D/g, '');
      list = list.filter((c) => c.name.toLowerCase().includes(n) || (digits.length >= 3 && phoneDigits(c.phone).includes(digits)));
    }
    return list;
  }, [res.data, q, lapsed]);
  const lapsedCount = (res.data?.items ?? []).filter((c) => c.is_lapsed).length;
  const today = todayKey();

  const last = (c: Client) => {
    if (!c.last_visit_at) return '—';
    const d = parseIso(c.last_visit_at).date;
    return `${formatDate(d, t)} · ${t('dash.clients.daysAgo', { n: diffDays(today, d) })}`;
  };
  const invite = (c: Client) => toast.show(t('dash.clients.invited', { name: c.name }), 'success');

  return (
    <div>
      <div className={s.toolbar}>
        <div className={s.grow} style={{ minWidth: 220 }}>
          <Input label={t('dash.clients.search')} hideLabel icon="search" placeholder={t('dash.clients.search')} value={q} onChange={(e) => setQ(e.target.value)} type="search" />
        </div>
        <Switch checked={lapsed} onChange={setLapsed} label={t('dash.clients.lapsedOnly')} />
      </div>
      {res.data && <p className="muted" style={{ fontSize: 13.5, marginBottom: 12 }}>{t('dash.clients.total', { n: res.data.total, lapsed: lapsedCount })}</p>}

      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading ? <Skeleton h={420} r={18} /> : items.length === 0 ? (
        <EmptyState icon="users" title={t('dash.clients.empty')} />
      ) : (
        <>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">{t('dash.clients.name')}</th>
                  <th scope="col">{t('dash.clients.visits')}</th>
                  <th scope="col">{t('dash.clients.spent')}</th>
                  <th scope="col">{t('dash.clients.last')}</th>
                  <th scope="col">{t('dash.clients.next')}</th>
                  <th scope="col"><span className="sr-only">{t('dash.clients.invite')}</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.phone}>
                    <td>
                      <div className={s.who}>
                        <Avatar name={c.name} size={34} />
                        <div><b>{c.name}</b><small>{displayPhone(c.phone)}</small></div>
                      </div>
                    </td>
                    <td>{c.visits}{c.no_shows > 0 && <> · <Badge tone="danger">{t('dash.clients.noShows', { n: c.no_shows })}</Badge></>}</td>
                    <td>{formatPrice(c.total_spent)}</td>
                    <td>{last(c)} {c.is_lapsed && <Badge tone="warning" dot>{t('dash.clients.lapsed')}</Badge>}</td>
                    <td>{c.next_visit_at ? formatSlot(c.next_visit_at, t) : '—'}</td>
                    <td>{c.is_lapsed && <Button size="sm" variant="secondary" onClick={() => invite(c)}>{t('dash.clients.invite')}</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={s.ccards}>
            {items.map((c) => (
              <li key={c.phone} className={s.ccard}>
                <div className={s.who}>
                  <Avatar name={c.name} size={38} />
                  <div style={{ flex: 1, minWidth: 0 }}><b>{c.name}</b><small>{displayPhone(c.phone)}</small></div>
                  {c.is_lapsed && <Badge tone="warning" dot>{t('dash.clients.lapsed')}</Badge>}
                </div>
                <div className={s.meta}>
                  <span>{t('dash.clients.visits')}: {c.visits}</span>
                  <span>{t('dash.clients.spent')}: {formatPrice(c.total_spent)}</span>
                  <span>{t('dash.clients.last')}: {last(c)}</span>
                  {c.next_visit_at && <span>{t('dash.clients.next')}: {formatSlot(c.next_visit_at, t)}</span>}
                </div>
                {c.is_lapsed && <Button size="sm" variant="secondary" onClick={() => invite(c)}>{t('dash.clients.invite')}</Button>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
