# 🎵 Music App — Full-Stack Player

Повноцінний музичний додаток з PostgreSQL, FastAPI бекендом і React фронтендом.

## Архітектура

```
music-app/
├── docker-compose.yml          # PostgreSQL + Backend
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── .env
│   └── app/
│       ├── main.py             # FastAPI entry point
│       ├── seed.py             # Заповнення тестовими даними
│       ├── core/
│       │   ├── config.py       # Settings (pydantic-settings)
│       │   └── database.py     # AsyncSession + engine
│       ├── models/
│       │   └── models.py       # Artist, Track (SQLAlchemy ORM)
│       ├── schemas/
│       │   └── schemas.py      # Pydantic request/response
│       └── api/
│           ├── artists.py      # CRUD артистів
│           └── tracks.py       # CRUD треків + upload + stream
└── frontend/
    └── music-app.jsx           # React SPA з аудіо-плеєром
```

## Можливості

- **Артисти**: створення, редагування, видалення, пошук
- **Треки**: завантаження аудіо (MP3/WAV/OGG/M4A/FLAC), видалення
- **Аудіо-плеєр**: play/pause, seek bar, гучність, відображення прогресу
- **Прогрес**: автоматичне маркування прослуханих треків, кільцеві індикатори
- **Streaming**: стрімінг аудіо через `FileResponse` з підтримкою `Accept-Ranges`

## Швидкий старт

### 1. Через Docker (рекомендовано)

```bash
cd music-app
docker-compose up -d
```

Backend доступний на `http://localhost:8000`
Swagger docs: `http://localhost:8000/docs`

### 2. Локально (без Docker)

**PostgreSQL:**
```bash
# Створити базу даних
createdb music_db
psql -c "CREATE USER music_user WITH PASSWORD 'music_pass';"
psql -c "GRANT ALL ON DATABASE music_db TO music_user;"
```

**Backend:**
```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Заповнити тестовими даними:**
```bash
cd backend
python -m app.seed
```

### 3. Frontend

Файл `frontend/music-app.jsx` — це React-компонент. Два варіанти:

**а) Вставити в Claude.ai** — файл працює як артефакт

**б) Vite проект:**
```bash
npm create vite@latest music-frontend -- --template react
cd music-frontend
npm install
# Скопіювати music-app.jsx в src/App.jsx
# Замінити API URL якщо потрібно
npm run dev
```

## API Endpoints

### Артисти
| Method | Endpoint | Опис |
|--------|----------|------|
| GET | `/api/artists/` | Список артистів (query: `search`) |
| GET | `/api/artists/{id}` | Деталі артиста з треками |
| POST | `/api/artists/` | Створити артиста |
| PATCH | `/api/artists/{id}` | Оновити артиста |
| DELETE | `/api/artists/{id}` | Видалити артиста |

### Треки
| Method | Endpoint | Опис |
|--------|----------|------|
| GET | `/api/tracks/` | Список треків (query: `artist_id`) |
| POST | `/api/tracks/` | Додати трек (multipart: title, artist_id, audio) |
| PATCH | `/api/tracks/{id}` | Оновити трек |
| DELETE | `/api/tracks/{id}` | Видалити трек |
| GET | `/api/tracks/{id}/stream` | Стрімінг аудіо |
| POST | `/api/tracks/{id}/listened` | Позначити як прослуханий |

## Модель даних

```
artists              tracks
├── id (UUID PK)     ├── id (UUID PK)
├── name             ├── title
├── avatar_url       ├── album
├── created_at       ├── duration_seconds
                     ├── position
                     ├── file_path
                     ├── is_listened
                     ├── artist_id (FK → artists.id)
                     └── created_at
```

## Технології

- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.0 (async), asyncpg
- **Database**: PostgreSQL 16
- **Audio**: mutagen (metadata), FileResponse (streaming)
- **Frontend**: React 18, Web Audio API
