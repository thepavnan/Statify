from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.models.models import Artist
from app.schemas.schemas import (
    ArtistCreate, ArtistUpdate, ArtistResponse, ArtistDetail, TrackOut,
)

router = APIRouter(prefix="/artists", tags=["artists"])


def _track_to_out(track, base_url: str = "") -> dict:
    """Convert Track ORM to TrackOut-compatible dict."""
    return {
        "id": track.id,
        "title": track.title,
        "album": track.album,
        "position": track.position,
        "duration_seconds": track.duration_seconds,
        "file_path": track.file_path,
        "is_listened": track.is_listened,
        "artist_id": track.artist_id,
        "created_at": track.created_at,
        "audio_url": f"/api/tracks/{track.id}/stream" if track.file_path else None,
    }


@router.get("/", response_model=list[ArtistResponse])
async def list_artists(
    search: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    query = select(Artist).options(selectinload(Artist.tracks))
    if search:
        query = query.where(Artist.name.ilike(f"%{search}%"))
    query = query.order_by(Artist.name)
    result = await db.execute(query)
    artists = result.scalars().all()
    return [
        ArtistResponse(
            id=a.id, name=a.name, avatar_url=a.avatar_url,
            created_at=a.created_at, progress=a.progress,
            total_tracks=a.total_tracks, listened_tracks=a.listened_tracks,
        )
        for a in artists
    ]


@router.get("/{artist_id}", response_model=ArtistDetail)
async def get_artist(artist_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Artist).options(selectinload(Artist.tracks)).where(Artist.id == artist_id)
    )
    artist = result.scalar_one_or_none()
    if not artist:
        raise HTTPException(status_code=404, detail="Артиста не знайдено")
    return ArtistDetail(
        id=artist.id, name=artist.name, avatar_url=artist.avatar_url,
        created_at=artist.created_at, progress=artist.progress,
        total_tracks=artist.total_tracks, listened_tracks=artist.listened_tracks,
        tracks=[TrackOut(**_track_to_out(t)) for t in artist.tracks],
    )


@router.post("/", response_model=ArtistResponse, status_code=status.HTTP_201_CREATED)
async def create_artist(data: ArtistCreate, db: AsyncSession = Depends(get_db)):
    artist = Artist(name=data.name, avatar_url=data.avatar_url)
    db.add(artist)
    await db.flush()
    await db.refresh(artist, attribute_names=["tracks"])
    return ArtistResponse(
        id=artist.id, name=artist.name, avatar_url=artist.avatar_url,
        created_at=artist.created_at, progress=0.0,
        total_tracks=0, listened_tracks=0,
    )


@router.patch("/{artist_id}", response_model=ArtistResponse)
async def update_artist(artist_id: UUID, data: ArtistUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Artist).options(selectinload(Artist.tracks)).where(Artist.id == artist_id)
    )
    artist = result.scalar_one_or_none()
    if not artist:
        raise HTTPException(status_code=404, detail="Артиста не знайдено")

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(artist, key, value)
    await db.flush()
    await db.refresh(artist)
    return ArtistResponse(
        id=artist.id, name=artist.name, avatar_url=artist.avatar_url,
        created_at=artist.created_at, progress=artist.progress,
        total_tracks=artist.total_tracks, listened_tracks=artist.listened_tracks,
    )


@router.delete("/{artist_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_artist(artist_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Artist).where(Artist.id == artist_id))
    artist = result.scalar_one_or_none()
    if not artist:
        raise HTTPException(status_code=404, detail="Артиста не знайдено")
    await db.delete(artist)
