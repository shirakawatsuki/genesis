#!/bin/sh
# Genesis: запуск сайта, API и базы в Docker. Mac/Linux: двойной клик или ./start.sh
cd "$(dirname "$0")"
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker не найден. Установите Docker Desktop: https://www.docker.com/products/docker-desktop/"
  open https://www.docker.com/products/docker-desktop/ 2>/dev/null || true
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker Desktop установлен, но не запущен. Запустите его и откройте этот файл снова."
  exit 1
fi
echo "Запускаю Genesis (первый раз — 3-5 минут)..."
docker compose up --build -d || { echo "Не удалось запустить — пришлите текст ошибки выше."; exit 1; }
echo "Жду, пока сервер ответит..."
until curl -s http://localhost:8000/health >/dev/null 2>&1; do sleep 2; done
open http://localhost:8080 2>/dev/null || xdg-open http://localhost:8080 2>/dev/null || true
echo
echo "Готово: сайт http://localhost:8080, API http://localhost:8000/docs"
echo "Кабинет салона: +7 701 000 00 02, кабинет мастера: +7 701 555 10 31 (код подставится сам)"
echo "Остановить: docker compose down"
