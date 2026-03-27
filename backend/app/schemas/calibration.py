from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime


class CalibrationSampleIn(BaseModel):
    """A single biometric reading from one calibration phase."""
    timestamp_s: float = Field(..., ge=0, description="Seconds since phase start")
    gsr:         float = Field(..., ge=0, description="GSR in µS")
    heart_rate:  float = Field(..., ge=0, description="Heart rate in bpm")


class CalibrationSubmit(BaseModel):
    """Full calibration payload sent at the end of onboarding."""
    user_id:          str
    resting_samples:  List[CalibrationSampleIn]
    active_samples:   List[CalibrationSampleIn]
    recovery_samples: List[CalibrationSampleIn]


class BaselineStats(BaseModel):
    """Computed baseline statistics for one signal (GSR or HR)."""
    mean:   float
    std:    float
    median: float
    mad:    float    # median absolute deviation
    q1:     float    # 25th percentile
    q3:     float    # 75th percentile
    iqr:    float    # q3 - q1


class CalibrationResult(BaseModel):
    """Returned after calibration is processed — includes baseline + anomaly thresholds."""
    user_id:             str
    resting_gsr:         BaselineStats
    resting_hr:          BaselineStats
    active_gsr_mean:     float
    active_hr_mean:      float
    recovery_gsr_mean:   float
    recovery_hr_mean:    float
    # Personalised stress thresholds derived from calibration
    gsr_calm_threshold:     float   # GSR ≤ this → calm
    gsr_moderate_threshold: float   # GSR > this → high
    hr_calm_threshold:      float   # HR ≤ this → calm
    hr_moderate_threshold:  float   # HR > this → high


class AnomalyCheckIn(BaseModel):
    """A single live reading to check for anomalies."""
    user_id:    str
    gsr:        float = Field(..., ge=0)
    heart_rate: float = Field(..., ge=0)


class AnomalyResult(BaseModel):
    """Result of anomaly detection on a single reading."""
    is_anomaly:     bool
    gsr_anomaly:    bool
    hr_anomaly:     bool
    gsr_z_score:    float    # Modified Z-score (MAD-based)
    hr_z_score:     float
    gsr_severity:   str      # "normal" | "mild" | "moderate" | "severe"
    hr_severity:    str
    stress_level:   str      # "calm" | "moderate" | "high" (personalised)
    details:        Optional[str] = None
