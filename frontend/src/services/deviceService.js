/**
 * deviceService — manages connections to both ToneAlign ESP32 devices.
 *
 * Two devices:
 *   1. Sensor ESP ("ToneAlign_Sensor") — streams GSR + HR biometric data
 *   2. Audio/Haptic ESP ("ToneAlign_Audio") — receives commands for audio
 *      playback control and haptic feedback triggers
 *
 * When running without hardware, falls back to mock data so the app
 * remains fully functional for development and demos.
 *
 * Integration with the rest of the app:
 *   - DevicePairing.jsx calls connectSensorDevice() / connectAudioDevice()
 *   - useBiometrics.js receives live data via the onData callback
 *   - PassiveRelief.jsx calls sendHapticCommand() for stress-spike feedback
 *   - Profile.jsx calls sendFrequencyUpdate() when tinnitus freq changes
 */

import {
  connectSensor, disconnectSensor, isSensorConnected,
  connectAudioHaptic, disconnectAudioHaptic, isAudioConnected,
  sendCommand,
} from './bluetoothService.js'
import { mockDeviceState, mockTelemetryPreview } from '../mock/deviceState.js'

// ── Sensor ESP (biometric data) ─────────────────────────────────────────

/**
 * Connect to the Sensor ESP32 via Web Serial API.
 *
 * Opens the browser's serial port picker. The user selects "ToneAlign_Sensor"
 * (must be pre-paired in OS Bluetooth settings).
 *
 * @param {(data: {gsr: number, hr: number}) => void} onData
 *   Called for each biometric reading received. Pass the onHardwareData
 *   callback from useBiometrics() here.
 *
 * @returns {Promise<{connected: boolean, deviceName: string}>}
 */
export async function connectSensorDevice(onData) {
  try {
    const cleanup = await connectSensor(onData)
    return { connected: true, deviceName: 'ToneAlign_Sensor', cleanup }
  } catch (err) {
    console.error('[Device] Sensor connection failed:', err)
    // Return mock state so the UI doesn't break
    return { ...mockDeviceState, connected: false }
  }
}

/**
 * Disconnect the Sensor ESP32.
 */
export async function disconnectSensorDevice() {
  await disconnectSensor()
  return { connected: false }
}

// ── Audio/Haptic ESP (command output) ───────────────────────────────────

/**
 * Connect to the Audio/Haptic ESP32 via Web Serial API.
 *
 * @returns {Promise<{connected: boolean, deviceName: string}>}
 */
export async function connectAudioDevice() {
  try {
    await connectAudioHaptic()
    return { connected: true, deviceName: 'ToneAlign_Audio' }
  } catch (err) {
    console.error('[Device] Audio connection failed:', err)
    return { connected: false }
  }
}

/**
 * Disconnect the Audio/Haptic ESP32.
 * Sends HAPTIC:stop and AUDIO:pause before closing the port.
 */
export async function disconnectAudioDevice() {
  await disconnectAudioHaptic()
  return { connected: false }
}

// ── Commands to Audio/Haptic ESP ────────────────────────────────────────

/**
 * Send the user's tinnitus frequency to the Audio ESP so it can update
 * any on-device audio filtering in real time.
 *
 * @param {number} frequencyHz — tinnitus center frequency in Hz
 */
export async function sendFrequencyUpdate(frequencyHz) {
  await sendCommand(`FREQ:${Math.round(frequencyHz)}`)
}

/**
 * Trigger a haptic pattern on the Audio ESP.
 *
 * @param {'pulse'|'breathe'|'alert'|'stop'} pattern
 *   - pulse:   short vibration (200ms) — used for game feedback
 *   - breathe: slow inhale/exhale rhythm — guided breathing exercise
 *   - alert:   strong double-pulse — stress spike notification
 *   - stop:    turn off haptics
 */
export async function sendHapticCommand(pattern) {
  await sendCommand(`HAPTIC:${pattern}`)
}

/**
 * Send an audio control command to the Audio ESP.
 *
 * @param {'play'|'pause'} action
 */
export async function sendAudioCommand(action) {
  await sendCommand(`AUDIO:${action}`)
}

/**
 * Set the audio volume on the Audio ESP.
 *
 * @param {number} level — 0 to 100
 */
export async function sendVolumeCommand(level) {
  await sendCommand(`AUDIO:volume:${Math.round(level)}`)
}

// ── Status queries ──────────────────────────────────────────────────────

/**
 * Get the connection status of both devices.
 */
export function getConnectionStatus() {
  return {
    sensor: { connected: isSensorConnected(), name: 'ToneAlign_Sensor' },
    audio:  { connected: isAudioConnected(),  name: 'ToneAlign_Audio' },
  }
}

// ── Legacy mock functions (used by pages that haven't been updated yet) ──

export async function getDeviceStatus(userId) {
  return { ...mockDeviceState }
}

export async function connectDevice(userId) {
  return { ...mockDeviceState, connected: true }
}

export async function disconnectDevice(userId) {
  return { ...mockDeviceState, connected: false }
}

export async function getTelemetry(userId) {
  return mockTelemetryPreview
}

export async function getGsrTimeline(sessionId) {
  const { mockGsrTimeline } = await import('../mock/gsrTimeline.js')
  return mockGsrTimeline
}
