/**
 * deviceService — manages connections to ToneAlign ESP32 hardware.
 *
 * Three connections to two physical ESP32 boards:
 *
 *   Node 1 (Audio + Haptic ESP):
 *     - A2DP:  "ToneAlignAudio" — paired as a Bluetooth speaker in OS settings.
 *              No code needed. Browser audio routes to it automatically.
 *     - SPP:   "ToneAlign_Haptic" — Web Serial for haptic commands.
 *
 *   Node 2 (Sensor ESP):
 *     - SPP:   "ToneAlign_Sensor" — Web Serial for biometric data stream.
 *
 * When running without hardware, everything falls back to mock data.
 */

import {
  connectSensor, disconnectSensor, isSensorConnected,
  sendSensorCommand,
  connectHaptic, disconnectHaptic, isHapticConnected,
  sendHapticCommand as btSendHaptic,
} from './bluetoothService.js'

// ── Sensor ESP ──────────────────────────────────────────────────────────

/**
 * Connect to the Sensor ESP32 via Web Serial.
 *
 * @param {(data: {gsr: number, hr: number, spo2: number}) => void} onData
 *   Callback for each biometric reading. Pass useBiometrics' onHardwareData.
 */
export async function connectSensorDevice(onData) {
  try {
    const cleanup = await connectSensor(onData)
    return { connected: true, deviceName: 'ToneAlign_Sensor', cleanup }
  } catch (err) {
    console.error('[Device] Sensor connection failed:', err)
    return { connected: false }
  }
}

export async function disconnectSensorDevice() {
  await disconnectSensor()
  return { connected: false }
}

/**
 * Send a calibration burst command to the sensor ESP.
 * The ESP responds with 30 rapid biometric samples at 100ms intervals.
 */
export async function requestCalibrationBurst() {
  await sendSensorCommand('CALIBRATE')
}

// ── Haptic ESP ──────────────────────────────────────────────────────────

/**
 * Connect to the Haptic command channel on Node 1 via Web Serial.
 * (Audio connection is handled by OS Bluetooth speaker pairing — no code needed.)
 */
export async function connectHapticDevice() {
  try {
    await connectHaptic()
    return { connected: true, deviceName: 'ToneAlign_Haptic' }
  } catch (err) {
    console.error('[Device] Haptic connection failed:', err)
    return { connected: false }
  }
}

export async function disconnectHapticDevice() {
  await disconnectHaptic()
  return { connected: false }
}

/**
 * Trigger a haptic pattern on the Audio+Haptic ESP.
 *
 * @param {'pulse'|'breathe'|'alert'|'stop'} pattern
 *   - pulse:   single strong click on both motors (game feedback)
 *   - breathe: alternating L/R pulses in a breathing rhythm
 *   - alert:   double strong click (stress spike warning)
 *   - stop:    stop any active pattern
 */
export async function sendHapticCommand(pattern) {
  await btSendHaptic(`HAPTIC:${pattern}`)
}

// ── Status ──────────────────────────────────────────────────────────────

export function getConnectionStatus() {
  return {
    sensor: { connected: isSensorConnected(), name: 'ToneAlign_Sensor' },
    haptic: { connected: isHapticConnected(), name: 'ToneAlign_Haptic' },
    // Audio is an OS-level Bluetooth speaker pairing — we can't detect it
    // from the browser. The user manages it in OS Bluetooth settings.
    audio:  { name: 'ToneAlignAudio', note: 'Pair as Bluetooth speaker in OS settings' },
  }
}

// ── Legacy mock functions ───────────────────────────────────────────────

export async function getDeviceStatus(userId) {
  return { connected: false, deviceId: 'ToneAlign_Sensor' }
}

export async function getTelemetry(userId) {
  return []
}

export async function getGsrTimeline(sessionId) {
  const { mockGsrTimeline } = await import('../mock/gsrTimeline.js')
  return mockGsrTimeline
}
