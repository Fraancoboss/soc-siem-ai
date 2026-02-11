import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.database import get_db
from app.dependencies.auth_user import require_authenticated_user
from app.models import AnalystNote, Article, NoteArticle, NoteTag, User
from app.schemas.notes import (
    LinkedNoteArticleOut,
    NoteCreateRequest,
    NoteDetailOut,
    NoteLinkArticleRequest,
    NoteSummaryOut,
    NotesStatsResponse,
    NoteTagStatOut,
    NoteUpdateRequest,
)

router = APIRouter(prefix="/notes", tags=["notes"])


def _normalize_tags(tags: list[str]) -> list[str]:
    unique: list[str] = []
    seen: set[str] = set()
    for tag in tags:
        normalized = tag.strip().lower()
        if not normalized or normalized in seen:
            continue
        seen.add(normalized)
        unique.append(normalized)
    return unique


def _note_summary_out(note: AnalystNote) -> NoteSummaryOut:
    return NoteSummaryOut(
        id=note.id,
        user_id=note.user_id,
        title=note.title,
        content_markdown=note.content_markdown,
        tags=[tag.tag for tag in note.tags],
        linked_article_ids=[item.article_id for item in note.linked_articles],
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


def _note_detail_out(note: AnalystNote) -> NoteDetailOut:
    linked_articles = [
        LinkedNoteArticleOut(
            id=item.article.id,
            title=item.article.title,
            url=item.article.url,
            published_at=item.article.published_at,
            severity=int(item.article.ai_analysis.severity_score if item.article.ai_analysis else 0),
        )
        for item in note.linked_articles
        if item.article is not None
    ]

    attachments = [
        {
            "id": attachment.id,
            "file_path": attachment.file_path,
            "file_name": attachment.file_name,
            "mime_type": attachment.mime_type,
            "created_at": attachment.created_at,
        }
        for attachment in note.attachments
    ]

    return NoteDetailOut(
        id=note.id,
        user_id=note.user_id,
        title=note.title,
        content_markdown=note.content_markdown,
        tags=[tag.tag for tag in note.tags],
        linked_articles=linked_articles,
        attachments=attachments,
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


async def _load_note_for_user(
    db: AsyncSession,
    note_id: uuid.UUID,
    user_id: uuid.UUID,
) -> AnalystNote | None:
    return (
        await db.execute(
            select(AnalystNote)
            .execution_options(populate_existing=True)
            .options(
                joinedload(AnalystNote.tags),
                joinedload(AnalystNote.attachments),
                joinedload(AnalystNote.linked_articles)
                .joinedload(NoteArticle.article)
                .joinedload(Article.ai_analysis),
            )
            .where(AnalystNote.id == note_id, AnalystNote.user_id == user_id)
        )
    ).unique().scalar_one_or_none()


@router.get("", response_model=list[NoteSummaryOut])
async def list_notes(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    notes = (
        await db.execute(
            select(AnalystNote)
            .options(
                joinedload(AnalystNote.tags),
                joinedload(AnalystNote.linked_articles),
            )
            .where(AnalystNote.user_id == current_user.id)
            .order_by(AnalystNote.updated_at.desc(), AnalystNote.created_at.desc())
        )
    ).unique().scalars().all()

    return [_note_summary_out(note) for note in notes]


@router.get("/stats", response_model=NotesStatsResponse)
async def notes_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    rows = (
        await db.execute(
            select(
                func.lower(NoteTag.tag).label("tag_name"),
                func.count(NoteTag.id).label("tag_count"),
            )
            .join(AnalystNote, NoteTag.note_id == AnalystNote.id)
            .where(AnalystNote.user_id == current_user.id)
            .group_by(func.lower(NoteTag.tag))
            .order_by(func.count(NoteTag.id).desc(), func.lower(NoteTag.tag).asc())
            .limit(5)
        )
    ).all()

    return NotesStatsResponse(
        top_tags=[NoteTagStatOut(name=str(name), count=int(count)) for name, count in rows]
    )


@router.post("", response_model=NoteDetailOut)
async def create_note(
    payload: NoteCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    note = AnalystNote(
        user_id=current_user.id,
        title=payload.title.strip(),
        content_markdown=payload.content_markdown,
    )
    db.add(note)
    await db.flush()

    loaded = await _load_note_for_user(db, note.id, current_user.id)
    if loaded is None:
        raise HTTPException(status_code=500, detail="Failed to load created note")
    return _note_detail_out(loaded)


@router.get("/{note_id}", response_model=NoteDetailOut)
async def get_note(
    note_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    note = await _load_note_for_user(db, note_id, current_user.id)
    if note is None:
        raise HTTPException(status_code=404, detail="Note not found")
    return _note_detail_out(note)


@router.put("/{note_id}", response_model=NoteDetailOut)
async def update_note(
    note_id: uuid.UUID,
    payload: NoteUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    note = await _load_note_for_user(db, note_id, current_user.id)
    if note is None:
        raise HTTPException(status_code=404, detail="Note not found")

    note.title = payload.title.strip()
    note.content_markdown = payload.content_markdown

    note.tags.clear()
    for tag in _normalize_tags(payload.tags):
        note.tags.append(NoteTag(tag=tag))

    await db.flush()
    reloaded = await _load_note_for_user(db, note_id, current_user.id)
    if reloaded is None:
        raise HTTPException(status_code=500, detail="Failed to load updated note")
    return _note_detail_out(reloaded)


@router.delete("/{note_id}")
async def delete_note(
    note_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    note = await _load_note_for_user(db, note_id, current_user.id)
    if note is None:
        raise HTTPException(status_code=404, detail="Note not found")

    await db.delete(note)
    await db.flush()
    return {"ok": True}


@router.post("/{note_id}/articles", response_model=NoteDetailOut)
async def link_article_to_note(
    note_id: uuid.UUID,
    payload: NoteLinkArticleRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    note = await _load_note_for_user(db, note_id, current_user.id)
    if note is None:
        raise HTTPException(status_code=404, detail="Note not found")

    article = (
        await db.execute(select(Article).where(Article.id == payload.article_id))
    ).scalar_one_or_none()
    if article is None:
        raise HTTPException(status_code=404, detail="Article not found")

    existing_link = (
        await db.execute(
            select(NoteArticle).where(
                NoteArticle.note_id == note.id,
                NoteArticle.article_id == payload.article_id,
            )
        )
    ).scalar_one_or_none()

    if existing_link is None:
        db.add(NoteArticle(note_id=note.id, article_id=payload.article_id))
        await db.flush()

    reloaded = await _load_note_for_user(db, note_id, current_user.id)
    if reloaded is None:
        raise HTTPException(status_code=500, detail="Failed to load updated note")
    return _note_detail_out(reloaded)


@router.delete("/{note_id}/articles/{article_id}", response_model=NoteDetailOut)
async def unlink_article_from_note(
    note_id: uuid.UUID,
    article_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    note = await _load_note_for_user(db, note_id, current_user.id)
    if note is None:
        raise HTTPException(status_code=404, detail="Note not found")

    link = (
        await db.execute(
            select(NoteArticle).where(
                NoteArticle.note_id == note.id,
                NoteArticle.article_id == article_id,
            )
        )
    ).scalar_one_or_none()
    if link is None:
        raise HTTPException(status_code=404, detail="Linked article not found")

    await db.delete(link)
    await db.flush()

    reloaded = await _load_note_for_user(db, note_id, current_user.id)
    if reloaded is None:
        raise HTTPException(status_code=500, detail="Failed to load updated note")
    return _note_detail_out(reloaded)
