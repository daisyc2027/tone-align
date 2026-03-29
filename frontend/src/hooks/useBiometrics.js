/**
 * useBiometrics — provides biometric readings with personalised stress
 * classification and anomaly detection.
 *
 * Data source priority:
 *   1. Real hardware — if the Sensor ESP32 is paired via Bluetooth, live
 *      GSR + HR readings stream in through bluetoothService.connectSensor().
 *   2. Mock simulation — if no hardware is connected, values drift randomly
 *      around the user's calibration baseline (for development / demo).
 *
 * Stress classification:
 *   When the user has completed calibration (baselineGsr, activeGsrMean, etc.
 *   present on the profile), thresholds are derived from their personal data.
 *   Otherwise falls back to the generic thresholds in stressAdaptation.js.
 *
 * Anomaly detection:
 *   Uses a Modified Z-Score (z > 3.5 = anomalous) against the user's
 *   calibration std deviations. This is a lightweight client-side check.
 *   For full anomaly detection, call POST /api/calibration/check on the backend.
 *
 * Returns: { gsr, heartRate, stressLevel, isAnomaly }
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { deriveStressLevel } from '../lib/stressAdaptation.js'
import { isSensorConnected } from '../services/bluetoothService.js'

const POLL_MS = 3500  // mock drift interval (only used when no hardware)

function drift(value, min, max, noise) {
  return Math.min(max, Math.max(min, value + (Math.random() - 0.5) * noise))
}

/**
 * Derive personalised stress thresholds from calibration data.
 * Returns null if calibration is incomplete → falls back to generic thresholds.
 */
function derivePersonalisedThresholds(profile) {
  if (!profile?.calibrationCompleted || !profile.baselineGsr || !profile.activeGsrMean) {
    return null
  }
  const gsrMad = profile.baselineGsrStd ?? 0.03
  const hrMad  = profile.restingHrStd ?? 4
  return {
    gsrCalm:     profile.baselineGsr + gsrMad,
    gsrModerate: (profile.baselineGsr + profile.activeGsrMean) / 2,
    hrCalm:      (profile.restingHeartRate ?? 68) + hrMad,
    hrModerate:  ((profile.restingHeartRate ?? 68) + (profile.activeHrMean ?? 92)) / 2,
  }
}

function classifyStress(gsr, heartRate, thresholds) {
  if (!thresholds) return deriveStressLevel(gsr, heartRate)
  if (gsr > thresholds.gsrModerate || heartRate > thresholds.hrModerate) return 'high'
  if (gsr > thresholds.gsrCalm || heartRate > thresholds.hrCalm) return 'moderate'
  return 'calm'
}

/**
 * Check if a reading is anomalous using Modified Z-Score.
 * A z-score > 3.5 for either signal flags the reading.
 */
function checkAnomaly(gsr, heartRate, profile) {
  if (!profile?.calibrationCompleted || !profile.baselineGsr) return false
  const gsrDev = Math.abs(gsr - profile.baselineGsr) / (profile.baselineGsrStd || 0.03)
  const hrDev  = Math.abs(heartRate - (profile.restingHeartRate || 68)) / (profile.restingHrStd || 4)
  return gsrDev > 3.5 || hrDev > 3.5
}

export function useBiometrics(profile = null) {
  const baseGsr = profile?.baselineGsr ?? 0.38
  const baseHr  = profile?.restingHeartRate ?? 68

  const [state, setState] = useState(() => {
    const thresholds = derivePersonalisedThresholds(profile)
    return {
      gsr: baseGsr,
      heartRate: baseHr,
      stressLevel: classifyStress(baseGsr, baseHr, thresholds),
      isAnomaly: false,
    }
  })

  const profileRef = useRef(profile)
  profileRef.current = profile

  // ── Callback for real hardware data from Bluetooth ──────────────────
  // Called by bluetoothService.connectSensor() for each JSON packet.
  //
  // The sensor ESP sends: {"gsr": <raw_adc>, "hr": <bpm>, "spo2": <pct>}
  //   - gsr is a raw ADC value (0–4095). Higher = more conductance = more stress.
  //     We use the raw value directly for stress classification since the
  //     calibration baselines are also stored as raw ADC values.
  //   - hr is BPM (0 if no finger on sensor)
  //   - spo2 is blood oxygen % (0 if no finger)
  const onHardwareData = useCallback((data) => {
    const gsr       = data.gsr  // raw ADC — matches calibration baseline format
    const heartRate = data.hr > 0 ? Math.round(data.hr) : (profileRef.current?.restingHeartRate ?? 68)
    const spo2      = data.spo2 ?? 0
    const t = derivePersonalisedThresholds(profileRef.current)
    const stressLevel = classifyStress(gsr, heartRate, t)
    const isAnomaly = checkAnomaly(gsr, heartRate, profileRef.current)
    setState({ gsr, heartRate, stressLevel, isAnomaly, spo2 })
  }, [])

  // ── Mock simulation fallback ────────────────────────────────────────
  // When no Bluetooth sensor is connected, simulate slow drift around
  // the user's calibration baseline for development and demo purposes.
  const currentRef = useRef({ gsr: baseGsr, heartRate: baseHr })

  useEffect(() => {
    currentRef.current = { gsr: baseGsr, heartRate: baseHr }
  }, [baseGsr, baseHr])

  useEffect(() => {
    // Only run mock simulation if no real sensor is streaming
    // The Bluetooth service calls onHardwareData directly when connected,
    // bypassing this interval entirely.
    const id = setInterval(() => {
      if (isSensorConnected()) return  // Real data flowing — skip mock

      const prev = currentRef.current
      const newGsr = drift(prev.gsr, 0.20, 0.90, 0.04)
      const newHr  = drift(prev.heartRate, 55, 110, 3)
      currentRef.current = { gsr: newGsr, heartRate: newHr }

      const gsr       = parseFloat(newGsr.toFixed(3))
      const heartRate = Math.round(newHr)
      const t = derivePersonalisedThresholds(profileRef.current)
      const stressLevel = classifyStress(gsr, heartRate, t)
      const isAnomaly = checkAnomaly(gsr, heartRate, profileRef.current)

      setState({ gsr, heartRate, stressLevel, isAnomaly })
    }, POLL_MS)

    return () => clearInterval(id)
  }, [])

  return { ...state, onHardwareData }
}
