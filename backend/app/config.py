"""Настройки из переменных окружения."""
import os

# SQLite по умолчанию; для PostgreSQL: postgresql+psycopg://user:pass@host/genesis
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./genesis.db")

# адреса фронтенда, которым разрешены запросы (CORS), через запятую; плюс любой порт localhost для разработки
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX", r"http://(localhost|127\.0\.0\.1)(:\d+)?")

# загружать демо-данные при первом запуске, если база пустая
SEED_ON_START = os.getenv("SEED_ON_START", "1") == "1"

# Без SMS-провайдера код входа возвращается в ответе (demo_code) — только для демо и разработки.
# В продакшене: DEMO_AUTH=0 и подключённый провайдер в app/sms.py.
DEMO_AUTH = os.getenv("DEMO_AUTH", "1") == "1"

# владелец демо-салона «Сая Beauty Room» — вход в кабинет по этому номеру
DEMO_OWNER_PHONE = os.getenv("DEMO_OWNER_PHONE", "+77010000002")

# ИИ-помощник на сервере (Claude). Без ключа POST /agent/chat отвечает 503 и сайт работает на своих сценариях.
# модель задаётся только переменной окружения AGENT_MODEL; без ключа или модели помощник выключен (503)
AGENT_MODEL = os.getenv("AGENT_MODEL", "").strip()
AGENT_ENABLED = bool((os.getenv("ANTHROPIC_API_KEY") or os.getenv("ANTHROPIC_AUTH_TOKEN")) and AGENT_MODEL)
# low — быстрые ответы в чате; medium / high — глубже, но дольше и дороже
AGENT_EFFORT = os.getenv("AGENT_EFFORT", "low")

# Фоновые задачи: напоминания о визитах (за 24 ч и за 2 ч) и отправка push. Интервал — в секундах.
JOBS_ENABLED = os.getenv("JOBS_ENABLED", "1") == "1"
JOBS_INTERVAL = int(os.getenv("JOBS_INTERVAL", "60"))
# Push через Expo Push Service (для приложений на Expo; токен доступа — по желанию, если включён в аккаунте Expo)
PUSH_ENABLED = os.getenv("PUSH_ENABLED", "1") == "1"
EXPO_PUSH_URL = os.getenv("EXPO_PUSH_URL", "https://exp.host/--/api/v2/push/send")
EXPO_ACCESS_TOKEN = os.getenv("EXPO_ACCESS_TOKEN", "")
