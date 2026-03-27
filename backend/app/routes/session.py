from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DbSession

from app.database import get_db
from app.schemas.session import SessionStart, SessionEnd, SessionRead
from app.crud import session as session_crud

router = APIRouter(prefix="/api/session", tags=["Session"])


@router.post("/start", response_model=SessionRead, status_code=status.HTTP_201_CREATED)
def start_session(data: SessionStart, db: DbSession = Depends(get_db)):
    """Create a new session with status='active'. Returns the session record including its generated session_id."""
    return session_crud.create_session(db, data)


@router.post("/end", response_model=SessionRead)
def end_session(data: SessionEnd, db: DbSession = Depends(get_db)):
    """
    Mark a session as completed, record end_time, and calculate duration_seconds.
    Optionally attach notes, average_gsr, and predicted_relief_score.
    """
    record = session_crud.end_session(db, data)
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    return record


# NOTE: The /history/{user_id} route MUST be registered before /{session_id}.
# FastAPI matches routes in declaration order; putting a literal segment ("history")
# after a wildcard ({session_id}) would cause "history" to be consumed as a session_id.
@router.get("/history/{user_id}", response_model=List[SessionRead])
def get_session_history(user_id: str, db: DbSession = Depends(get_db)):
    """Return all sessions for a user, sorted newest first."""
    return session_crud.get_session_history(db, user_id)


@router.get("/{session_id}", response_model=SessionRead)
def get_session(session_id: str, db: DbSession = Depends(get_db)):
    """Fetch a single session by session_id."""
    record = session_crud.get_session(db, session_id)
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    return record
