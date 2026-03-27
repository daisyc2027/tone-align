"""
CalibrationSample — stores individual biometric readings captured during
the onboarding calibration phases (resting, active, recovery).

These raw samples feed the anomaly detection model: the ML module computes
per-user baseline statistics from them and uses those to flag anomalous
readings during live sessions.
"""

from sqlalchemy import Column, Integer, String, Float, DateTime
from sqlalchemy.sql import func
from app.database import Base


class CalibrationSample(Base):
    __tablename__ = "calibration_samples"

    id          = Column(Integer, primary_key=True, index=True)
    user_id     = Column(String, index=True, nullable=False)
    phase       = Column(String, nullable=False)    # "resting" | "active" | "recovery"
    timestamp_s = Column(Float,  nullable=False)    # seconds since phase start
    gsr         = Column(Float,  nullable=False)    # µS
    heart_rate  = Column(Float,  nullable=False)    # bpm
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
