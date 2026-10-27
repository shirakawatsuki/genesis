import type { Lang } from '@/types';
import { detectLang } from './lang';
import { tidy } from './texts';
import type { Role } from './engine';

/**
 * Ответы через Claude, если артефакт может к нему обращаться (capability `sample`).
 * Claude получает правила общения, роль, язык и ТОЛЬКО найденные сайтом факты (черновик + карточки),
 * и лишь формулирует ответ. Любая ошибка — молча остаётся шаблонный ответ.
 */
type SampleFn = ((input: string | Array<{ role: 'user' | 'assistant'; content: string }>, opts?: Record<string, unknown>) => Promise<{ text: string }>) | null;

let samplePromise: Promise<SampleFn> | null = null;
let disabled = false;

export function getSample(): Promise<SampleFn> {
  if (disabled) return Promise.resolve(null);
  if (!samplePromise) {
    const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
    samplePromise = c?.use ? (c.use('sample') as Promise<SampleFn>).catch(() => null) : Promise.resolve(null);
  }
  return samplePromise;
}

const LANG_NAME: Record<Lang, string> = { ru: 'Russian', kk: 'Kazakh', en: 'English' };

const RULES = `You are "Genesis assistant", the AI helper of Genesis — a booking platform for beauty salons and private specialists in Almaty and Astana (Kazakhstan).
Rules you must always follow:
1. Reply ONLY in the target language given below (Russian, Kazakh or English). Kazakh: polite «Сіз». Russian: polite «вы». English: polite and warm.
2. Always polite and friendly, never familiar, no slang, no rudeness — even if the user is rude. Thank the user for choosing Genesis when it fits; apologise if nothing was found.
3. Perfect grammar: every sentence starts with a capital letter and ends with punctuation. Prices like "5 000 ₸". Dates and times clearly ("завтра в 18:30").
4. Short: 1–3 sentences. At most one emoji, only if appropriate (usually none).
5. Truth only: mention ONLY salons, specialists, services, prices and times that appear in DRAFT or FACTS. Never invent anything. Do not add new offers, discounts or promises.
6. Never ask for card numbers, CVV, passwords or SMS codes. Payment happens only on the site's prepayment screen.
7. Only beauty services, bookings and salon work. Off-topic: politely say you help with bookings and beauty.
8. Health questions (allergy, rash, contraindications): no diagnosis, advise a doctor or dermatologist.
9. If DRAFT asks for confirmation ("Подтверждаете?" / "Растайсыз ба?" / "Shall I confirm?"), keep that question at the end — the user will press the button.
10. Do not mention buttons by name unless DRAFT does; cards and buttons are shown under your text automatically.
Output: only the reply text, nothing else.`;

export async function polish(opts: { draft: string; facts: string; userText: string; lang: Lang; role: Role; history: Array<{ from: 'user' | 'agent'; text: string }> }): Promise<string> {
  const sample = await getSample();
  if (!sample) return opts.draft;
  const recent = opts.history.slice(-6).map((m) => `${m.from === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n');
  const prompt = `${RULES}

Role: ${opts.role === 'master' ? 'assistant for a salon owner / specialist in the business dashboard' : 'concierge for a client'}.
Target language: ${LANG_NAME[opts.lang]}.

Recent conversation:
${recent || '(none)'}

User's new message: ${opts.userText || '(pressed a button)'}

DRAFT (correct facts, already follows the rules — rewrite it naturally, keep every fact, name, price and time exactly):
${opts.draft}

FACTS:
${opts.facts || '(none)'}`;
  try {
    const { text } = await sample(prompt, { modelTier: 'quick', cache: false });
    const out = tidy(text.replace(/^["«]|["»]$/g, ''));
    // подстраховка: тот же язык, разумная длина, никаких просьб о карте
    if (!out || out.length > 600 || /cvv|cvc|номер карты|card number/i.test(out)) return opts.draft;
    if (detectLang(out, opts.lang) !== opts.lang) return opts.draft;
    return out;
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared' || code === 'capability_disabled' || code === 'capability_removed') disabled = true;
    return opts.draft;
  }
}
