import { api } from '@/api';
import { localize as l } from '@/lib/locale';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/hooks/useAsync';
import { Badge, Button, ErrorState, Icon, Skeleton, useToast } from '@/components/ui';
import { formatPrice } from '@/lib/format';
import s from './dash.module.css';
import { cx } from '@/lib/cx';
import { AgentChat } from '@/components/agent/AgentChat';

/** ИИ-помощник мастера (рабочий чат) и ниже — макет ленты ИИ-администратора в мессенджерах (статичные примеры). */
export default function AiAdmin() {
  const { t } = useT();
  const toast = useToast();
  const res = useAsync(() => api.business.aiFeed(), []);

  return (
    <div>
      <div className={s.agentWrap}>
        <AgentChat role="master" variant="embedded" />
        <p className={s.agentNote}><Icon name="shield" size={15} /> {t('agent.aiNote')}</p>
      </div>
      <div className={`${s.aiHero} on-dark`}>
        <h2><Icon name="sparkles" size={28} /> {t('dash.ai.title')} <Badge tone="gradient">{t('dash.ai.soon')}</Badge> <Badge tone="glass">{t('common.demo')}</Badge></h2>
        <p>{t('dash.ai.text')}</p>
        <Button variant="glass" onClick={() => toast.show(t('dash.ai.notified'), 'success')} leading={<Icon name="bell" size={18} />}>{t('dash.ai.notify')}</Button>
      </div>

      {res.error ? <ErrorState message={res.error.detail} onRetry={res.reload} /> : res.loading || !res.data ? <Skeleton h={420} r={18} /> : (
        <div className={s.aiGrid} aria-disabled="true">
          <section aria-labelledby="ai-d">
            <h3 className={s.sectionTitle} id="ai-d">{t('dash.ai.dialogs')}</h3>
            {res.data.dialogs.map((d) => (
              <article key={d.id} className={s.chat} aria-label={`${d.client}, ${d.channel}`}>
                <div className={s.chatHead}>
                  <span><Icon name="message" size={15} style={{ display: 'inline', verticalAlign: '-3px' }} /> {d.client} · {d.channel === 'whatsapp' ? 'WhatsApp' : 'Instagram'}</span>
                  <Badge tone={d.outcome === 'booked' ? 'success' : d.outcome === 'waitlist' ? 'gradient' : 'accent'}>{t(`dash.ai.outcome.${d.outcome}` as TKey)}</Badge>
                </div>
                {d.messages.map((m, i) => (
                  <p key={i} className={cx(s.msg, s[m.from])} data-who={m.from === 'assistant' ? t('dash.ai.assistant') : undefined}>
                    {l(m.text)}
                    <time>{m.time}</time>
                  </p>
                ))}
              </article>
            ))}
          </section>
          <div>
            <section aria-labelledby="ai-r" style={{ marginBottom: 18 }}>
              <h3 className={s.sectionTitle} id="ai-r">{t('dash.ai.reminders')}</h3>
              <ul className={s.mini}>
                {res.data.reminders.map((r, i) => (
                  <li key={i} className={s.miniRow}>
                    <div><b>{r.client}</b><Badge tone={r.status === 'confirmed' ? 'success' : r.status === 'no_reply' ? 'warning' : 'accent'} dot>{t(`dash.ai.rem.${r.status}` as TKey)}</Badge></div>
                    <span>{l(r.service)} · {l(r.when)}</span>
                    <small>{t('dash.ai.sent', { when: l(r.sent) })}</small>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="ai-w">
              <h3 className={s.sectionTitle} id="ai-w">{t('dash.ai.waitlist')}</h3>
              <ul className={s.mini}>
                {res.data.waitlist.map((w, i) => (
                  <li key={i} className={s.miniRow}>
                    <div><b>{l(w.slot)}</b><b style={{ color: 'var(--success)' }}>+{formatPrice(w.revenue)}</b></div>
                    <span>{l(w.from)} → {w.filled_by}</span>
                    <small>{t('dash.ai.filled', { n: w.minutes })}</small>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
