from sqlalchemy import Column, Integer, String, Float, DateTime
from sqlalchemy.sql import func
from app.database import Base


class UserProfile(Base):
    """
    Stores the user's tinnitus configuration and app preferences.

    TODO: When hardware integration is added, link this profile to a device_id
          so the headband auto-loads the correct notch settings on connect.
    TODO: When AI generation is integrated, use tinnitus_frequency_hz and
          calming_style as inputs to the MusicGen generation parameters.
    """

    __tablename__ = "user_profiles"

    id                      = Column(Integer, primary_key=True, index=True)
    user_id                 = Column(String, unique=True, index=True, nullable=False)
    display_name            = Column(String, nullable=False)
    age_group               = Column(String, nullable=True)
    tinnitus_frequency_hz   = Column(Float,  nullable=True)
    nearest_supported_band  = Column(String, nullable=True)
    preferred_mode          = Column(String, default="passive")  # "passive" | "training"
    calming_style           = Column(String, default="nature-ambient")
    notch_depth_db          = Column(Float,  default=20.0)

    # Baseline calibration data (populated during onboarding)
    baseline_gsr            = Column(Float,  nullable=True)   # µS — resting GSR mean
    baseline_gsr_std        = Column(Float,  nullable=True)   # µS — resting GSR std dev
    resting_heart_rate      = Column(Float,  nullable=True)   # bpm — resting HR mean
    resting_hr_std          = Column(Float,  nullable=True)   # bpm — resting HR std dev
    active_gsr_mean         = Column(Float,  nullable=True)   # µS — GSR mean during activity
    active_hr_mean          = Column(Float,  nullable=True)   # bpm — HR mean during activity
    recovery_gsr_mean       = Column(Float,  nullable=True)   # µS — GSR mean during recovery
    recovery_hr_mean        = Column(Float,  nullable=True)   # bpm — HR mean during recovery
    calibration_completed   = Column(Integer, default=0)      # 0 = not done, 1 = done

    created_at              = Column(DateTime(timezone=True), server_default=func.now())
    updated_at              = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
