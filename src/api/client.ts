/**
 * Базовые утилиты api-слоя.
 * VITE_USE_MOCKS=false + VITE_API_URL — данные с Python-бэкенда (backend/, реализации в src/api/remote/),
 * иначе — моки с искусственной задержкой (артефакт и демо-файл работают без сервера).
 */
import type { ApiError } from '@/types';
import { apiMessage } from './messages';
import { currentLang } from '@/lib/locale';
import { storage } from '@/lib/storage';

export const API_URL: string = import.meta.env?.VITE_API_URL ?? 'http://localhost:8000';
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

/** Токен входа (POST /auth/verify) — уходит в заголовке Authorization */
const TOKEN_KEY = 'auth_token';
export const authToken = {
  get: (): string | null => storage.get<string>(TOKEN_KEY) ?? null,
  set: (t: string | null) => (t ? storage.set(TOKEN_KEY, t) : storage.remove(TOKEN_KEY)),
};

/** HTTP-клиент к бэкенду. Ошибки — HttpError с detail на языке интерфейса. */
export async function http<T>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, opts: { query?: Query; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  // адрес API может быть относительным (/api — сайт и сервер по одному адресу)
  const url = new URL(API_URL.replace(/\/$/, '') + path, window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        'Accept-Language': currentLang(),
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken.get() ? { Authorization: `Bearer ${authToken.get()}` } : {}),
        ...opts.headers,
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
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
    // сессия истекла — забываем токен, экран попросит войти заново
    if (res.status === 401) authToken.set(null);
    throw new HttpError(res.status, apiMessage(detail));
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export function paginate<T>(items: T[], offset = 0, limit = 50) {
  return { items: items.slice(offset, offset + limit), total: items.length };
}
