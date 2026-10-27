import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useT } from '@/i18n';
import { useCity } from '@/hooks/useCity';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { Icon, PhotoBox, useToast } from '@/components/ui';
import { compressImage } from '@/lib/image';
import { storage } from '@/lib/storage';
import { cx } from '@/lib/cx';
import { factsFor, fromServer, MASTER_QUICK, respondAction, respondText, type ChatAction, type ChatButton, type ChatMsg, type Reply, type Role } from '@/agent/engine';
import { serverChat } from '@/api/remote/agent';
import { pageChat } from '@/agent/pageAgent';
import { polish } from '@/agent/llm';
import { at } from '@/agent/texts';
import type { Lang } from '@/types';
import s from './AgentChat.module.css';

const KEY = (role: Role) => `agent_${role}`;
const MAX = 60;

/** Быстрые подсказки над полем ввода (на языке интерфейса) */
function quick(role: Role, lang: Lang): ChatButton[] {
  if (role === 'master') return MASTER_QUICK(lang);
  const L = (ru: string, kk: string, en: string) => ({ ru, kk, en })[lang];
  return [
    { label: L('Записаться на маникюр', 'Маникюрге жазылу', 'Book a manicure'), action: { t: 'send', text: L('Хочу записаться на маникюр', 'Маникюрге жазылғым келеді', 'I would like to book a manicure') } },
    { label: L('Подбери по фото', 'Фото бойынша таңда', 'Match by photo'), action: { t: 'attach' } },
    { label: L('Перенести запись', 'Жазылуды ауыстыру', 'Move my booking'), action: { t: 'send', text: L('Перенести запись', 'Жазылуды ауыстырғым келеді', 'I need to reschedule my booking') } },
    { label: L('Что есть свободного сегодня?', 'Бүгін не бос?', "What's free today?"), action: { t: 'send', text: L('Что есть свободного сегодня?', 'Бүгін бос уақыт бар ма?', 'What is available today?') } },
  ];
}

interface Props {
  role: Role;
  /** floating — окно поверх страницы (клиент), embedded — блок в кабинете (мастер) */
  variant: 'floating' | 'embedded';
  onClose?: () => void;
}

export function AgentChat({ role, variant, onClose }: Props) {
  const { t, lang: uiLang } = useT();
  const { city } = useCity();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isMobile = useIsMobile();
  const [messages, setMessages] = useState<ChatMsg[]>(() => storage.get<ChatMsg[]>(KEY(role), []) ?? []);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [vv, setVv] = useState<{ top: number; height: number } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pageSalonId = pathname.match(/\/salon\/([^/?#]+)/)?.[1] ?? null;
  const convLang: Lang = [...messages].reverse().find((m) => m.from === 'user')?.lang ?? uiLang;

  // история — между страницами и после перезагрузки
  useEffect(() => {
    storage.set(KEY(role), messages.slice(-MAX));
  }, [messages, role]);

  // последнее сообщение всегда видно
  useLayoutEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, typing, vv?.height]);

  // клавиатура на телефоне: окно подстраивается под visualViewport, поле ввода над клавиатурой
  useEffect(() => {
    if (variant !== 'floating' || !isMobile || !window.visualViewport) return;
    const v = window.visualViewport;
    const on = () => setVv({ top: v.offsetTop, height: v.height });
    on();
    v.addEventListener('resize', on);
    v.addEventListener('scroll', on);
    return () => {
      v.removeEventListener('resize', on);
      v.removeEventListener('scroll', on);
    };
  }, [variant, isMobile]);

  const ctx = useCallback(
    (lang: Lang) => ({ role, lang, city, first: !messages.some((m) => m.from === 'agent'), pageSalonId, recentSalonIds: [...messages].reverse().find((m) => m.salonIds?.length)?.salonIds }),
    [role, city, messages, pageSalonId],
  );

  const deliver = async (reply: Reply | null, userText: string, history: ChatMsg[], fromClaude = false) => {
    if (!reply) return;
    // ответ серверного Claude уже написан по правилам — второй раз не переписываем
    const textOut = fromClaude ? reply.msg.text : await polish({ draft: reply.draft, facts: factsFor(reply), userText, lang: reply.msg.lang, role, history });
    setMessages((m) => [...m, { ...reply.msg, text: textOut }]);
    if (reply.navigate) {
      navigate(reply.navigate);
      if (variant === 'floating' && isMobile) onClose?.();
    }
  };

  const send = async (raw: string, image?: string) => {
    const value = raw.trim();
    if ((!value && !image) || typing) return;
    const lang = value ? (await import('@/agent/lang')).detectLang(value, convLang) : convLang;
    const userMsg: ChatMsg = { id: crypto.randomUUID?.() ?? String(Date.now()), from: 'user', text: value, lang, image };
    const history = [...messages, userMsg];
    setMessages(history);
    setText('');
    setTyping(true);
    try {
      // сначала Claude с инструментами; фото и недоступный Claude — сценарии сайта
      if (!image) {
        const turns = history.filter((m) => m.text).slice(-20).map((m) => ({ role: m.from === 'user' ? ('user' as const) : ('assistant' as const), content: m.text }));
        // с бэкендом — помощник на сервере; в артефакте Claude — помощник с функциями страницы
        const answer = (await serverChat({ messages: turns, role, city, lang })) ?? (await pageChat(turns, { role, city, lang }));
        const reply = answer && fromServer(answer, ctx(lang), lang);
        if (reply) return await deliver(reply, value, history, true);
      }
      await deliver(await respondText(value, ctx(lang), image), value, history);
    } catch {
      setMessages((m) => [...m, { id: String(Date.now()), from: 'agent', text: at(lang, 'unknown'), lang }]);
    } finally {
      setTyping(false);
    }
  };

  const act = async (a: ChatAction) => {
    if (typing) return;
    if (a.t === 'send') return send(a.text);
    if (a.t === 'attach') return fileRef.current?.click();
    if (a.t === 'link') {
      window.open(a.href, '_blank', 'noopener');
      return;
    }
    if (a.t === 'navigate') {
      navigate(a.href);
      if (variant === 'floating' && isMobile) onClose?.();
      return;
    }
    if (a.t === 'copy') {
      try {
        await navigator.clipboard.writeText(a.text);
        toast.show(t('agent.copied'), 'success');
      } catch {
        toast.show(t('agent.copyFailed'), 'error');
      }
      return;
    }
    setTyping(true);
    try {
      await deliver(await respondAction(a, ctx(convLang)), '', messages);
    } finally {
      setTyping(false);
    }
  };

  const onFile = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    try {
      // для анализа хватает небольшого снимка; он же хранится в истории как превью
      send(text, await compressImage(f, 360, 0.65));
    } catch {
      toast.show(t('photo.badFile'), 'error');
    }
  };

  const reset = () => {
    setMessages([]);
    storage.set(KEY(role), []);
  };

  const lastSalon = [...messages].reverse().find((m) => m.salonId)?.salonId ?? pageSalonId;
  const greeting = role === 'master' ? at(uiLang, 'mGreet') : at(uiLang, 'greet');
  const style = variant === 'floating' && isMobile && vv ? { top: vv.top, height: vv.height } : undefined;

  return (
    <section className={cx(s.chat, variant === 'floating' ? s.floating : s.embedded)} style={style} role={variant === 'floating' ? 'dialog' : 'region'} aria-label={t('agent.title')} aria-modal={variant === 'floating' && isMobile ? true : undefined}>
      <header className={s.head}>
        {variant === 'floating' && isMobile && (
          <button type="button" className={s.back} onClick={onClose} aria-label={t('common.back')}>
            <Icon name="chevronLeft" size={20} />
            <span>{t('common.back')}</span>
          </button>
        )}
        <span className={s.avatar} aria-hidden="true"><Icon name="sparkles" size={18} /></span>
        <div className={s.title}>
          <b>{t('agent.title')}</b>
          <span>{role === 'master' ? t('agent.subMaster') : t('agent.subClient')}</span>
        </div>
        <button type="button" className={s.headBtn} onClick={() => act({ t: 'contact', salonId: lastSalon })} aria-label={t('agent.contact')} title={t('agent.contact')}>
          <Icon name="phone" size={18} />
        </button>
        <button type="button" className={s.headBtn} onClick={reset} aria-label={t('agent.newChat')} title={t('agent.newChat')}>
          <Icon name="refresh" size={18} />
        </button>
        {variant === 'floating' && !isMobile && (
          <button type="button" className={s.headBtn} onClick={onClose} aria-label={t('common.close')}>
            <Icon name="x" size={18} />
          </button>
        )}
      </header>

      <div ref={listRef} className={s.list} aria-live="polite">
        {messages.length === 0 && (
          <div className={cx(s.msg, s.agent)}>
            <p>{greeting}</p>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={cx(s.msg, m.from === 'user' ? s.user : s.agent)} lang={m.lang}>
            {m.image && <img src={m.image} alt={t('photo.preview')} className={s.msgImg} />}
            {m.text && <p>{m.text}</p>}
            {m.cards && m.cards.length > 0 && (
              <ul className={s.cards}>
                {m.cards.map((c) => (
                  <li key={c.id} className={s.card}>
                    <div className={s.cardImg}>
                      <PhotoBox name={c.title} height="100%" cover={c.cover} />
                    </div>
                    <div className={s.cardBody}>
                      <b>{c.title}</b>
                      <span>{c.sub}</span>
                      <span className={s.cardMeta}>
                        {c.rating ? <>★ {c.rating.toFixed(1)}</> : null}
                        {c.meta ? <> · {c.meta}</> : null}
                        {c.match ? <> · {t('photo.match', { n: c.match })}</> : null}
                      </span>
                      <span className={s.cardRow}>
                        {c.when && <span className={s.when}>{c.when}</span>}
                        {c.price && <b className={s.price}>{c.price}</b>}
                      </span>
                      {c.action && (
                        <button type="button" className={s.cardBtn} onClick={() => act(c.action!.action)} disabled={typing}>
                          {c.action.label}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {m.buttons && m.buttons.length > 0 && (
              <div className={s.buttons}>
                {m.buttons.map((b, i) => (
                  <button key={i} type="button" className={cx(s.btn, b.primary && s.primary)} onClick={() => act(b.action)} disabled={typing}>
                    {b.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {typing && (
          <div className={cx(s.msg, s.agent, s.typing)} role="status" aria-label={t('agent.typing')}>
            <span /><span /><span />
          </div>
        )}
      </div>

      <div className={s.quick} role="group" aria-label={t('agent.suggestions')}>
        {quick(role, uiLang).map((q, i) => (
          <button key={i} type="button" onClick={() => act(q.action)} disabled={typing}>{q.label}</button>
        ))}
      </div>

      <form className={s.input} onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { onFile(e.target.files); e.target.value = ''; }} />
        <button type="button" className={s.attach} onClick={() => fileRef.current?.click()} aria-label={t('agent.attach')}>
          <Icon name="plus" size={20} />
        </button>
        <label className="sr-only" htmlFor={`agent-${role}`}>{t('agent.placeholder')}</label>
        <textarea
          ref={inputRef}
          id={`agent-${role}`}
          rows={1}
          value={text}
          placeholder={t('agent.placeholder')}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
          maxLength={800}
        />
        <button type="submit" className={s.sendBtn} disabled={!text.trim() || typing} aria-label={t('agent.send')}>
          <Icon name="arrowRight" size={20} />
        </button>
      </form>
    </section>
  );
}

export default AgentChat;
