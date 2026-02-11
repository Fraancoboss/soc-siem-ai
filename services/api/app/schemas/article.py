import uuid
from datetime import datetime

from pydantic import BaseModel, model_validator

from app.schemas.common import PaginatedResponse


def _extract_mitre_values(entities: dict | None, key: str) -> list[str]:
    if not isinstance(entities, dict):
        return []
    raw = entities.get(key)
    if not isinstance(raw, list):
        return []
    values: list[str] = []
    for item in raw:
        if isinstance(item, str):
            value = item.strip().upper()
            if value:
                values.append(value)
        elif isinstance(item, dict):
            value = str(item.get("id", "")).strip().upper()
            if value:
                values.append(value)
    return values


class AIAnalysisOut(BaseModel):
    summary: str | None = None
    category: str = "general"
    severity_score: int = 1
    entities: dict | None = None
    mitre_tactics: list[str] = []
    mitre_techniques: list[str] = []
    model_used: str | None = None
    processed_at: datetime | None = None

    @model_validator(mode="before")
    @classmethod
    def hydrate_mitre_fields(cls, value):
        if isinstance(value, dict):
            entities = value.get("entities")
            value.setdefault(
                "mitre_tactics", _extract_mitre_values(entities, "mitre_tactics")
            )
            value.setdefault(
                "mitre_techniques", _extract_mitre_values(entities, "mitre_techniques")
            )
            return value

        entities = getattr(value, "entities", None)
        return {
            "summary": getattr(value, "summary", None),
            "category": getattr(value, "category", "general"),
            "severity_score": getattr(value, "severity_score", 1),
            "entities": entities,
            "mitre_tactics": _extract_mitre_values(entities, "mitre_tactics"),
            "mitre_techniques": _extract_mitre_values(entities, "mitre_techniques"),
            "model_used": getattr(value, "model_used", None),
            "processed_at": getattr(value, "processed_at", None),
        }

    model_config = {"from_attributes": True}


class SourceOut(BaseModel):
    id: uuid.UUID
    name: str
    url: str
    source_type: str

    model_config = {"from_attributes": True}


class TagOut(BaseModel):
    id: uuid.UUID
    name: str
    tag_type: str

    model_config = {"from_attributes": True}


class ArticleOut(BaseModel):
    id: uuid.UUID
    correlation_id: str = ""
    title: str
    url: str
    published_at: datetime | None = None
    fetched_at: datetime
    source: SourceOut | None = None
    ai_analysis: AIAnalysisOut | None = None
    tags: list[TagOut] = []

    model_config = {"from_attributes": True}


class ArticleListResponse(PaginatedResponse):
    items: list[ArticleOut]
