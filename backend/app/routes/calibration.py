"""
Calibration routes — process onboarding biometric data and provide
real-time anomaly detection during live sessions.

POST /api/calibration/baseline  — submit all calibration samples, compute
                                   baseline stats, persist to profile
POST /api/calibration/check     — check a single live reading for anomalies
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DbSession

from app.database import get_db
from app.crud import calibration as cal_crud, profile as profile_crud
from app.schemas.calibration import (
    CalibrationSubmit, CalibrationResult, AnomalyCheckIn, AnomalyResult,
    BaselineStats as BaselineStatsSchema,
)
from app.schemas.profile import ProfileUpdate
from app.ml.anomaly_detector import (
    compute_baseline, derive_thresholds, detect_anomaly,
)

router = APIRouter(prefix="/api/calibration", tags=["Calibration"])


@router.post("/baseline", response_model=CalibrationResult, status_code=status.HTTP_201_CREATED)
def submit_calibration(data: CalibrationSubmit, db: DbSession = Depends(get_db)):
    """
    Accept the full calibration payload (resting + active + recovery samples),
    compute baseline statistics, derive personalised stress thresholds, and
    update the user profile.
    """
    # Validate we have enough samples
    if len(data.resting_samples) < 3:
        raise HTTPException(status_code=400, detail="Need at least 3 resting samples.")
    if len(data.active_samples) < 3:
        raise HTTPException(status_code=400, detail="Need at least 3 active samples.")

    # Clear any previous calibration data for this user
    cal_crud.delete_samples(db, data.user_id)

    # Persist raw samples
    cal_crud.save_samples(db, data.user_id, "resting",  data.resting_samples)
    cal_crud.save_samples(db, data.user_id, "active",   data.active_samples)
    cal_crud.save_samples(db, data.user_id, "recovery", data.recovery_samples)

    # Compute baselines from resting phase
    resting_gsr_vals = [s.gsr for s in data.resting_samples]
    resting_hr_vals  = [s.heart_rate for s in data.resting_samples]
    resting_gsr = compute_baseline(resting_gsr_vals)
    resting_hr  = compute_baseline(resting_hr_vals)

    # Active and recovery means
    active_gsr_mean  = sum(s.gsr for s in data.active_samples) / len(data.active_samples)
    active_hr_mean   = sum(s.heart_rate for s in data.active_samples) / len(data.active_samples)
    recovery_gsr_mean = (
        sum(s.gsr for s in data.recovery_samples) / len(data.recovery_samples)
        if data.recovery_samples else resting_gsr.mean
    )
    recovery_hr_mean = (
        sum(s.heart_rate for s in data.recovery_samples) / len(data.recovery_samples)
        if data.recovery_samples else resting_hr.mean
    )

    # Derive personalised thresholds
    thresholds = derive_thresholds(resting_gsr, resting_hr, active_gsr_mean, active_hr_mean)

    # Update user profile with calibration results
    profile_crud.update_profile(db, data.user_id, ProfileUpdate(
        baseline_gsr=round(resting_gsr.mean, 4),
        baseline_gsr_std=round(resting_gsr.std, 4),
        resting_heart_rate=round(resting_hr.mean, 2),
        resting_hr_std=round(resting_hr.std, 2),
        active_gsr_mean=round(active_gsr_mean, 4),
        active_hr_mean=round(active_hr_mean, 2),
        recovery_gsr_mean=round(recovery_gsr_mean, 4),
        recovery_hr_mean=round(recovery_hr_mean, 2),
        calibration_completed=1,
    ))

    return CalibrationResult(
        user_id=data.user_id,
        resting_gsr=BaselineStatsSchema(**resting_gsr.to_dict()),
        resting_hr=BaselineStatsSchema(**resting_hr.to_dict()),
        active_gsr_mean=round(active_gsr_mean, 4),
        active_hr_mean=round(active_hr_mean, 2),
        recovery_gsr_mean=round(recovery_gsr_mean, 4),
        recovery_hr_mean=round(recovery_hr_mean, 2),
        **thresholds.to_dict(),
    )


@router.post("/check", response_model=AnomalyResult)
def check_anomaly(data: AnomalyCheckIn, db: DbSession = Depends(get_db)):
    """
    Check a single live biometric reading against the user's calibration
    baseline.  Returns anomaly flags, severity, and personalised stress level.
    """
    profile = profile_crud.get_profile(db, data.user_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found.")
    if not profile.calibration_completed:
        raise HTTPException(status_code=400, detail="Calibration not yet completed.")

    # Reconstruct baseline stats from stored profile fields + raw samples
    resting_samples = cal_crud.get_samples(db, data.user_id, "resting")
    if len(resting_samples) < 3:
        raise HTTPException(status_code=400, detail="Insufficient calibration data.")

    gsr_baseline = compute_baseline([s.gsr for s in resting_samples])
    hr_baseline  = compute_baseline([s.heart_rate for s in resting_samples])

    # Derive thresholds from stored profile data
    thresholds = derive_thresholds(
        gsr_baseline, hr_baseline,
        profile.active_gsr_mean or gsr_baseline.mean * 1.5,
        profile.active_hr_mean or hr_baseline.mean * 1.3,
    )

    result = detect_anomaly(
        data.gsr, data.heart_rate,
        gsr_baseline, hr_baseline,
        thresholds.gsr_calm, thresholds.gsr_moderate,
        thresholds.hr_calm, thresholds.hr_moderate,
    )

    return AnomalyResult(**result.to_dict())
