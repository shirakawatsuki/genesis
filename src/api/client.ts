/**
 * Базовые утилиты api-слоя.
 * Сейчас все функции работают на моках с искусственной задержкой.
 * При подключении FastAPI достаточно заменить реализации в src/api/*.ts на вызовы http().
 */
import type { ApiError } from '@/types';
import { apiMessage } from './messages';
import { currentLang } from '@/lib/locale';

export const API_URL: string = import.meta.env?.VITE_API_URL ?? 'http://localhost:8000/api/v1';
export const USE_MOCKS: boolean = (import.meta.env?.VITE_USE_MOCKS ?? 'true') !== 'false';

/** Ошибка в формате FastAPI: { detail: string } + HTTP-статус */
export class HttpError extends Error implements ApiError {
  detail: string;
  status: number;
  constructor(status: number, detail: string) {
    super(detail);
    this.detail = detail;
    this.status = status;
  }
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof HttpError) return { detail: e.detail, status: e.status };
  if (e && typeof e === 'object' && 'detail' in e && typeof (e as ApiError).detail === 'string') return { detail: (e as ApiError).detail };
  if (e instanceof Error) return { detail: e.message };
  return { detail: apiMessage('Неизвестная ошибка') };
}

/** Искусственная задержка, чтобы были видны скелетоны */
export function delay<T>(value: T, ms = 220 + Math.random() * 280): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

export function fail(status: number, detail: string): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new HttpError(status, apiMessage(detail))), 250));
}

type Query = Record<string, string | number | boolean | undefined | null>;

/** Будущий HTTP-клиент к бэкенду. Пока не используется (USE_MOCKS = true). */
export async function http<T>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, opts: { query?: Query; body?: unknown } = {}): Promise<T> {
  const url = new URL(API_URL.replace(/\/$/, '') + path);
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { 'Accept-Language': currentLang(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new HttpError(0, apiMessage('Нет соединения с сервером'));
  }
  if (!res.ok) {
    let detail = `Ошибка ${res.status}`;
    try {
      const j = await res.json();
      if (typeof j.detail === 'string') detail = j.detail;
      else if (Array.isArray(j.detail)) detail = j.detail.map((d: { msg: string }) => d.msg).join('; ');
    } catch {
      /* not json */
    }
    throw new HttpError(res.status, detail);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export function paginate<T>(items: T[], offset = 0, limit = 50) {
  return { items: items.slice(offset, offset + limit), total: items.length };
}
