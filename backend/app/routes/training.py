from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from app.database import get_db
from app.schemas.training import TrainingResultCreate, TrainingResultRead
from app.crud import training as training_crud

router = APIRouter(prefix="/api/training", tags=["Training"])


@router.post("/result", response_model=TrainingResultRead, status_code=201)
def create_training_result(data: TrainingResultCreate, db: DbSession = Depends(get_db)):
    """
    Save the summary result of a completed training game session.

    TODO: When the adaptive training engine is integrated, call the adaptation
          service here to compute recommended difficulty for the next session
          and return it alongside the saved result.
    """
    return training_crud.create_training_result(db, data)


@router.get("/history/{user_id}", response_model=List[TrainingResultRead])
def get_training_history(user_id: str, db: DbSession = Depends(get_db)):
    """Return all training results for a user, sorted newest first."""
    return training_crud.get_training_history(db, user_id)
