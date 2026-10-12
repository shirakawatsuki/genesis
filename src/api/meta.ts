import { CATEGORIES, DISTRICTS, ALMATY_CENTER } from '@/data';

/** Справочники (GET /meta/categories, /meta/districts). Синхронные — они почти не меняются и можно зашить в сборку. */
export const meta = {
  categories: () => CATEGORIES,
  districts: () => DISTRICTS,
  cityCenter: () => ALMATY_CENTER,
};
