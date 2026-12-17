# Genesis — платформа онлайн-записи в салоны красоты Алматы и Астаны

Агрегатор для клиентов и сервис для бизнеса: маленькие салоны (1–5 мастеров) и частные мастера, в том числе надомные.
Это **фронтенд-демо**: бэкенда, авторизации, реальных платежей и ИИ здесь нет. Все салоны, мастера и отзывы вымышленные.

Стек: **React 18 + Vite + TypeScript + React Router 6**, CSS-модули с дизайн-токенами, **Leaflet + растровые тайлы 2GIS** (без API-ключей; запасные — CARTO и офлайн-схема).

**Мобильное приложение** для iOS и Android (Expo, тот же бэкенд, push-уведомления) — в папке [`mobile/`](mobile/README.md).

---

## Как запустить

Нужен Node.js 18+ (проверено на 22).

```bash
npm install
cp .env.example .env      # необязательно — по умолчанию работают моки
npm run dev               # http://localhost:5173
```

| Команда | Что делает |
|---|---|
| `npm run dev` | dev-сервер с hot reload |
| `npm run build` | проверка типов (`tsc -b`) + продакшен-сборка в `dist/` |
| `npm run preview` | локальный просмотр собранной версии |
| `npm run typecheck` | только проверка типов |
| `npm run i18n:check` | сверка словарей ru / kk / en: одинаковые ключи, плейсхолдеры `{x}` и число форм множественного числа (запускается и в `npm run build`) |
| `npm run build:demo` | автономная демо-сборка в один файл `dist-demo/index.html` — открывается двойным кликом, без сервера и интернета (кроме шрифтов и тайлов карты) |
| `npm run dev:api` | dev-сервер, данные — с Python-бэкенда (`.env.api`) |
| `npm run build:api` | сборка для работы с бэкендом в `dist-api/` |
| `npm run seed:export` | выгрузить демо-данные из `src/data` в `backend/seed/seed.json.gz` |

### С Python-бэкендом

Бэкенд — в папке [`backend/`](backend/README.md) (FastAPI + SQLAlchemy, SQLite или PostgreSQL). Два терминала:

```bash
# 1 — сервер API, http://localhost:8000/docs
cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
uvicorn app.main:app --reload

# 2 — сайт, http://localhost:5173
npm run dev:api
```

Проще всего — двойной клик по `start.bat` (Windows) или `start.command` (Mac): файл проверит Docker Desktop, запустит всё и откроет сайт.

Или всё сразу в Docker вручную — PostgreSQL, API и собранный сайт за nginx:

```bash
docker compose up --build      # сайт http://localhost:8080, API http://localhost:8000/docs
```

### Разместить в интернете (ссылка для всех)

Сайт, сервер и база собираются в один сервис (`Dockerfile` в корне, `backend/app/serve.py`: API под `/api`, сайт — всё остальное).
На Render.com бесплатно:

1. Зарегистрироваться на render.com через GitHub и дать доступ к репозиторию `bullsturan/sal`.
2. **New → Blueprint** → выбрать репозиторий → **Apply**. Render прочитает `render.yaml` и создаст сервис `genesis`.
3. Через 5–10 минут будет ссылка вида `https://genesis-xxxx.onrender.com` — её открывает кто угодно.

Бесплатный сервис засыпает без посетителей (первое открытие — до минуты), база на SQLite
возвращается к демо-данным при перезапуске. Постоянная база — PostgreSQL (`DATABASE_URL`).

В этом режиме каталог, карта, окна, записи, предоплата, «Мои записи», избранное и кабинет салона работают через API:
записи видны с любого устройства и из кабинета, двойная запись невозможна.
- Записаться можно без входа — запись привязывается к устройству секретом из ответа сервера.
  Войти по номеру можно в «Мои записях» (демо-клиент `+7 701 555 01 01`).
- Кабинет салона открывается после входа владельца: `+7 701 000 00 02`; кабинет частного мастера — по номеру мастера,
  например Айжан Сейтказы `+7 701 555 10 31`. SMS не подключены — код подставляется сам.
- Поиск по фото и ИИ-помощник пока считают в браузере на тех же демо-данных (на сервер не перенесены).

Для SPA-хостинга (Netlify, Vercel, nginx) настройте fallback всех путей на `index.html`.

### Переменные окружения (`.env.example`)

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | адрес Python-бэкенда |
| `VITE_USE_MOCKS` | `true` | `false` — данные с бэкенда (`npm run dev:api` ставит это сам) |
| `VITE_ROUTER` | `browser` | `hash` — для файла без сервера (ставится в `.env.demo`), `memory` — для встраивания в iframe |

---

## Сценарий демо для защиты (5–7 минут)

1. **Главная** (`/almaty`): поиск по услуге, району и дате; блок «Свободно сегодня» с живыми окнами; переключатели **города** (Алматы / Астана) и **языка** (RU / ҚАЗ / EN) в шапке.
2. **Каталог** (`/catalog`): фильтры «частный мастер», «есть окно сегодня», цена и рейтинг. Фильтры хранятся в URL, ссылкой можно поделиться. Кнопка «Показать на карте» открывает карту с теми же фильтрами.
3. **Карта** (`/map`): кластеры, клик по метке открывает карточку с ближайшим окном, «Рядом со мной». На мобильной ширине — шторка со списком.
4. **Салон** «Сая Beauty Room» → «Записаться» → услуга «Педикюр» (видна только Жанна: мастера фильтруются по услуге) → время → контакты (попробуйте неверный телефон) → **демо-депозит Kaspi** → подтверждение и `.ics` для календаря.
5. **Мои записи** (`/me`): новая запись, перенос (показываются только свободные окна) и отмена с правилом возврата депозита.
6. Переключатель **«Вид мастера»** в шапке → кабинет салона:
   - календарь дня и недели;
   - отметка «не пришёл» у визитов, ждущих отметки;
   - клиенты с меткой «давно не был»;
   - изменение цены или графика — клиент сразу видит новые окна и цены;
   - статистика «сколько спасла предоплата»;
   - макет «ИИ-администратора».
7. **Для бизнеса** (`/business`): тарифы с работающим переключателем «помесячно / за год −20%», сравнение с типичными CRM, заявка на подключение.
8. **Дизайн-система** (`/ui`): все токены и компоненты на одной странице.

Сбросить все изменения демо: «Кабинет → Сбросить демо-данные» или очистить ключи `genesis:*` в localStorage.

---

## Чем Genesis отличается от конкурентов

| | Genesis | Типичные сервисы записи / CRM |
|---|---|---|
| Частные и надомные мастера на карте наравне с салонами | ✅ | обычно только салоны |
| «Свободно сегодня» и ближайшее окно прямо в карточке | ✅ | поиск окна вручную |
| Депозит против неявок + метрика «сколько спасла предоплата» | ✅ | часто за доплату |
| Лист ожидания на отменённые окна, ИИ-администратор в WhatsApp | макет «скоро» | нет |
| Интерфейс на казахском, русском и английском, бесплатный тариф для частного мастера | ✅ | редко |

---

## Структура проекта

```
src/
├─ api/            ЕДИНСТВЕННЫЙ слой доступа к данным (компоненты импортируют только `api`)
│  ├─ client.ts    задержка, HttpError {detail,status}, заготовка http() под fetch к FastAPI
│  ├─ db.ts        мок-«БД»: склеивает src/data + изменения из localStorage
│  └─ salons.ts, masters.ts, services.ts, reviews.ts, slots.ts, search.ts,
│     bookings.ts, favorites.ts, business.ts, meta.ts, index.ts
├─ data/           МОКИ: salons.ts, masters.seed.ts, masters.ts, services.ts, serviceTemplates.ts,
│                  reviews.ts, clients.ts, bookings.seed.ts, districts.ts, categories.ts, aiDemo.ts
├─ types/          типы в snake_case — по ним пишутся Pydantic-модели
├─ lib/            dates (время Алматы), slots (генерация окон), phone (+7 KZ), filters (URL),
│                  format, storage (localStorage в try/catch), ics, rand
├─ i18n/           ru.ts (источник ключей), kk.ts (TypeScript требует те же ключи), провайдер
├─ hooks/          useAsync, useFilters, useFavorite, useGeolocation, useViewMode, useMediaQuery
├─ components/
│  ├─ ui/          дизайн-система: Button, Card, Badge, Input/PhoneInput/Select/Textarea, Chip, Switch,
│  │               Tabs, Modal (шторка на мобилке), Toast, Stepper, Accordion, Rating, Skeleton,
│  │               EmptyState/ErrorState/InlineError, Avatar/PhotoBox (градиентные заглушки), Icon
│  ├─ layout/      Header (RU/ҚАЗ, «Вид клиента/мастера»), BottomNav, Footer, AppShell, Page/Section
│  ├─ cards/       ProviderCard, MasterCard, ServiceRow, Reviews, WorkingHours, SlotChip, FavoriteButton
│  ├─ filters/     FiltersPanel, FilterBar
│  ├─ map/         MapView (контракт) → leaflet/LeafletMap.tsx (реализация), MiniMap
│  ├─ booking/     SlotPicker
│  └─ charts/      BarChart
├─ pages/          Home, Catalog, MapPage, SalonPage, MasterPage, BookingPage, ClientCabinet,
│                  Business, Dashboard/*, UiKit, NotFound
└─ styles/         tokens.css (дизайн-токены из salon.html), global.css
legacy/salon.html  исходный одностраничный сайт
```

### Роуты

| Путь | Страница |
|---|---|
| `/` | редирект на `/{город}` (сохранённый или Алматы) |
| `/:city` (`almaty` \| `astana`) | Главная города |
| `/:city/catalog?category=&district=&price_min=&price_max=&rating_min=&available_today=1&date=&kind=salon\|private&sort=&q=` | Каталог |
| `/:city/map?…те же параметры…` | Карта |
| `/:city/salon/:id`, `/:city/master/:id` | Салон, мастер (если город в ссылке не совпадает — переключаем на город салона) |
| `/:city/book?salon_id=&master_id=&service_id=&starts_at=` | Флоу записи (любые параметры можно опустить) |
| `/catalog`, `/map`, `/salon/…` (старые ссылки) | редирект на тот же путь в сохранённом городе |
| `/me` | Кабинет клиента |
| `/business` | Для бизнеса |
| `/dashboard`, `/dashboard/{bookings,clients,services,schedule,stats,ai}` | Кабинет мастера/салона |
| `/ui` | Дизайн-система |
| `*` | 404 |

---

## Где лежат моки и что сохраняется

- **Города** — `src/data/cities.ts` (центр карты, радиус «Рядом со мной»), районы обоих городов — `src/data/districts.ts`.
- **Статические моки** — `src/data/` (салоны и мастера обоих городов; у салона и частного мастера есть поле `city`):
  - Алматы: 11 салонов + 4 тату-студии в 8 районах, 47 мастеров, из них 8 частных (`salon_id: null`), в том числе 2 пирсинг-мастера;
  - Астана: 9 салонов + 3 тату-студии в 5 районах (Алматы, Байконыр, Есиль, Сарыарка, Нура), 36 мастеров, из них 7 частных, в том числе 2 пирсинг-мастера;
  - 9 категорий: волосы, ногти, брови и ресницы, макияж, уход за лицом, эпиляция, барбер, **тату**, **пирсинг**;
  - координаты — реальные точки внутри своих районов;
  - 90 услуг, у каждого исполнителя 3–8;
  - отзывы.
- **Seed-записи** генерирует `src/data/bookings.seed.ts`, детерминированно относительно «якорной» даты (75 дней назад — 14 дней вперёд). Поэтому у каждого дня своя загрузка, а статистика и клиенты не пустые.
- **localStorage** (все обращения в `try/catch`, префикс `genesis:`):

| Ключ | Что хранит |
|---|---|
| `bookings_created` | записи, сделанные в демо |
| `bookings_patch` | переносы, отмены, отметки «пришёл / не пришёл» |
| `services_patch`, `services_created` | изменения услуг из кабинета |
| `schedule_patch` | изменения графиков мастеров |
| `prepay_policies` | правило предоплаты салона из кабинета (вкл/выкл, сумма или процент) |
| `favorites` | избранные салоны и мастера |
| `my_phones`, `client_profile` | телефоны «моих записей» и предзаполнение формы |
| `leads` | заявки на подключение |
| `city`, `city_confirmed` | выбранный город и то, что плашка «Ваш город — …?» уже отвечена |
| `lang`, `view_mode`, `seed_anchor` | язык, режим просмотра, якорь генерации seed-записей |

**Фото категорий.** Положите снимки в `src/assets/categories/` — имя файла = категория (`Волосы.jpg`, `Ногти.jpg`, … или `hair.jpg`, `nails.jpg`). Они встанут фоном карточек «Что хотите сделать?» (cover, затемнение снизу, увеличение при наведении); нет файла — градиент с иконкой.

**Запись по фото (все категории).** `/:city/photo-search` (кнопки «Найти по фото» на главной и в каталоге): «Сделать фото» (камера) или «Выбрать из галереи», превью, «Анализируем…». Имитация распознавания (`lib/photoVision.ts`) определяет категорию и признаки; категорию и теги можно поправить вручную. Теги всех 9 категорий — `data/photoTags.ts` (волосы, ногти, брови и ресницы, макияж, лицо, эпиляция, барбер, тату, пирсинг). Специализация мастера (`Master.spec_tags`) строится из его прайса (услуга → теги) и задаётся явно для узких специалистов (минимум двое в каждой категории); работы портфолио несут `Photo.tags`. Подбор (`api/photoSearch.ts`): совпадение тегов + «узость» специализации + 3 самые похожие работы — узкие специалисты выше. Сортировки: лучшее совпадение, ближе ко мне, дешевле, свободно сегодня. В выдаче — «Совпадение 92%», 3 работы, «от … ₸», район, ближайшее окно, «Записаться». В полной версии фото анализирует ИИ. API: `POST /photo-search/analyze { image, category? }` → `{ recognized, category, tags }`, `GET /photo-search?city=&category=&tags=&sort=&near_lat=&near_lng=`.

**Предоплата.** Правило задаёт салон или частный мастер (`PrepayPolicy`: `enabled`, `mode: fixed | percent`, `amount`, `percent` 20–30) — «Кабинет → Услуги → Предоплата». Сумма для услуги считается в `lib/prepay.ts`; у услуги может быть своя сумма (`prepay_override`). Тату и пирсинг — предоплата обязательна (20 %, от 2 000 ₸). Шаг «Предоплата» в записи: «Предоплата 2 000 ₸, остаток 7 000 ₸ оплачивается в салоне», правила, способ — **Kaspi QR** (основной, нейтральная заглушка QR) или карта, экран «Демо-режим, деньги не списываются» → «Я оплатил(а)»; можно «Оплачу позже». Правила: отмена больше чем за 24 ч — возврат; позже или неявка — остаётся у мастера; один бесплатный перенос (`reschedule_count`, повторный — 409). `Booking.payment_status`: `not_required | pending | paid | refunded | kept` → в «Моих записях»: «Предоплата внесена», «Ожидает оплаты» (+ кнопка «Оплатить»), «Возвращено», «Предоплата удержана». API: `POST /bookings/{id}/pay { method }`, `GET/PUT /business/prepay-policy`.

**Подключение бэкенда.** Меняется только содержимое `src/api/*.ts`: тела функций заменяются на `http('GET', '/salons', { query })` из `src/api/client.ts`. После этого `src/api/db.ts` и `src/data/` удаляются. Компоненты трогать не нужно.

---

## Исправленные баги старой версии (`legacy/salon.html`)

| Баг | Решение |
|---|---|
| Переключатель «скидка 10%» ничего не менял | Убран с клиентских страниц. На `/business` вместо него рабочий переключатель «помесячно / за год −20%», он пересчитывает цены тарифов |
| Даты через `toISOString()` (UTC) сдвигались в Алматы | `src/lib/dates.ts` считает настенное время Алматы (UTC+5) независимо от пояса устройства. Даты — строки `YYYY-MM-DD`, моменты — ISO с `+05:00`. `toISOString` остался только в `.ics`, где нужен именно UTC |
| Занятые слоты одинаковые на все дни, можно выбрать прошедшее время | `src/lib/slots.ts`: окна строятся из часов мастера ∩ часов салона, длительности услуги, перерыва и реальных записей. Сегодня недоступно всё раньше «сейчас + 30 мин». При создании записи слот проверяется повторно (409, если заняли) |
| Для услуги без подходящего мастера показывались все мастера | На шаге «Мастер» только `service.master_ids`. Если пришёл мастер, который не делает услугу, он сбрасывается с пояснением. API отвечает 422 на такую комбинацию |
| `alert()` при пустой форме | Инлайн-ошибки у полей, маска и валидация `+7 7XX XXX XX XX` (понимает и ввод с 8) |

---

## Дизайн-система и доступность

- Айдентика из `salon.html`: Fraunces + Manrope, тёмно-синяя гамма, градиент `#3E7BFA → #7C5CFF`, стеклянные карточки на тёмном hero, песочные секции. Все значения — CSS-переменные в `src/styles/tokens.css`.
- Mobile-first: проверено на 375px без горизонтального скролла; нижняя навигация на мобилке (Главная, Каталог, Карта, Мои записи); тач-зоны от 44px.
- Доступность:
  - видимый фокус, skip-link, `aria`-разметка табов и диалогов;
  - focus trap и Esc в модалках, `prefers-reduced-motion`;
  - автоматическая проверка axe-core (WCAG 2 A/AA) — без нарушений на всех страницах.
- Палитра мастеров в календаре проверена валидатором на различимость при дальтонизме и на контраст. У графиков есть подсказки при наведении и табличный вид.
- i18n:
  - три языка: RU / ҚАЗ / EN. При первом заходе язык берётся из браузера (`navigator.languages`), по умолчанию RU; выбор хранится в localStorage, меняет `<html lang>`, `<title>` и мета-описание;
  - `src/i18n/ru.ts` — источник ключей; `kk.ts` и `en.ts` типизированы как `Record<TKey, string>` (пропущенный ключ — ошибка компиляции) и дополнительно сверяются скриптом `npm run i18n:check`;
  - форматы через `Intl`: цены `15 000 ₸` / `15,000 ₸`, даты и дни недели (`ru-RU`, `kk-KZ`, `en-US`), множественное число через `Intl.PluralRules` (в словаре формы перечислены через `|` в порядке категорий CLDR);
  - **данные** тоже переводятся: названия и описания услуг, роли мастеров, подписи фото, удобства салонов хранятся как `LocalizedText = { ru, kk, en }` (переводы — `src/data/serviceTemplates.ts`, `src/data/l10n.ts`); категории, районы, города и стили тату — ключи словаря. Описания салонов, био мастеров и тексты отзывов остаются на языке оригинала;
  - ошибки api-слоя (`detail`) тоже на трёх языках (`src/api/messages.ts`); будущий `http()` отправляет заголовок `Accept-Language`.

## Карта и замена провайдера на 2ГИС

Страницы работают только с `components/map/MapView.tsx` и контрактом `components/map/types.ts` (`MapProviderProps`, `MapHandle`: метки, выделение, кластеры, `flyTo`, `fitTo`). Сейчас реализация — `leaflet/LeafletMap.tsx` (тайлы 2GIS, `leaflet.markercluster`, фирменные метки).

Подложки по приоритету:
1. **2GIS** — `https://tile{0-3}.maps.2gis.com/tiles?x={x}&y={y}&z={z}&v=1`, maxZoom 18, «© 2GIS».
2. **CARTO Voyager** — если слой 2GIS не отдал ни одного тайла (`tileerror` или 6 с тишины).
3. **Офлайн-схема** (`leaflet/schematic.ts`) — главные проспекты, река и подписи районов, с честной подписью «Подложка 2GIS не загрузилась». Нужна там, где внешние картинки запрещены: песочница артефакта (CSP), закрытая сеть. Геометрия улиц приблизительная.

Центры: Алматы — 43.238, 76.946 (zoom 12), Астана — 51.169, 71.449 (`data/cities.ts`).

На карточках, странице салона/мастера и карточке на карте — ссылки **«Открыть в 2GIS»** (`https://2gis.kz/{city}/geo/{lon},{lat}`) и **«Маршрут»** (`https://2gis.kz/{city}/directions/points/%7C{lon},{lat}`), см. `lib/twogis.ts`. Порядок координат у 2GIS — долгота, широта.

Для векторной карты 2ГИС (MapGL, нужен ключ) достаточно написать `dgis/DgisMap.tsx` с тем же контрактом и поменять одну строку импорта в `MapView.tsx`.

---

## Контракт API

Фронтенд ожидает от Python-бэкенда (FastAPI) REST с JSON по адресу `VITE_API_URL` (например, `http://localhost:8000/api/v1`).

**Соглашения**
- Город — `"almaty" | "astana"`. Все клиентские списки (`/search`, `/salons`, `/masters`, `/meta/districts`) фильтруются по `city`; без параметра бэкенд может вернуть 422 — фронтенд всегда его передаёт.
- Поля — `snake_case`; `id` — строки UUID.
- Даты — `YYYY-MM-DD`; моменты — ISO 8601 с поясом `+05:00` (`2026-10-12T14:30:00+05:00`); время — `HH:MM`.
- Цены — целые числа в тенге (`int`).
- Списки — `{ "items": [...], "total": number }`, пагинация через `offset`/`limit`.
- Ошибки — `{ "detail": "текст для пользователя" }` с HTTP-статусом: 404 — не найдено, 409 — конфликт (слот занят), 422 — ошибка валидации. Фронтенд показывает `detail` как есть. Для 422 он также понимает стандартный массив `detail` из FastAPI.
- Переводимые поля данных — объект `LocalizedText { ru, kk, en }` (название и описание услуги, роль мастера, подпись фото, удобства салона). `detail` в ошибках — на языке из `Accept-Language`.
- Модели — в `src/types/*.ts`, по одной на сущность. Пример перевода в Pydantic:

```python
class LocalizedText(BaseModel):
    ru: str
    kk: str
    en: str

class Service(BaseModel):
    id: UUID
    salon_id: UUID | None          # None — услуга частного мастера
    category: Literal["hair", "nails", "brows", "makeup", "face", "epilation", "barber", "tattoo", "piercing"]
    name: LocalizedText
    description: LocalizedText
    duration_min: int
    price: int                     # тенге
    prepay_amount: int             # 0 — без депозита (у тату и пирсинга всегда > 0)
    price_unit: Literal["service", "hour"]   # hour — тату-сеанс, цена за час
    requires_consultation: bool    # крупная работа: сначала консультация
    consultation_service_id: UUID | None
    min_age: int | None            # 18 для тату и пирсинга
    minor_with_parent: bool        # пирсинг: несовершеннолетним — с родителем
    needs_reference: bool          # шаг «Референс» в записи
    master_ids: list[UUID]
    is_active: bool
```

### Клиентская часть

| Метод | Путь | Параметры / тело | Ответ |
|---|---|---|---|
| GET | `/meta/cities` | — | `[{ id: "almaty" \| "astana", center: [lat, lng], zoom, radius_km }]` |
| GET | `/search` | query: **`city`** (обязательный), `q`, `category`, `district`, `price_level` (1–3), `price_min` / `price_max` (₸, по цене «от»; при `category` — по услугам категории), `rating_min`, `available_today` (bool), `date` (YYYY-MM-DD или `weekend` — есть окно в этот день / в ближайшие выходные), `kind` (`salon`\|`private`), `sort` (`rating`\|`price_asc`\|`price_desc`\|`nearest_slot`\|`reviews`), `near_lat`, `near_lng`, `offset`, `limit` | `Paginated<SearchItem>` — салоны и частные мастера вместе, с `nearest_slot`, `min_price`, `distance_km` |
| GET | `/salons` | query: **`city`**, `district`, `category` | `Paginated<Salon>` (у `Salon` есть поле `city`) |
| GET | `/salons/{id}` | — | `{ salon: Salon, masters: Master[], services: Service[] }` · 404 |
| GET | `/masters` | query: **`city`** (игнорируется, если передан `salon_id`), `salon_id`, `kind` (`private`\|`salon`), `category`, `sort=rating` | `Paginated<Master>` (у `Master` есть поле `city`) |
| GET | `/masters/{id}` | — | `{ master: Master, salon: Salon \| null, services: Service[] }` · 404 |
| GET | `/services` | query: `salon_id`, `master_id`, `category`, `include_inactive` | `Paginated<Service>` |
| GET | `/services/{id}` | — | `Service` · 404 |
| GET | `/reviews` | query: `target_type` (`salon`\|`master`), `target_id`, `offset`, `limit` | `Paginated<Review>` |
| GET | `/slots` | query: `service_id`, `master_id` (UUID или `any`), `date`, `exclude_booking_id` (для переноса) | `DaySlots { date, is_working, slots: Slot[] }` · 404, 422 (мастер не делает услугу) |
| GET | `/slots/days` | query: `service_id`, `master_id`\|`any`, `from`, `days` (по умолчанию 14), `exclude_booking_id` | `[{ date, is_working, count }]` — для ленты дат |
| GET | `/slots/nearest` | query: `master_id` или `salon_id`, `category` | `NearestSlot { master_id, starts_at } \| null` |
| POST | `/uploads` | `multipart/form-data`, поле `file` (JPEG/PNG, до 5 МБ) | `{ id, url }` — будущая загрузка фото-референсов (сейчас фото сжимаются в браузере и хранятся как data:URL) |
| POST | `/bookings` | `BookingCreate { service_id, master_id (UUID\|"any"), starts_at, client_name, phone, comment?, prepay, reference_text?, reference_photos? (до 3 URL из `/uploads`), age_confirmed? }` | 201 `BookingExpanded` · 404 · 409 «время заняли» · 422 (телефон, имя, прошедшее время, мастер без услуги, нет `age_confirmed` при `min_age`, нет депозита у тату/пирсинга, больше 3 фото) |
| GET | `/bookings/{id}` | — | `BookingExpanded` |
| GET | `/bookings` | query: `phone`, `expand=true` | `Paginated<BookingExpanded>` — «Мои записи» |
| PATCH | `/bookings/{id}` | `{ starts_at }` — перенос | `BookingExpanded` · 409 |
| POST | `/bookings/{id}/cancel` | — | `{ booking: BookingExpanded, deposit_refunded: bool }` (бесплатно — не позже чем за 3 ч) |
| GET | `/me/favorites` | — | `{ salons: Salon[], masters: Master[] }` |
| PUT / DELETE | `/me/favorites/{salon\|master}/{id}` | — | 204 |
| GET | `/meta/categories`, `/meta/districts?city=` | — | справочники (сейчас зашиты в сборку); район принадлежит одному городу |

`BookingExpanded` = `Booking` + вложенные `service`, `master`, `salon | null`.

### Кабинет бизнеса (после авторизации `salon_id` берётся из токена)

| Метод | Путь | Параметры / тело | Ответ |
|---|---|---|---|
| GET | `/business/me` | — | `{ salon: Salon, masters: Master[] }` |
| GET | `/business/bookings` | query: `from`, `to`, `master_id`, `status` | `Paginated<BookingExpanded>` |
| PATCH | `/bookings/{id}` | `{ status: "completed" \| "no_show" \| "cancelled" \| "confirmed" }` | `BookingExpanded` · 409 (визит ещё не начался) |
| GET | `/business/stats` | query: `from`, `to` | `BusinessStats` (записи, доход, `no_show_rate`, `prepay_saved`, `avg_check`, `by_day[]`, `top_services[]`) |
| GET | `/business/clients` | — | `Paginated<Client>` (`visits`, `total_spent`, `last_visit_at`, `next_visit_at`, `is_lapsed` — нет визитов > 45 дней) |
| GET | `/business/services` | — | `Paginated<Service>` (включая скрытые) |
| POST | `/business/services` | `Service` без `id`, `salon_id`, `is_active` | `Service` · 422 |
| PATCH | `/business/services/{id}` | частичный `Service` | `Service` · 422 (цена > 0, длительность кратна 15, депозит ≤ цены, ≥ 1 мастер) |
| PUT | `/business/masters/{id}/schedule` | `Schedule { master_id, working_days[1..7], working_hours, break_hours \| null }` | `Schedule` · 422 |
| POST | `/leads` | `{ name, phone, kind: "salon"\|"private"\|"home", masters_count, district \| null }` | `{ id, created_at }` · 422 |
| GET | `/business/ai-feed` | — | будущий эндпоинт ИИ-администратора (сейчас статичный макет) |

### Что важно реализовать на бэкенде

- **Тату и пирсинг**: если у услуги `requires_consultation`, фронтенд записывает на `consultation_service_id` — бэкенду стоит отклонять прямую запись на сеанс без консультации. У `Master` есть `styles: TattooStyle[]`, у фото портфолио — `style` (`minimal`, `fineline`, `graphic`, `blackwork`, `realism`, `lettering`, `oldschool`, `dotwork`, `watercolor`).

- **Генерация слотов** — `src/lib/slots.ts` можно перенести почти один в один. Окно — это пересечение часов мастера и салона, минус перерыв и пересечения с записями (кроме `cancelled`); шаг 30 минут; сегодня — не раньше «сейчас + 30 мин». В режиме `any` слоты объединяются, на каждое время назначается наименее загруженный мастер.
- **Атомарная проверка слота в `POST /bookings`** (транзакция или уникальный индекс) — иначе две записи на одно время.
- **Время в поясе `Asia/Almaty` (UTC+5)**.
- **Авторизация**: «Мои записи» и избранное сейчас привязаны к устройству. В рабочей версии понадобится вход по SMS/WhatsApp-коду.

---

## Ограничения демо

- В режиме на моках (артефакт, демо-файл) нет входа и сервера: данные хранятся на устройстве. С бэкендом (`npm run dev:api`) есть вход по номеру, но код SMS пока возвращается в ответе — SMS-провайдер не подключён.
- Нет реальных оплат Kaspi и отправки WhatsApp/SMS — экраны и очередь помечены как демо.
- Растровые тайлы 2GIS подключены напрямую, без ключа. Для продакшена нужно согласовать условия использования с 2GIS (или перейти на MapGL с ключом через ту же обёртку).
