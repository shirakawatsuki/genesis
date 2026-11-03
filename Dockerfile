# Всё в одном: сайт + API + база (SQLite с демо-данными) — для размещения в интернете.
# Render: render.yaml в корне. Локально: docker build -t genesis . && docker run -p 8000:8000 genesis
FROM node:22-alpine AS site
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# сайт ходит в API по тому же адресу
ENV VITE_USE_MOCKS=false VITE_API_URL=/api
RUN npx tsc -b && npx vite build --mode api --outDir dist-api

FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY backend/seed ./seed
COPY --from=site /src/dist-api ./site
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.serve:app --host 0.0.0.0 --port ${PORT}"]
