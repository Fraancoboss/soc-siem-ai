import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class NoteCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    content_markdown: str = Field(default="")


class NoteUpdateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    content_markdown: str = Field(default="")
    tags: list[str] = Field(default_factory=list)


class NoteLinkArticleRequest(BaseModel):
    article_id: uuid.UUID


class NoteAttachmentOut(BaseModel):
    id: uuid.UUID
    file_path: str
    file_name: str
    mime_type: str
    created_at: datetime | None = None


class LinkedNoteArticleOut(BaseModel):
    id: uuid.UUID
    title: str
    url: str
    published_at: datetime | None = None
    severity: int


class NoteSummaryOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    content_markdown: str
    tags: list[str]
    linked_article_ids: list[uuid.UUID]
    created_at: datetime | None = None
    updated_at: datetime | None = None


class NoteDetailOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    content_markdown: str
    tags: list[str]
    linked_articles: list[LinkedNoteArticleOut]
    attachments: list[NoteAttachmentOut]
    created_at: datetime | None = None
    updated_at: datetime | None = None


class NoteTagStatOut(BaseModel):
    name: str
    count: int


class NotesStatsResponse(BaseModel):
    top_tags: list[NoteTagStatOut]
