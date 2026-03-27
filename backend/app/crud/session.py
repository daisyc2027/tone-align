import uuid
from datetime import datetime, timezone
from typing import Optional, List

from sqlalchemy.orm import Session as DbSession

from app.models.session import ToneSession
from app.schemas.session import SessionStart, SessionEnd


def create_session(db: DbSession, data: SessionStart) -> ToneSession:
    record = ToneSession(
        session_id=f"sess_{uuid.uuid4().hex[:12]}",
        user_id=data.user_id,
        mode=data.mode,
        status="active",
        blocked_band_low_hz=data.blocked_band_low_hz,
        blocked_band_high_hz=data.blocked_band_high_hz,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def end_session(db: DbSession, data: SessionEnd) -> Optional[ToneSession]:
    record = db.query(ToneSession).filter(ToneSession.session_id == data.session_id).first()
    if record is None:
        return None

    now = datetime.now(timezone.utc)
    record.status   = "completed"
    record.end_time = now

    # Calculate duration from start_time if available
    if record.start_time is not None:
        start = record.start_time
        if start.tzinfo is None:
            start = start.replace(tzinfo=timezone.utc)
        record.duration_seconds = round((now - start).total_seconds(), 1)

    if data.notes is not None:
        record.notes = data.notes
    if data.average_gsr is not None:
        record.average_gsr = data.average_gsr
    if data.predicted_relief_score is not None:
        record.predicted_relief_score = data.predicted_relief_score

    db.commit()
    db.refresh(record)
    return record


def get_session(db: DbSession, session_id: str) -> Optional[ToneSession]:
    return db.query(ToneSession).filter(ToneSession.session_id == session_id).first()


def get_session_history(db: DbSession, user_id: str) -> List[ToneSession]:
    return (
        db.query(ToneSession)
        .filter(ToneSession.user_id == user_id)
        .order_by(ToneSession.start_time.desc())
        .all()
    )
