/**
 * calibrationService — wraps POST /api/calibration/baseline and /api/calibration/check
 *
 * TODO: Replace mock returns with real fetch calls to the backend.
 */

// POST /api/calibration/baseline
export async function submitCalibration(payload) {
  // TODO: return fetch('/api/calibration/baseline', {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json' },
  //   body: JSON.stringify(payload),
  // }).then(r => r.json())

  // Mock: compute simple stats from samples
  const restGsr = payload.resting_samples.map(s => s.gsr)
  const restHr  = payload.resting_samples.map(s => s.heart_rate)
  const mean = arr => arr.reduce((a, b) => a + b, 0) / arr.length
  const std  = arr => {
    const m = mean(arr)
    return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length)
  }

  const restGsrMean = mean(restGsr)
  const restHrMean  = mean(restHr)
  const activeGsrMean  = mean(payload.active_samples.map(s => s.gsr))
  const activeHrMean   = mean(payload.active_samples.map(s => s.heart_rate))
  const recoveryGsrMean = payload.recovery_samples.length
    ? mean(payload.recovery_samples.map(s => s.gsr))
    : restGsrMean
  const recoveryHrMean = payload.recovery_samples.length
    ? mean(payload.recovery_samples.map(s => s.heart_rate))
    : restHrMean

  return {
    user_id: payload.user_id,
    resting_gsr: { mean: restGsrMean, std: std(restGsr), median: restGsrMean, mad: 0.02, q1: restGsrMean - 0.03, q3: restGsrMean + 0.03, iqr: 0.06 },
    resting_hr:  { mean: restHrMean,  std: std(restHr),  median: restHrMean,  mad: 2,    q1: restHrMean - 3,    q3: restHrMean + 3,    iqr: 6 },
    active_gsr_mean: activeGsrMean,
    active_hr_mean: activeHrMean,
    recovery_gsr_mean: recoveryGsrMean,
    recovery_hr_mean: recoveryHrMean,
    gsr_calm_threshold: restGsrMean + 0.04,
    gsr_moderate_threshold: (restGsrMean + activeGsrMean) / 2,
    hr_calm_threshold: restHrMean + 4,
    hr_moderate_threshold: (restHrMean + activeHrMean) / 2,
  }
}

// POST /api/calibration/check
export async function checkAnomaly(userId, gsr, heartRate) {
  // TODO: return fetch('/api/calibration/check', {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json' },
  //   body: JSON.stringify({ user_id: userId, gsr, heart_rate: heartRate }),
  // }).then(r => r.json())

  return {
    is_anomaly: false,
    gsr_anomaly: false,
    hr_anomaly: false,
    gsr_z_score: 0.5,
    hr_z_score: 0.3,
    gsr_severity: 'normal',
    hr_severity: 'normal',
    stress_level: 'calm',
    details: null,
  }
}
