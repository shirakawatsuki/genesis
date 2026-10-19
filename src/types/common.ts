/** Общие типы. Названия полей — snake_case, как в Pydantic-моделях бэкенда. */

/** Языки интерфейса и переводимых данных */
export type Lang = 'ru' | 'kk' | 'en';

/** Переводимый текст в данных (названия услуг, роли мастеров, подписи фото) */
export type LocalizedText = Record<Lang, string>;

/** UUID в виде строки */
export type ID = string;
/** ISO 8601 с часовым поясом Алматы, напр. "2026-10-12T14:30:00+05:00" */
export type ISODateTime = string;
/** Локальная дата "YYYY-MM-DD" */
export type ISODate = string;
/** Время "HH:MM" */
export type HHMM = string;
/** Цена — целое число в тенге */
export type KZT = number;

export interface Paginated<T> {
  items: T[];
  total: number;
}

/** Формат ошибки как в FastAPI (HTTPException) */
export interface ApiError {
  detail: string;
  /** HTTP-статус — не часть тела ответа, заполняется клиентом */
  status?: number;
}

export type Category = 'hair' | 'nails' | 'brows' | 'makeup' | 'face' | 'epilation' | 'barber' | 'tattoo' | 'piercing';

/** Стили тату — фильтр портфолио на странице мастера */
export type TattooStyle = 'minimal' | 'fineline' | 'graphic' | 'blackwork' | 'realism' | 'lettering' | 'oldschool' | 'dotwork' | 'watercolor';

export type City = 'almaty' | 'astana';

/** Районы обоих городов. Район «Алматы» в Астане — astana_almaty, чтобы не путать с городом. */
export type District =
  // Алматы
  | 'almaly'
  | 'bostandyk'
  | 'medeu'
  | 'auezov'
  | 'zhetysu'
  | 'turksib'
  | 'nauryzbay'
  | 'alatau'
  // Астана
  | 'astana_almaty'
  | 'baikonyr'
  | 'esil'
  | 'saryarka'
  | 'nura';

/** Заглушка фото: пока url = null, рисуем градиент. */
export interface Photo {
  id: ID;
  url: string | null;
  gradient: [string, string];
  caption: LocalizedText;
  /** стиль работы в портфолио тату-мастера */
  style?: TattooStyle | null;
  /** работа мастера маникюра: признаки (поиск по фото) и иллюстрация */
  nail?: import('./nails').NailLook | null;
  /** теги работы для поиска по фото (см. src/data/photoTags.ts) */
  tags?: string[];
}

export interface TimeRange {
  start: HHMM;
  end: HHMM;
}

/** Часы работы по дням недели: ключ 1 = пн … 7 = вс; null — выходной */
export type WeeklyHours = Record<'1' | '2' | '3' | '4' | '5' | '6' | '7', TimeRange | null>;
