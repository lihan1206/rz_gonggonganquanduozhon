from __future__ import annotations

import logging
import os
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func
from sqlalchemy.orm import Session

from .config import get_settings
from .database import Base, SessionLocal, engine, get_db
from .models import Alarm, Notification, User
from .schemas import (
    AlarmCreateResponse,
    AlarmOut,
    AlarmStatusUpdate,
    LoginRequest,
    NotificationOut,
    OverviewStats,
    PagedAlarms,
    UserAdminOut,
    UserCreateRequest,
    RegisterRequest,
    TokenResponse,
    UserPublic,
    UserUpdateRequest,
)
from .security import (
    authenticate_user,
    create_access_token,
    get_current_user,
    hash_password,
    require_admin,
)

settings = get_settings()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("alarm-system")

app = FastAPI(title=settings.app_name, version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

uploads_dir = Path(settings.upload_dir)
uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")


@app.middleware("http")
async def request_logger(request, call_next):
    started_at = datetime.now(timezone.utc)
    response = await call_next(request)
    duration_ms = (datetime.now(timezone.utc) - started_at).total_seconds() * 1000
    logger.info(
        "%s %s -> %s %.2fms",
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
    )
    return response


def to_user_public(user: User) -> UserPublic:
    return UserPublic.model_validate(user)


def to_user_admin_out(user: User, alarm_count: int = 0) -> UserAdminOut:
    public = to_user_public(user)
    return UserAdminOut(**public.model_dump(), alarm_count=alarm_count)


def alarm_to_out(alarm: Alarm) -> AlarmOut:
    return AlarmOut(
        id=alarm.id,
        title=alarm.title,
        alarm_type=alarm.alarm_type,
        source_terminal=alarm.source_terminal,
        location=alarm.location,
        description=alarm.description,
        reporter_name=alarm.reporter_name,
        reporter_phone=alarm.reporter_phone,
        status=alarm.status,
        image_path=alarm.image_path,
        created_by_id=alarm.created_by_id,
        created_by_name=alarm.creator.full_name if alarm.creator else None,
        created_at=alarm.created_at,
        updated_at=alarm.updated_at,
    )


def create_notification(db: Session, alarm: Alarm | None, title: str, content: str, level: str = "info") -> Notification:
    notification = Notification(
        alarm_id=alarm.id if alarm else None,
        title=title,
        content=content,
        level=level,
        is_read=False,
    )
    db.add(notification)
    return notification


def seed_database() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        admin = db.query(User).filter(User.username == "admin").first()
        if not admin:
            admin = User(
                username="admin",
                full_name="系统管理员",
                phone="13800000000",
                role="admin",
                password_hash=hash_password("123456"),
            )
            db.add(admin)

        normal_user = db.query(User).filter(User.username == "user").first()
        if not normal_user:
            normal_user = User(
                username="user",
                full_name="普通用户",
                phone="13900000000",
                role="user",
                password_hash=hash_password("123456"),
            )
            db.add(normal_user)

        db.flush()

        if db.query(Alarm).count() == 0:
            samples = [
                ("火情报警", "火灾", "移动端", "滨江路 18 号", "地下车库发现烟雾，伴随轻微火苗，请立即处置。", "王先生", "13811112222", "待处理", admin.id),
                ("医疗急救", "急救", "Web", "长安街 100 号", "老人突发胸闷，需要救护车支援。", "李女士", "13922223333", "处理中", admin.id),
                ("盗抢警情", "治安", "Web", "人民公园北门", "有人疑似抢夺手机后逃跑。", "张先生", "13733334444", "已处理", normal_user.id),
                ("积水险情", "自然灾害", "移动端", "新城大道 88 号", "暴雨导致路面积水，请协助疏导。", "赵女士", "13644445555", "已关闭", normal_user.id),
                ("可疑人员", "治安", "Web", "南山小区 3 栋", "楼道内出现陌生人员徘徊。", "陈先生", "13555556666", "待处理", admin.id),
            ]
            for index, sample in enumerate(samples):
                alarm = Alarm(
                    title=sample[0],
                    alarm_type=sample[1],
                    source_terminal=sample[2],
                    location=sample[3],
                    description=sample[4],
                    reporter_name=sample[5],
                    reporter_phone=sample[6],
                    status=sample[7],
                    created_by_id=sample[8],
                    created_at=datetime.now(timezone.utc) - timedelta(days=index, hours=index * 2),
                    updated_at=datetime.now(timezone.utc) - timedelta(days=index, hours=index * 2),
                )
                db.add(alarm)
                db.flush()
                create_notification(
                    db,
                    alarm,
                    f"新报警：{alarm.title}",
                    f"来源 {alarm.source_terminal}，位置 {alarm.location}，当前状态 {alarm.status}",
                    "warning",
                )

        if db.query(Notification).count() == 0:
            create_notification(db, None, "系统公告", "演示数据已就绪，欢迎体验报警闭环流程。", "info")

        db.commit()
        logger.info("数据库初始化完成")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@app.on_event("startup")
def on_startup() -> None:
    seed_database()


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/register", response_model=TokenResponse)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    if db.query(User).filter(User.username == payload.username).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="用户名已存在")
    user = User(
        username=payload.username,
        full_name=payload.full_name,
        phone=payload.phone,
        role="user",
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.username)
    return TokenResponse(access_token=token, user=to_user_public(user))


@app.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = authenticate_user(db, payload.username, payload.password)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="用户名或密码错误")
    token = create_access_token(user.username)
    return TokenResponse(access_token=token, user=to_user_public(user))


@app.get("/api/auth/me", response_model=UserPublic)
def me(current_user: User = Depends(get_current_user)) -> UserPublic:
    return to_user_public(current_user)


@app.get("/api/alarms", response_model=PagedAlarms)
def list_alarms(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    keyword: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    alarm_type: str | None = Query(default=None),
    mine: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PagedAlarms:
    query = db.query(Alarm).order_by(Alarm.created_at.desc())
    if current_user.role != "admin" or mine:
        query = query.filter(Alarm.created_by_id == current_user.id)
    if keyword:
        pattern = f"%{keyword.strip()}%"
        query = query.filter(
            Alarm.title.ilike(pattern)
            | Alarm.location.ilike(pattern)
            | Alarm.reporter_name.ilike(pattern)
            | Alarm.description.ilike(pattern)
        )
    if status_filter:
        query = query.filter(Alarm.status == status_filter)
    if alarm_type:
        query = query.filter(Alarm.alarm_type == alarm_type)

    total = query.count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    return PagedAlarms(total=total, page=page, page_size=page_size, items=[alarm_to_out(item) for item in items])


@app.get("/api/alarms/{alarm_id}", response_model=AlarmOut)
def get_alarm(
    alarm_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AlarmOut:
    alarm = db.query(Alarm).filter(Alarm.id == alarm_id).first()
    if not alarm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="报警记录不存在")
    if current_user.role != "admin" and alarm.created_by_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权查看该报警")
    return alarm_to_out(alarm)


@app.post("/api/alarms", response_model=AlarmCreateResponse)
def create_alarm(
    title: Annotated[str, Form(min_length=2, max_length=120)],
    alarm_type: Annotated[str, Form(min_length=1, max_length=40)],
    source_terminal: Annotated[str, Form(max_length=40)],
    location: Annotated[str, Form(min_length=2, max_length=160)],
    description: Annotated[str, Form(min_length=5)],
    reporter_name: Annotated[str, Form(min_length=1, max_length=80)],
    reporter_phone: Annotated[str, Form(max_length=30)] = "",
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AlarmCreateResponse:
    image_path = None
    if file and file.filename:
        suffix = Path(file.filename).suffix.lower()
        safe_name = f"{datetime.now(timezone.utc).timestamp():.0f}_{os.urandom(4).hex()}{suffix}"
        target_path = uploads_dir / safe_name
        with target_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        image_path = f"/uploads/{safe_name}"

    alarm = Alarm(
        title=title,
        alarm_type=alarm_type,
        source_terminal=source_terminal,
        location=location,
        description=description,
        reporter_name=reporter_name,
        reporter_phone=reporter_phone,
        image_path=image_path,
        status="待处理",
        created_by_id=current_user.id,
    )
    db.add(alarm)
    db.flush()
    create_notification(
        db,
        alarm,
        f"收到新报警：{alarm.title}",
        f"{alarm.location} 的报警已进入待处理队列",
        "warning",
    )
    db.commit()
    return AlarmCreateResponse(id=alarm.id, message="报警已成功提交")


@app.patch("/api/alarms/{alarm_id}/status", response_model=AlarmOut)
def update_alarm_status(
    alarm_id: int,
    payload: AlarmStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> AlarmOut:
    alarm = db.query(Alarm).filter(Alarm.id == alarm_id).first()
    if not alarm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="报警记录不存在")
    old_status = alarm.status
    alarm.status = payload.status
    alarm.updated_at = datetime.now(timezone.utc)
    create_notification(
        db,
        alarm,
        f"报警状态已更新：{alarm.title}",
        f"由 {old_status} 调整为 {payload.status}",
        "success" if payload.status in {"已处理", "已关闭"} else "info",
    )
    db.commit()
    db.refresh(alarm)
    return alarm_to_out(alarm)


@app.delete("/api/alarms/{alarm_id}")
def delete_alarm(
    alarm_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict[str, str]:
    alarm = db.query(Alarm).filter(Alarm.id == alarm_id).first()
    if not alarm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="报警记录不存在")
    if alarm.image_path:
        file_path = uploads_dir / Path(alarm.image_path).name
        if file_path.exists():
            file_path.unlink()
    db.delete(alarm)
    create_notification(db, None, "报警已删除", f"编号 {alarm_id} 的报警已被管理员删除", "warning")
    db.commit()
    return {"message": "报警已删除"}


@app.get("/api/notifications", response_model=list[NotificationOut])
def list_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[NotificationOut]:
    items = db.query(Notification).order_by(Notification.created_at.desc()).limit(limit).all()
    return [NotificationOut.model_validate(item) for item in items]


@app.patch("/api/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> NotificationOut:
    item = db.query(Notification).filter(Notification.id == notification_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="通知不存在")
    item.is_read = True
    db.commit()
    db.refresh(item)
    return NotificationOut.model_validate(item)


@app.get("/api/stats/overview", response_model=OverviewStats)
def stats_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> OverviewStats:
    base_query = db.query(Alarm)
    if current_user.role != "admin":
        base_query = base_query.filter(Alarm.created_by_id == current_user.id)

    total = base_query.count()
    pending = base_query.filter(Alarm.status == "待处理").count()
    processing = base_query.filter(Alarm.status == "处理中").count()
    closed = base_query.filter(Alarm.status.in_(["已处理", "已关闭"])).count()

    type_rows = (
        base_query.with_entities(Alarm.alarm_type, func.count(Alarm.id)).group_by(Alarm.alarm_type).all()
    )
    by_type = [{"name": name, "value": count} for name, count in type_rows]

    seven_days_ago = datetime.now(timezone.utc) - timedelta(days=6)
    daily_rows = (
        base_query.with_entities(func.date(Alarm.created_at), func.count(Alarm.id))
        .filter(Alarm.created_at >= seven_days_ago)
        .group_by(func.date(Alarm.created_at))
        .order_by(func.date(Alarm.created_at))
        .all()
    )
    daily_map = {str(day): count for day, count in daily_rows}
    daily = []
    for offset in range(6, -1, -1):
        day = (datetime.now(timezone.utc) - timedelta(days=offset)).date().isoformat()
        daily.append({"date": day, "count": daily_map.get(day, 0)})

    return OverviewStats(
        total=total,
        pending=pending,
        processing=processing,
        closed=closed,
        by_type=by_type,
        daily=daily,
    )


@app.get("/api/admin/users", response_model=list[UserAdminOut])
def admin_list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> list[UserAdminOut]:
    rows = (
        db.query(User, func.count(Alarm.id).label("alarm_count"))
        .outerjoin(Alarm, Alarm.created_by_id == User.id)
        .group_by(User.id)
        .order_by(User.created_at.desc())
        .all()
    )
    return [to_user_admin_out(user=row[0], alarm_count=int(row[1])) for row in rows]


@app.post("/api/admin/users", response_model=UserAdminOut)
def admin_create_user(
    payload: UserCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> UserAdminOut:
    if db.query(User).filter(User.username == payload.username).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="用户名已存在")
    user = User(
        username=payload.username,
        full_name=payload.full_name,
        phone=payload.phone,
        role=payload.role,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return to_user_admin_out(user)


@app.patch("/api/admin/users/{user_id}", response_model=UserAdminOut)
def admin_update_user(
    user_id: int,
    payload: UserUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> UserAdminOut:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="用户不存在")
    if user.username == "admin" and payload.role != "admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="默认管理员账号不能降级")
    user.full_name = payload.full_name
    user.phone = payload.phone
    user.role = payload.role
    if payload.password:
        user.password_hash = hash_password(payload.password)
    db.commit()
    db.refresh(user)
    alarm_count = db.query(func.count(Alarm.id)).filter(Alarm.created_by_id == user.id).scalar() or 0
    return to_user_admin_out(user, int(alarm_count))


@app.delete("/api/admin/users/{user_id}")
def admin_delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict[str, str]:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="用户不存在")
    if user.username == "admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="默认管理员账号不能删除")
    if user.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="不能删除当前登录账号")
    db.delete(user)
    db.commit()
    return {"message": "用户已删除"}
