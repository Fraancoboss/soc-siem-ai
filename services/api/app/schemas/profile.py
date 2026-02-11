import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class UserProfileUpsertRequest(BaseModel):
    role: str = Field(default="", max_length=120)
    stack: str = Field(default="", max_length=2000)
    sector: str = Field(default="", max_length=120)
    interests: str = Field(default="", max_length=2000)


class UserProfileOut(BaseModel):
    id: uuid.UUID | None = None
    user_id: uuid.UUID
    role: str = ""
    stack: str = ""
    sector: str = ""
    interests: str = ""
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}
