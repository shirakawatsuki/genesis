import { http, USE_MOCKS } from '../client';
import type { LocalizedText } from '@/types';

/** Аналитика считается только на сервере по реальным записям; в демо без сервера её нет. */
export type AnalyticsScope = { scope?: 'workspace' | 'platform'; city?: string };
type Period = { from?: string; to?: string };

export interface Evidence { key: string; value: number | string | null; fmt: 'int' | 'num' | 'pct' | 'money' | 'date' | 'weekday' | 'text'; note?: number }
export interface Recommendation {
  kind: string;
  priority: 1 | 2 | 3;
  action: 'promotion' | 'schedule' | 'prepay' | 'clients' | 'services' | null;
  params: Record<string, unknown>;
  evidence: Evidence[];
}

export interface FinanceTotals { revenue: number; expected: number; bookings: number; completed: number; cancelled: number; no_show: number; avg_check: number; discounts: number; prepay_kept: number }
export interface Finance {
  period: { from: string; to: string; group: string };
  previous: { from: string; to: string };
  totals: FinanceTotals;
  previous_totals: FinanceTotals;
  change: Record<'revenue' | 'bookings' | 'completed' | 'avg_check' | 'no_show' | 'cancelled', number | null>;
  series: Array<{ key: string; revenue: number; expected: number; bookings: number; completed: number; avg_check: number }>;
  top_services: Array<{ service_id: string; name: LocalizedText; owner: string; category: string; count: number; revenue: number; share: number; avg_check: number }>;
  categories: Array<{ category: string; count: number; revenue: number; share: number }>;
  /** прошлый период начинается раньше первой записи — сравнение неполное */
  previous_partial: boolean;
}

export interface ClientsStats {
  clients: number; new: number; returning: number; returning_share: number; visits_per_client: number;
  avg_days_between_visits: number | null;
  frequency: Array<{ visits: string; clients: number }>;
  bookings: number; cancelled: number; cancel_rate: number; cancelled_by: Record<'client' | 'master' | 'system', number>;
  no_show: number; no_show_rate: number; lapsed: number; lapsed_spent: number;
  top_clients: Array<{ phone: string; name: string; visits: number; spent: number }>;
}

export interface MasterRow {
  master_id: string; name: string; rating: number; bookings: number; completed: number; cancelled: number; no_show: number;
  no_show_rate: number; revenue: number; avg_check: number; work_hours: number; booked_hours: number; free_hours: number;
  load: number; revenue_per_hour: number; busiest_weekday: number | null; by_weekday: Array<{ weekday: number; bookings: number }>;
}
export interface MastersStats { masters: MasterRow[]; load: number; free_hours: number }

export type DayKind = 'weekday' | 'weekend' | 'pre_holiday' | 'holiday';
export interface MonthDay { date: string; weekday: number; kind: DayKind; holiday: string | null; past: boolean; bookings: number; revenue: number; expected: number; load: number | null; forecast: number | null }
export interface MonthStats {
  month: string; basis: 'actual' | 'partial' | 'none'; days: MonthDay[];
  groups: Record<DayKind, { days: number; bookings_avg: number | null; revenue_avg: number | null; load_avg: number | null }>;
  history_profile: Partial<Record<DayKind, { days: number; bookings_avg: number | null }>>;
  holidays: Array<{ date: string; code: string }>;
  top_days: Array<{ date: string; revenue: number; bookings: number; kind: DayKind }>;
  totals: { revenue: number; expected: number; bookings: number };
  forecast_bookings: number | null;
  insights: Recommendation[];
}

export interface ForecastDay { date: string; weekday: number; kind: DayKind; booked: number; expected: number; low: number; high: number }
export interface Forecast {
  sufficient: boolean; history_days: number; history_bookings: number; required: { days: number; bookings: number };
  limitations: string[];
  method?: { trend_per_week: number; sigma_day: number; avg_check: number; completion: number; holiday_factor: number | null };
  next_week: { days: Array<Partial<ForecastDay> & { date: string; booked: number }>; booked: number; expected?: number; low?: number; high?: number };
  next_month?: { month: string; bookings: number; revenue: number; revenue_low: number; revenue_high: number; already_booked: number };
  master_load?: Array<{ master_id: string; name: string; work_hours: number; booked: number; expected: number }>;
  low_demand?: { weekdays: Array<{ weekday: number; expected: number; vs_avg: number | null }>; dates: ForecastDay[] };
  top_services?: Array<{ service_id: string; name: LocalizedText; owner: string; category: string; window_days: number; last: number; prev: number; growth: number | null; expected_30: number }>;
}

export const analytics = {
  available: () => !USE_MOCKS,
  finance: (q: AnalyticsScope & Period & { group?: 'day' | 'week' | 'month' | 'year' }) => http<Finance>('GET', '/analytics/finance', { query: q }),
  clients: (q: AnalyticsScope & Period) => http<ClientsStats>('GET', '/analytics/clients', { query: q }),
  masters: (q: AnalyticsScope & Period) => http<MastersStats>('GET', '/analytics/masters', { query: q }),
  month: (q: AnalyticsScope & { month?: string }) => http<MonthStats>('GET', '/analytics/month', { query: q }),
  forecast: (q: AnalyticsScope) => http<Forecast>('GET', '/analytics/forecast', { query: q }),
  recommendations: (q: AnalyticsScope) => http<{ items: Recommendation[] }>('GET', '/analytics/recommendations', { query: q }),
};
