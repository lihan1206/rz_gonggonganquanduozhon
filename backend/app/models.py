from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    full_name = Column(String(80), nullable=False, default="")
    phone = Column(String(30), nullable=False, default="")
    role = Column(String(20), nullable=False, default="user")
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    alarms = relationship("Alarm", back_populates="creator")


class Alarm(Base):
    __tablename__ = "alarms"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(120), nullable=False)
    alarm_type = Column(String(40), nullable=False)
    source_terminal = Column(String(40), nullable=False, default="Web")
    location = Column(String(160), nullable=False)
    description = Column(Text, nullable=False)
    reporter_name = Column(String(80), nullable=False)
    reporter_phone = Column(String(30), nullable=False, default="")
    status = Column(String(20), nullable=False, default="待处理")
    image_path = Column(String(255), nullable=True)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, nullable=False, onupdate=datetime.utcnow)

    creator = relationship("User", back_populates="alarms")
    notifications = relationship("Notification", back_populates="alarm", cascade="all, delete-orphan")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    alarm_id = Column(Integer, ForeignKey("alarms.id"), nullable=True)
    title = Column(String(120), nullable=False)
    content = Column(String(255), nullable=False)
    level = Column(String(20), nullable=False, default="info")
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    alarm = relationship("Alarm", back_populates="notifications")

