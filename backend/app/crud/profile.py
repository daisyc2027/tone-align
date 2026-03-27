from sqlalchemy.orm import Session as DbSession
from typing import Optional

from app.models.profile import UserProfile
from app.schemas.profile import ProfileCreate, ProfileUpdate


def get_profile(db: DbSession, user_id: str) -> Optional[UserProfile]:
    return db.query(UserProfile).filter(UserProfile.user_id == user_id).first()


def create_profile(db: DbSession, data: ProfileCreate) -> UserProfile:
    record = UserProfile(**data.model_dump())
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def update_profile(db: DbSession, user_id: str, updates: ProfileUpdate) -> Optional[UserProfile]:
    record = get_profile(db, user_id)
    if record is None:
        return None
    for field, value in updates.model_dump(exclude_unset=True).items():
        setattr(record, field, value)
    db.commit()
    db.refresh(record)
    return record
