"""Настройки из переменных окружения."""
import os

# SQLite по умолчанию; для PostgreSQL: postgresql+psycopg://user:pass@host/genesis
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./genesis.db")

# адреса фронтенда, которым разрешены запросы (CORS), через запятую
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

# загружать демо-данные при первом запуске, если база пустая
SEED_ON_START = os.getenv("SEED_ON_START", "1") == "1"
