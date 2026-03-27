from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DbSession

from app.database import get_db
from app.schemas.profile import ProfileCreate, ProfileUpdate, ProfileRead
from app.crud import profile as profile_crud

router = APIRouter(prefix="/api/profile", tags=["Profile"])


@router.post("", response_model=ProfileRead, status_code=status.HTTP_201_CREATED)
def create_profile(data: ProfileCreate, db: DbSession = Depends(get_db)):
    """Create a new user profile. Returns 409 if a profile already exists for that user_id."""
    if profile_crud.get_profile(db, data.user_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A profile already exists for user_id '{data.user_id}'.",
        )
    return profile_crud.create_profile(db, data)


@router.get("/{user_id}", response_model=ProfileRead)
def get_profile(user_id: str, db: DbSession = Depends(get_db)):
    """Fetch a user profile by user_id."""
    profile = profile_crud.get_profile(db, user_id)
    if profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")
    return profile


@router.put("/{user_id}", response_model=ProfileRead)
def update_profile(user_id: str, updates: ProfileUpdate, db: DbSession = Depends(get_db)):
    """Partially update a user profile. Only supplied fields are written."""
    profile = profile_crud.update_profile(db, user_id, updates)
    if profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")
    return profile
