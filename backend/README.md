# Genesis API (Python)

Бэкенд платформы записи Genesis: FastAPI + SQLAlchemy 2.
По умолчанию работает на SQLite (`genesis.db` рядом), PostgreSQL подключается переменной `DATABASE_URL`.
Поля ответов совпадают с TypeScript-типами фронтенда (`src/types`), ошибки — `{"detail": "текст"}`.

## Запуск

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

- API: http://localhost:8000
- Документация (Swagger): http://localhost:8000/docs, ReDoc: http://localhost:8000/redoc

При первом запуске база создаётся и заполняется демо-данными сайта: 30 салонов, 89 мастеров,
227 услуг, 418 отзывов и ~13 000 записей (последние 35 дней и ближайшие две недели, сдвинутые на сегодня).
Пересоздать базу: `python -m app.seed --reset`.

### В Docker

Из корня репозитория `docker compose up --build` поднимает PostgreSQL, этот API и сайт
(http://localhost:8080). Проверено: 20 одновременных запросов на одно окно к 4 процессам сервера
на PostgreSQL — одна запись и 19 ответов 409.

## Настройки (переменные окружения)

| Переменная | По умолчанию | Что делает |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./genesis.db` | база; PostgreSQL: `postgresql+psycopg://user:pass@host/genesis` (`pip install "psycopg[binary]"`) |
| `CORS_ORIGINS` | — | адреса сайта в продакшене, которым разрешены запросы (через запятую) |
| `CORS_ORIGIN_REGEX` | любой порт `localhost` / `127.0.0.1` | для разработки; пустая строка — выключить |
| `SEED_ON_START` | `1` | загружать демо-данные в пустую базу при старте |
| `DEMO_AUTH` | `1` | код входа возвращается в ответе (`demo_code`), пока не подключён SMS-провайдер; в продакшене — `0` |
| `DEMO_OWNER_PHONE` | `+77010000002` | номер владельца демо-салона «Сая Beauty Room» |

## Вход и роли

1. `POST /auth/code {"phone": "+7 701 000 00 02"}` — отправить код (в демо он приходит в ответе в поле `demo_code`).
2. `POST /auth/verify {"phone": …, "code": "1234"}` — получить токен; дальше заголовок `Authorization: Bearer <token>`.

- Код живёт 5 минут, 5 попыток, повторная отправка — через 30 секунд. В базе хранятся только хэши кодов и токенов.
- **Клиент** — любой номер: видит свои записи (`GET /bookings`), избранное.
- **Владелец салона** (`role = owner`) — кабинет `/business/*` своего салона. Демо: `+7 701 000 00 02`.
- **Частный мастер** (`role = master`) — тот же кабинет `/business/*`, но только свои записи, услуги, расписание,
  клиенты и правило предоплаты. Номер мастера из каталога при входе сразу открывает его кабинет.
  Демо: Айжан Сейтказы, `+7 701 555 10 31`. В ответе `GET /business/me` — `kind: "private"` и `salon: null`.
- Записаться можно **без входа**: в ответе `POST /bookings` приходит `manage_token` — с ним (заголовок `X-Booking-Token`)
  гость открывает, переносит, оплачивает и отменяет свою запись. Секрет показывается один раз, в базе — хэш.
- Отметить визит (`completed` / `no_show`) может только салон или частный мастер, к которому запись.

Пример через curl — вход владельца и статистика салона:

```bash
CODE=$(curl -s -X POST localhost:8000/auth/code -H 'Content-Type: application/json' -d '{"phone":"+77010000002"}' | python3 -c 'import json,sys;print(json.load(sys.stdin)["demo_code"])')
TOKEN=$(curl -s -X POST localhost:8000/auth/verify -H 'Content-Type: application/json' -d "{\"phone\":\"+77010000002\",\"code\":\"$CODE\"}" | python3 -c 'import json,sys;print(json.load(sys.stdin)["token"])')
curl -s "localhost:8000/business/stats?from=2026-10-01&to=2026-10-20" -H "Authorization: Bearer $TOKEN"
```

## Что есть

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/salons?city=&district=&category=` | салоны города |
| GET | `/salons/{id}` | салон с мастерами и услугами |
| GET | `/masters?city=&salon_id=&kind=&category=&sort=` | мастера |
| GET | `/masters/{id}` | мастер, его салон и услуги |
| GET | `/services?salon_id=&master_id=&category=` | услуги (с суммой предоплаты) |
| GET | `/reviews?target_type=&target_id=&offset=&limit=` | отзывы |
| GET | `/search?city=&q=&category=&district=&price_min=&price_max=&rating_min=&available_today=&date=&kind=&sort=&near_lat=&near_lng=&lang=` | каталог и карта |
| GET | `/slots?service_id=&master_id=any\|{id}&date=` | свободные окна на день |
| GET | `/slots/days?service_id=&master_id=&from=&days=` | число окон по дням (лента дат) |
| GET | `/slots/nearest?master_id=\|salon_id=` | ближайшее окно |
| POST | `/bookings` | записаться (можно без входа; в ответе `manage_token`) |
| GET | `/bookings` | мои записи 🔑 |
| GET | `/bookings/{id}` | запись 🔑 или `X-Booking-Token` |
| PATCH | `/bookings/{id}` | перенос (`starts_at`) — клиент; отметка визита (`status`) — салон |
| POST | `/bookings/{id}/pay` | предоплата (демо, деньги не списываются) |
| POST | `/bookings/{id}/cancel` | отмена с правилами предоплаты |
| POST | `/auth/code`, `/auth/verify` | вход по номеру телефона |
| GET / POST | `/auth/me`, `/auth/logout` | кто вошёл / выйти 🔑 |
| GET | `/me/favorites` | избранное 🔑 |
| PUT / DELETE | `/me/favorites/{salon\|master}/{id}` | добавить / убрать 🔑 |
| POST | `/leads` | заявка на подключение с лендинга «Для бизнеса» |
| GET | `/business/me` | мой салон и мастера 👑 |
| GET | `/business/bookings?from=&to=&master_id=&status=` | записи салона 👑 |
| GET | `/business/stats?from=&to=` | доход, записи, неявки, сохранённые депозиты, по дням, топ услуг 👑 |
| GET | `/business/clients` | клиенты: визиты, сумма, последний и следующий визит, «давно не был» 👑 |
| GET / POST / PATCH | `/business/services[/{id}]` | услуги салона 👑 |
| PUT | `/business/masters/{id}/schedule` | расписание мастера (сразу меняет окна на сайте) 👑 |
| GET / PUT | `/business/prepay-policy` | правило предоплаты 👑 |
| GET / PUT | `/business/photos` | фото салона, до 4 (заменяют иллюстрации) 👑 |
| POST | `/business/hot-slots` | горящее окно со скидкой 👑 |
| POST | `/business/reminders` | напомнить клиентам (очередь; только клиентам салона) 👑 |

🔑 — нужен вход, 👑 — владелец салона или частный мастер (фото салона — только салон).

## Правила записи

- Окна считает сервер: рабочие дни и часы мастера ∩ часы салона, перерыв, занятые записи, шаг 30 минут,
  на сегодня — не раньше чем через 30 минут. Время, присланное клиентом, проверяется по этим окнам.
  На тех же данных окна совпадают с тем, что считает сайт (`src/lib/slots.ts`).
- Двойной записи нет: создание и перенос идут под блокировкой мастера, окно проверяется повторно
  (в PostgreSQL — `SELECT … FOR UPDATE`). Тест: 8 одновременных запросов на одно окно → одна запись и семь ответов 409.
- Предоплата — по правилу салона или частного мастера (фиксированная сумма или процент);
  тату и пирсинг — обязательный депозит и подтверждение возраста.
- Отмена раньше чем за 24 ч — предоплата возвращается, позже — остаётся у мастера; один бесплатный перенос;
  неявка — предоплата остаётся у мастера.
- Время — Алматы (UTC+5). В базе — время без пояса, в API — ISO с `+05:00`; принимается любое смещение.

## Тесты

```bash
python -m pytest -q
```

Тесты идут на копии базы с демо-данными и «замороженным» временем, поэтому от текущей даты не зависят.

## Обновить демо-данные из фронтенда

```bash
npm run seed:export        # из корня репозитория → backend/seed/seed.json.gz
python -m app.seed --reset
```

## Обновление со старой версии

Новые таблицы и колонки добавляются при старте автоматически (`app/seed.py: add_missing_columns`).
Старые ограничения колонок так не меняются: если база создана до кабинета частного мастера и горящие окна
мастера не сохраняются — пересоздайте её (`python -m app.seed --reset`).
Для продакшена вместо этого стоит подключить миграции Alembic.

## Подключение сайта

Из корня репозитория: `npm run dev:api` — сайт берёт данные с этого сервера (см. корневой README).

## Пока не сделано

- Отправка SMS (`app/sms.py`) и напоминаний WhatsApp — сейчас код входа в ответе, напоминания в очереди.
- Настоящие Kaspi / карта, SMS, WhatsApp — нужны договоры с провайдерами.
