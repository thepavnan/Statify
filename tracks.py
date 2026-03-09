import os
import uuid as uuid_mod
from uuid import UUID
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.config import get_settings
from app.models.models import Track, Artist
from app.schemas.schemas import TrackCreate, TrackUpdate, TrackOut

router = APIRouter(prefix="/tracks", tags=["tracks"])
settings = get_settings()

ALLOWED_AUDIO = {".mp3", ".wav", ".ogg", ".m4a", ".flac", ".aac", ".webm"}


def _track_out(track: Track) -> TrackOut:
    return TrackOut(
        id=track.id, title=track.title, album=track.album,
        position=track.position, duration_seconds=track.duration_seconds,
        file_path=track.file_path, is_listened=track.is_listened,
        artist_id=track.artist_id, created_at=track.created_at,
        audio_url=f"/api/tracks/{track.id}/stream" if track.file_path else None,
    )


@router.get("/", response_model=list[TrackOut])
async def list_tracks(artist_id: UUID | None = None, db: AsyncSession = Depends(get_db)):
    query = select(Track)
    if artist_id:
        query = query.where(Track.artist_id == artist_id)
    query = query.order_by(Track.position)
    result = await db.execute(query)
    return [_track_out(t) for t in result.scalars().all()]


@router.post("/", response_model=TrackOut, status_code=status.HTTP_201_CREATED)
async def create_track(
    artist_id: UUID = Form(...),
    title: str = Form(...),
    album: str | None = Form(None),
    audio: UploadFile | None = File(None),
    db: AsyncSession = Depends(get_db),
):
    # Verify artist exists
    result = await db.execute(select(Artist).where(Artist.id == artist_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Артиста не знайдено")

    # Auto position
    count_result = await db.execute(
        select(func.count()).select_from(Track).where(Track.artist_id == artist_id)
    )
    position = count_result.scalar() or 0

    file_path = None
    duration = 0.0

    if audio and audio.filename:
        ext = Path(audio.filename).suffix.lower()
        if ext not in ALLOWED_AUDIO:
            raise HTTPException(status_code=400, detail=f"Формат {ext} не підтримується. Дозволені: {', '.join(ALLOWED_AUDIO)}")

        filename = f"{uuid_mod.uuid4()}{ext}"
        save_path = Path(settings.AUDIO_DIR) / filename
        save_path.parent.mkdir(parents=True, exist_ok=True)

        content = await audio.read()
        with open(save_path, "wb") as f:
            f.write(content)

        file_path = str(save_path)

        # Try to get duration via mutagen
        try:
            from mutagen import File as MutagenFile
            audio_info = MutagenFile(str(save_path))
            if audio_info and audio_info.info:
                duration = round(audio_info.info.length, 2)
        except Exception:
            pass

    track = Track(
        title=title, album=album, artist_id=artist_id,
        position=position, file_path=file_path,
        duration_seconds=duration,
    )
    db.add(track)
    await db.flush()
    await db.refresh(track)
    return _track_out(track)


@router.patch("/{track_id}", response_model=TrackOut)
async def update_track(track_id: UUID, data: TrackUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Track).where(Track.id == track_id))
    track = result.scalar_one_or_none()
    if not track:
        raise HTTPException(status_code=404, detail="Трек не знайдено")

    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(track, key, value)
    await db.flush()
    await db.refresh(track)
    return _track_out(track)


@router.delete("/{track_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_track(track_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Track).where(Track.id == track_id))
    track = result.scalar_one_or_none()
    if not track:
        raise HTTPException(status_code=404, detail="Трек не знайдено")

    # Delete audio file
    if track.file_path and os.path.exists(track.file_path):
        os.remove(track.file_path)

    await db.delete(track)


@router.get("/{track_id}/stream")
async def stream_track(track_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Track).where(Track.id == track_id))
    track = result.scalar_one_or_none()
    if not track:
        raise HTTPException(status_code=404, detail="Трек не знайдено")
    if not track.file_path or not os.path.exists(track.file_path):
        raise HTTPException(status_code=404, detail="Аудіофайл не знайдено")

    ext = Path(track.file_path).suffix.lower()
    media_types = {
        ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg",
        ".m4a": "audio/mp4", ".flac": "audio/flac", ".aac": "audio/aac",
        ".webm": "audio/webm",
    }
    return FileResponse(
        track.file_path,
        media_type=media_types.get(ext, "audio/mpeg"),
        headers={"Accept-Ranges": "bytes"},
    )


@router.post("/{track_id}/listened", response_model=TrackOut)
async def mark_listened(track_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Track).where(Track.id == track_id))
    track = result.scalar_one_or_none()
    if not track:
        raise HTTPException(status_code=404, detail="Трек не знайдено")
    track.is_listened = True
    await db.flush()
    await db.refresh(track)
    return _track_out(track)
