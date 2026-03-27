from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class SessionStart(BaseModel):
    user_id:             str
    mode:                str   = Field(..., pattern="^(passive|training)$")
    blocked_band_low_hz: Optional[float] = None
    blocked_band_high_hz:Optional[float] = None


class SessionEnd(BaseModel):
    session_id:             str
    notes:                  Optional[str]   = None
    average_gsr:            Optional[float] = None
    predicted_relief_score: Optional[float] = Field(None, ge=0.0, le=1.0)


class SessionRead(BaseModel):
    id:                     int
    session_id:             str
    user_id:                str
    mode:                   str
    status:                 str
    start_time:             Optional[datetime] = None
    end_time:               Optional[datetime] = None
    duration_seconds:       Optional[float]    = None
    blocked_band_low_hz:    Optional[float]    = None
    blocked_band_high_hz:   Optional[float]    = None
    predicted_relief_score: Optional[float]    = None
    average_gsr:            Optional[float]    = None
    notes:                  Optional[str]      = None

    model_config = {"from_attributes": True}
