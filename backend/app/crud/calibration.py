from sqlalchemy.orm import Session as DbSession
from typing import List

from app.models.calibration import CalibrationSample
from app.schemas.calibration import CalibrationSampleIn


def save_samples(
    db: DbSession,
    user_id: str,
    phase: str,
    samples: List[CalibrationSampleIn],
) -> List[CalibrationSample]:
    """Persist a batch of calibration samples for one phase."""
    records = [
        CalibrationSample(
            user_id=user_id,
            phase=phase,
            timestamp_s=s.timestamp_s,
            gsr=s.gsr,
            heart_rate=s.heart_rate,
        )
        for s in samples
    ]
    db.add_all(records)
    db.commit()
    for r in records:
        db.refresh(r)
    return records


def get_samples(db: DbSession, user_id: str, phase: str | None = None) -> List[CalibrationSample]:
    """Fetch stored calibration samples, optionally filtered by phase."""
    q = db.query(CalibrationSample).filter(CalibrationSample.user_id == user_id)
    if phase:
        q = q.filter(CalibrationSample.phase == phase)
    return q.order_by(CalibrationSample.timestamp_s).all()


def delete_samples(db: DbSession, user_id: str) -> int:
    """Delete all calibration samples for a user (for re-calibration)."""
    count = db.query(CalibrationSample).filter(
        CalibrationSample.user_id == user_id
    ).delete()
    db.commit()
    return count
