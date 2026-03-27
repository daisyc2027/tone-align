"""
anomaly_detector.py — Statistical anomaly detection for GSR and heart-rate
biometric signals, personalised to each user's calibration baseline.

Architecture
------------
During onboarding the user completes three calibration phases:

  1. Resting  — sit still for ~15 s → establishes baseline
  2. Active   — jumping jacks / deep breathing for ~30 s → establishes stress ceiling
  3. Recovery — rest again for ~15 s → measures recovery speed

From the resting-phase samples we compute robust statistics (median,
MAD, IQR).  These power two complementary anomaly detectors:

  • Modified Z-Score  (MAD-based) — robust to the outliers common in GSR data.
    A |z| > 3.5 is flagged as anomalous (Iglewicz & Hoaglin, 1993).
  • IQR fence — readings outside [Q1 − 1.5·IQR, Q3 + 1.5·IQR] are flagged.

A reading is considered anomalous if either method fires.

The active-phase data is used to derive personalised stress thresholds
(replacing the hardcoded constants in stressAdaptation.js):
  • gsr_calm_threshold  = resting_median + 1·MAD
  • gsr_moderate_threshold = midpoint between resting and active mean
  • Same pattern for heart rate

No external ML library is required — everything uses Python's stdlib
`statistics` module, keeping the dependency footprint minimal.
"""

from __future__ import annotations

import statistics
from dataclasses import dataclass
from typing import List, Sequence, Tuple


# ── Helpers ──────────────────────────────────────────────────────────────────

def _median(values: Sequence[float]) -> float:
    return statistics.median(values)


def _mad(values: Sequence[float]) -> float:
    """Median Absolute Deviation."""
    med = _median(values)
    return _median([abs(v - med) for v in values])


def _percentile(sorted_values: List[float], p: float) -> float:
    """Linear-interpolation percentile on a pre-sorted list (0 ≤ p ≤ 100)."""
    n = len(sorted_values)
    if n == 1:
        return sorted_values[0]
    k = (n - 1) * p / 100
    f = int(k)
    c = f + 1 if f + 1 < n else f
    d = k - f
    return sorted_values[f] + d * (sorted_values[c] - sorted_values[f])


# ── Baseline statistics ─────────────────────────────────────────────────────

@dataclass
class BaselineStats:
    mean:   float
    std:    float
    median: float
    mad:    float
    q1:     float
    q3:     float
    iqr:    float

    def to_dict(self) -> dict:
        return {
            "mean":   round(self.mean, 4),
            "std":    round(self.std, 4),
            "median": round(self.median, 4),
            "mad":    round(self.mad, 4),
            "q1":     round(self.q1, 4),
            "q3":     round(self.q3, 4),
            "iqr":    round(self.iqr, 4),
        }


def compute_baseline(values: Sequence[float]) -> BaselineStats:
    """Compute robust baseline statistics from a sequence of readings."""
    if len(values) < 3:
        # Not enough data — return degenerate stats
        v = values[0] if values else 0.0
        return BaselineStats(mean=v, std=0.0, median=v, mad=0.0,
                             q1=v, q3=v, iqr=0.0)

    vals = list(values)
    s = sorted(vals)
    mean = statistics.mean(vals)
    std  = statistics.stdev(vals) if len(vals) >= 2 else 0.0
    med  = _median(vals)
    mad  = _mad(vals)
    q1   = _percentile(s, 25)
    q3   = _percentile(s, 75)

    return BaselineStats(
        mean=mean, std=std, median=med, mad=mad,
        q1=q1, q3=q3, iqr=q3 - q1,
    )


# ── Anomaly detection ───────────────────────────────────────────────────────

# Scaling constant for Modified Z-Score (0.6745 = Φ⁻¹(0.75), makes MAD
# comparable to standard deviation for normally-distributed data).
_K = 0.6745

# Thresholds for modified z-score severity
_MILD_Z     = 2.0
_MODERATE_Z = 3.0
_SEVERE_Z   = 3.5


def _modified_z_score(value: float, baseline: BaselineStats) -> float:
    """
    Modified Z-Score: (value − median) / (MAD / 0.6745).
    Returns 0.0 if MAD is zero (all baseline values identical).
    """
    if baseline.mad < 1e-9:
        # Fallback to standard z-score if MAD is effectively zero
        if baseline.std < 1e-9:
            return 0.0
        return abs(value - baseline.mean) / baseline.std
    return abs(value - baseline.median) / (baseline.mad / _K)


def _iqr_anomaly(value: float, baseline: BaselineStats) -> bool:
    """Tukey fence: flag if value is outside [Q1 − 1.5·IQR, Q3 + 1.5·IQR]."""
    margin = 1.5 * baseline.iqr
    return value < (baseline.q1 - margin) or value > (baseline.q3 + margin)


def _severity(z: float) -> str:
    if z >= _SEVERE_Z:
        return "severe"
    if z >= _MODERATE_Z:
        return "moderate"
    if z >= _MILD_Z:
        return "mild"
    return "normal"


@dataclass
class AnomalyResult:
    is_anomaly:   bool
    gsr_anomaly:  bool
    hr_anomaly:   bool
    gsr_z_score:  float
    hr_z_score:   float
    gsr_severity: str
    hr_severity:  str
    stress_level: str
    details:      str | None = None

    def to_dict(self) -> dict:
        return {
            "is_anomaly":   self.is_anomaly,
            "gsr_anomaly":  self.gsr_anomaly,
            "hr_anomaly":   self.hr_anomaly,
            "gsr_z_score":  round(self.gsr_z_score, 3),
            "hr_z_score":   round(self.hr_z_score, 3),
            "gsr_severity": self.gsr_severity,
            "hr_severity":  self.hr_severity,
            "stress_level": self.stress_level,
            "details":      self.details,
        }


def detect_anomaly(
    gsr: float,
    heart_rate: float,
    gsr_baseline: BaselineStats,
    hr_baseline: BaselineStats,
    gsr_calm_threshold: float,
    gsr_moderate_threshold: float,
    hr_calm_threshold: float,
    hr_moderate_threshold: float,
) -> AnomalyResult:
    """
    Check a single biometric reading against the user's personalised baseline.

    Returns an AnomalyResult with per-signal z-scores, severity labels,
    a composite anomaly flag, and a personalised stress level.
    """
    gsr_z = _modified_z_score(gsr, gsr_baseline)
    hr_z  = _modified_z_score(heart_rate, hr_baseline)

    gsr_flag = gsr_z >= _SEVERE_Z or _iqr_anomaly(gsr, gsr_baseline)
    hr_flag  = hr_z >= _SEVERE_Z or _iqr_anomaly(heart_rate, hr_baseline)

    # Personalised stress classification using calibration-derived thresholds
    if gsr > gsr_moderate_threshold or heart_rate > hr_moderate_threshold:
        stress = "high"
    elif gsr > gsr_calm_threshold or heart_rate > hr_calm_threshold:
        stress = "moderate"
    else:
        stress = "calm"

    details_parts = []
    if gsr_flag:
        details_parts.append(f"GSR {gsr:.3f} µS is anomalous (z={gsr_z:.1f})")
    if hr_flag:
        details_parts.append(f"HR {heart_rate:.0f} bpm is anomalous (z={hr_z:.1f})")

    return AnomalyResult(
        is_anomaly=gsr_flag or hr_flag,
        gsr_anomaly=gsr_flag,
        hr_anomaly=hr_flag,
        gsr_z_score=gsr_z,
        hr_z_score=hr_z,
        gsr_severity=_severity(gsr_z),
        hr_severity=_severity(hr_z),
        stress_level=stress,
        details="; ".join(details_parts) if details_parts else None,
    )


# ── Threshold derivation ────────────────────────────────────────────────────

@dataclass
class PersonalisedThresholds:
    gsr_calm:     float
    gsr_moderate: float
    hr_calm:      float
    hr_moderate:  float

    def to_dict(self) -> dict:
        return {
            "gsr_calm_threshold":     round(self.gsr_calm, 4),
            "gsr_moderate_threshold": round(self.gsr_moderate, 4),
            "hr_calm_threshold":      round(self.hr_calm, 4),
            "hr_moderate_threshold":  round(self.hr_moderate, 4),
        }


def derive_thresholds(
    resting_gsr: BaselineStats,
    resting_hr: BaselineStats,
    active_gsr_mean: float,
    active_hr_mean: float,
) -> PersonalisedThresholds:
    """
    Derive personalised calm/moderate/high stress thresholds from calibration
    data.  The calm boundary sits 1 MAD above the resting median; the moderate
    boundary is the midpoint between resting median and active-phase mean.
    """
    gsr_mad_safe = max(resting_gsr.mad, 0.01)  # floor to avoid degenerate case
    hr_mad_safe  = max(resting_hr.mad, 1.0)

    return PersonalisedThresholds(
        gsr_calm=resting_gsr.median + gsr_mad_safe,
        gsr_moderate=(resting_gsr.median + active_gsr_mean) / 2,
        hr_calm=resting_hr.median + hr_mad_safe,
        hr_moderate=(resting_hr.median + active_hr_mean) / 2,
    )
