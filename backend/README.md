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

## Настройки (переменные окружения)

| Переменная | По умолчанию | Что делает |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./genesis.db` | база; PostgreSQL: `postgresql+psycopg://user:pass@host/genesis` (`pip install "psycopg[binary]"`) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | адреса сайта, которым разрешены запросы |
| `SEED_ON_START` | `1` | загружать демо-данные в пустую базу при старте |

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
| POST | `/bookings` | записаться |
| GET | `/bookings?phone=` | записи клиента |
| GET | `/bookings/{id}` | запись |
| PATCH | `/bookings/{id}` | перенос (`starts_at`) или отметка визита (`status`) |
| POST | `/bookings/{id}/pay` | предоплата (демо, деньги не списываются) |
| POST | `/bookings/{id}/cancel` | отмена с правилами предоплаты |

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

## Пока не сделано

- Кабинет салона: статистика, клиенты, редактирование услуг и расписания, фото, горящие окна.
- Вход по номеру телефона с кодом из SMS. До него `GET /bookings?phone=` и `PATCH status` доступны без входа —
  в продакшене так оставлять нельзя.
- Подключение сайта к API вместо моков, Docker.
- Настоящие Kaspi / карта, SMS, WhatsApp — нужны договоры с провайдерами.
