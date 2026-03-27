from sqlalchemy import Column, Integer, String, Float, DateTime
from sqlalchemy.sql import func
from app.database import Base


class TrainingResult(Base):
    """
    Stores the summary result of a completed training game session.

    One row per completed game — not per individual trial.
    For per-trial detail, a future TrialEvent table could be added.

    TODO: When the adaptive training engine is integrated, store the
          recommended next difficulty level computed by the backend here.
    """

    __tablename__ = "training_results"

    id                       = Column(Integer, primary_key=True, index=True)
    session_id               = Column(String, nullable=True, index=True)  # links to ToneSession
    user_id                  = Column(String, nullable=False, index=True)
    game_type                = Column(String, nullable=False)  # e.g. "frequency_discrimination"
    score                    = Column(Integer, default=0)
    streak                   = Column(Integer, default=0)
    accuracy                 = Column(Float,   default=0.0)    # 0.0–100.0 (percentage)
    average_reaction_time_ms = Column(Float,   nullable=True)
    difficulty_reached       = Column(Integer, default=1)
    rounds_completed         = Column(Integer, default=0)
    created_at               = Column(DateTime(timezone=True), server_default=func.now())
