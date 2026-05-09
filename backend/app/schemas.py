from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


RoleLiteral = Literal["admin", "user"]
StatusLiteral = Literal["待处理", "处理中", "已处理", "已关闭"]


class UserPublic(BaseModel):
    id: int
    username: str
    full_name: str
    phone: str
    role: RoleLiteral
    created_at: datetime

    model_config = {"from_attributes": True}


class UserAdminOut(UserPublic):
    alarm_count: int = 0


class UserCreateRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6, max_length=50)
    full_name: str = Field(min_length=1, max_length=80)
    phone: str = Field(default="", max_length=30)
    role: RoleLiteral = "user"


class UserUpdateRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=80)
    phone: str = Field(default="", max_length=30)
    role: RoleLiteral = "user"
    password: str | None = Field(default=None, min_length=6, max_length=50)


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6, max_length=50)
    full_name: str = Field(min_length=1, max_length=80)
    phone: str = Field(default="", max_length=30)


class LoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6, max_length=50)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class AlarmCreateResponse(BaseModel):
    id: int
    message: str


class AlarmBase(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    alarm_type: str = Field(min_length=1, max_length=40)
    source_terminal: str = Field(default="Web", max_length=40)
    location: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=5)
    reporter_name: str = Field(min_length=1, max_length=80)
    reporter_phone: str = Field(default="", max_length=30)


class AlarmOut(BaseModel):
    id: int
    title: str
    alarm_type: str
    source_terminal: str
    location: str
    description: str
    reporter_name: str
    reporter_phone: str
    status: StatusLiteral
    image_path: str | None
    created_by_id: int | None
    created_by_name: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AlarmStatusUpdate(BaseModel):
    status: StatusLiteral


class NotificationOut(BaseModel):
    id: int
    alarm_id: int | None
    title: str
    content: str
    level: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class OverviewStats(BaseModel):
    total: int
    pending: int
    processing: int
    closed: int
    by_type: list[dict[str, int | str]]
    daily: list[dict[str, int | str]]


class PagedAlarms(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[AlarmOut]
