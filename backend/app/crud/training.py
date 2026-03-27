from typing import List

from sqlalchemy.orm import Session as DbSession

from app.models.training import TrainingResult
from app.schemas.training import TrainingResultCreate


def create_training_result(db: DbSession, data: TrainingResultCreate) -> TrainingResult:
    record = TrainingResult(**data.model_dump())
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def get_training_history(db: DbSession, user_id: str) -> List[TrainingResult]:
    return (
        db.query(TrainingResult)
        .filter(TrainingResult.user_id == user_id)
        .order_by(TrainingResult.created_at.desc())
        .all()
    )
