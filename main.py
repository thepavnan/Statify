from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import get_settings
from app.core.database import engine, Base
from app.api.artists import router as artists_router
from app.api.tracks import router as tracks_router

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables on startup
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    print("✅ База даних ініціалізована")
    yield
    await engine.dispose()


app = FastAPI(
    title="🎵 Music App API",
    description="API для управління артистами та треками з аудіо-стрімінгом",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Range", "Accept-Ranges"],
)

# Static audio files
app.mount("/static", StaticFiles(directory="static"), name="static")

# Routes
app.include_router(artists_router, prefix="/api")
app.include_router(tracks_router, prefix="/api")


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "music-app"}
