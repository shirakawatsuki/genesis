@echo off
chcp 65001 >nul
title Genesis
cd /d "%~dp0"
where docker >nul 2>nul
if errorlevel 1 (
  echo Docker не найден. Установите Docker Desktop: https://www.docker.com/products/docker-desktop/
  echo После установки запустите Docker Desktop и снова откройте этот файл.
  start https://www.docker.com/products/docker-desktop/
  pause
  exit /b 1
)
docker info >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop установлен, но не запущен. Запустите его, дождитесь зелёного статуса и откройте этот файл снова.
  pause
  exit /b 1
)
echo Запускаю Genesis (первый раз — 3-5 минут)...
docker compose up --build -d
if errorlevel 1 (
  echo Не удалось запустить. Пришлите текст ошибки выше.
  pause
  exit /b 1
)
echo Жду, пока сервер ответит...
:wait
timeout /t 2 >nul
curl -s http://localhost:8000/health >nul 2>nul || goto wait
start http://localhost:8080
echo.
echo Готово: сайт http://localhost:8080, API http://localhost:8000/docs
echo Кабинет салона: +7 701 000 00 02, кабинет мастера: +7 701 555 10 31 (код подставится сам)
echo Остановить: docker compose down
pause
