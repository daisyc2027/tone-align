from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class ProfileCreate(BaseModel):
    user_id:                str
    display_name:           str
    age_group:              Optional[str]   = None
    tinnitus_frequency_hz:  Optional[float] = Field(None, ge=20, le=20000)
    nearest_supported_band: Optional[str]   = None
    preferred_mode:         Optional[str]   = "passive"
    calming_style:          Optional[str]   = "nature-ambient"
    notch_depth_db:         Optional[float] = Field(20.0, ge=0, le=60)
    baseline_gsr:           Optional[float] = None
    baseline_gsr_std:       Optional[float] = None
    resting_heart_rate:     Optional[float] = None
    resting_hr_std:         Optional[float] = None
    active_gsr_mean:        Optional[float] = None
    active_hr_mean:         Optional[float] = None
    recovery_gsr_mean:      Optional[float] = None
    recovery_hr_mean:       Optional[float] = None
    calibration_completed:  Optional[int]   = 0


class ProfileUpdate(BaseModel):
    """All fields optional — only supplied fields are written to the database."""
    display_name:           Optional[str]   = None
    age_group:              Optional[str]   = None
    tinnitus_frequency_hz:  Optional[float] = Field(None, ge=20, le=20000)
    nearest_supported_band: Optional[str]   = None
    preferred_mode:         Optional[str]   = None
    calming_style:          Optional[str]   = None
    notch_depth_db:         Optional[float] = Field(None, ge=0, le=60)
    baseline_gsr:           Optional[float] = None
    baseline_gsr_std:       Optional[float] = None
    resting_heart_rate:     Optional[float] = None
    resting_hr_std:         Optional[float] = None
    active_gsr_mean:        Optional[float] = None
    active_hr_mean:         Optional[float] = None
    recovery_gsr_mean:      Optional[float] = None
    recovery_hr_mean:       Optional[float] = None
    calibration_completed:  Optional[int]   = None


class ProfileRead(BaseModel):
    id:                     int
    user_id:                str
    display_name:           str
    age_group:              Optional[str]      = None
    tinnitus_frequency_hz:  Optional[float]    = None
    nearest_supported_band: Optional[str]      = None
    preferred_mode:         Optional[str]      = None
    calming_style:          Optional[str]      = None
    notch_depth_db:         Optional[float]    = None
    baseline_gsr:           Optional[float]    = None
    baseline_gsr_std:       Optional[float]    = None
    resting_heart_rate:     Optional[float]    = None
    resting_hr_std:         Optional[float]    = None
    active_gsr_mean:        Optional[float]    = None
    active_hr_mean:         Optional[float]    = None
    recovery_gsr_mean:      Optional[float]    = None
    recovery_hr_mean:       Optional[float]    = None
    calibration_completed:  Optional[int]      = None
    created_at:             Optional[datetime] = None
    updated_at:             Optional[datetime] = None

    model_config = {"from_attributes": True}
