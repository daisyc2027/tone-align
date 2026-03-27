/**
 * biometricState.js — initial fake biometric readings.
 *
 * These values represent the user's resting state at app launch.
 * useBiometrics.js uses them as starting points for simulated signal drift.
 *
 * TODO: replace with the user's calibrated baseline from the backend:
 *   GET /api/profile/{userId} → { baseline_gsr, resting_heart_rate }
 *   (fields to be added when Onboarding calibration data is stored server-side)
 *
 * TODO: replace the drift simulation entirely with real hardware data:
 *   deviceService.getTelemetry(userId) → { gsr, heartRate }
 */

export const mockBiometricState = {
  gsr:       0.38,   // µS — resting baseline from Onboarding calibration
  heartRate: 68,     // bpm — resting heart rate
}
