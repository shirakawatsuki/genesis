import type { City, Lang, LocalizedText } from '@/types';
import { http, HttpError, USE_MOCKS } from '../client';

/** Вариант окна из find_slots на сервере */
export interface ServerOption {
  service_id: string;
  master_id: string;
  starts_at: string;
  service: LocalizedText;
  category: string;
  price: number;
  prepay: number;
  master: string;
  salon: string | null;
  salon_id: string | null;
  district: string | null;
  rating: number;
}

/** Подготовленное действие — человек подтверждает кнопкой, сайт вызывает обычный API */
export type ServerProposal =
  | ({ kind: 'booking' } & ServerOption)
  | { kind: 'reschedule'; booking_id: string; new_starts_at: string; service: LocalizedText; master: string }
  | { kind: 'cancel'; booking_id: string; deposit_refunded: boolean; service: LocalizedText; master: string; starts_at: string }
  | { kind: 'hot_slot'; master_id: string; service_id: string; starts_at: string; discount_pct: number; hot_price: number }
  | { kind: 'remind'; phones: string[]; count: number };

export interface ServerReply {
  text: string;
  options: ServerOption[];
  proposal: ServerProposal | null;
  tools_used: string[];
  refused: boolean;
}

// 503 — на сервере нет ключа Claude: до перезагрузки страницы работаем на сценариях сайта
let unavailable = USE_MOCKS;

/** POST /agent/chat. null — серверный помощник недоступен, нужно ответить сценарием */
export async function serverChat(body: { messages: Array<{ role: 'user' | 'assistant'; content: string }>; role: 'client' | 'master'; city: City; lang: Lang }): Promise<ServerReply | null> {
  if (unavailable) return null;
  try {
    return await http<ServerReply>('POST', '/agent/chat', { body });
  } catch (e) {
    if (e instanceof HttpError && (e.status === 503 || e.status === 0)) unavailable = true;
    return null;
  }
}
