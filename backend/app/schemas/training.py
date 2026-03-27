from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class TrainingResultCreate(BaseModel):
    session_id:               Optional[str]   = None
    user_id:                  str
    game_type:                str              # e.g. "frequency_discrimination"
    score:                    int              = Field(..., ge=0)
    streak:                   int              = Field(..., ge=0)
    accuracy:                 float            = Field(..., ge=0.0, le=100.0)
    average_reaction_time_ms: Optional[float]  = Field(None, ge=0)
    difficulty_reached:       int              = Field(..., ge=1)
    rounds_completed:         int              = Field(..., ge=0)


class TrainingResultRead(BaseModel):
    id:                       int
    session_id:               Optional[str]      = None
    user_id:                  str
    game_type:                str
    score:                    int
    streak:                   int
    accuracy:                 float
    average_reaction_time_ms: Optional[float]    = None
    difficulty_reached:       int
    rounds_completed:         int
    created_at:               Optional[datetime] = None

    model_config = {"from_attributes": True}
