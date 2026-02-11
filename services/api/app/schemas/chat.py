import uuid

from pydantic import BaseModel, Field


class ArticleChatRequest(BaseModel):
    article_id: uuid.UUID
    title: str = Field(default="", max_length=1024)
    summary: str = Field(default="")
    question: str = Field(min_length=1, max_length=2000)


class ArticleChatResponse(BaseModel):
    answer: str


class MyNewsChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)


class MyNewsChatResponse(BaseModel):
    answer: str
    model: str
    tokens_used: int


class NoteChatRequest(BaseModel):
    note_id: uuid.UUID
    question: str = Field(min_length=1, max_length=2000)


class NoteChatResponse(BaseModel):
    answer: str
    model: str
    tokens: int
