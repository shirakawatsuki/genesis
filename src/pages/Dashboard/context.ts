import { createContext, useContext } from 'react';
import type { Master, Salon } from '@/types';

export interface DashCtx {
  /** salon — кабинет салона, private — частного мастера (тогда salon = null) */
  kind: 'salon' | 'private' | 'staff';
  salon: Salon | null;
  /** название кабинета: салон или имя мастера */
  name: string;
  masters: Master[];
  /** фиксированный порядок цветов мастеров (проверен валидатором палитры на CVD и контраст) */
  colorOf: (masterId: string) => string;
  reload: () => void;
}

export const MASTER_COLORS = ['#3560C4', '#D0782B', '#8A4FD8', '#2F8A4E', '#C2413A'];

export const DashContext = createContext<DashCtx | null>(null);
export function useDash(): DashCtx {
  const v = useContext(DashContext);
  if (!v) throw new Error('useDash outside DashboardLayout');
  return v;
}
