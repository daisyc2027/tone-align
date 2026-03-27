from sqlalchemy import Column, Integer, String, Float, DateTime, Text
from sqlalchemy.sql import func
from app.database import Base


class ToneSession(Base):
    """
    Records a single passive-relief or training session.

    Named ToneSession (not Session) to avoid a name clash with SQLAlchemy's
    own Session class when both are imported in the same module.

    TODO: When the AI generation engine is live, store the generation_id here
          so the session can be replayed or analysed post-session.
    TODO: When hardware integration is live, link telemetry samples to session_id
          so GSR/EEG streams can be reconstructed from the database.
    """

    __tablename__ = "sessions"

    id                      = Column(Integer, primary_key=True, index=True)
    session_id              = Column(String, unique=True, index=True, nullable=False)
    user_id                 = Column(String, index=True, nullable=False)
    mode                    = Column(String, nullable=False)   # "passive" | "training"
    status                  = Column(String, default="active") # "active" | "paused" | "completed"
    start_time              = Column(DateTime(timezone=True), server_default=func.now())
    end_time                = Column(DateTime(timezone=True), nullable=True)
    duration_seconds        = Column(Float,  nullable=True)
    blocked_band_low_hz     = Column(Float,  nullable=True)
    blocked_band_high_hz    = Column(Float,  nullable=True)
    predicted_relief_score  = Column(Float,  nullable=True)    # 0.0–1.0
    average_gsr             = Column(Float,  nullable=True)    # µS
    notes                   = Column(Text,   nullable=True)
