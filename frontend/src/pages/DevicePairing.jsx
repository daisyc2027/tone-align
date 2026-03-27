/**
 * DevicePairing — manage connections to both ToneAlign ESP32 devices.
 *
 * Two devices:
 *   1. Sensor ESP ("ToneAlign_Sensor") — streams GSR + HR biometric data
 *   2. Audio/Haptic ESP ("ToneAlign_Audio") — receives commands for audio
 *      playback and haptic feedback
 *
 * Each device is paired separately via the Web Serial API port picker.
 * The browser remembers paired devices, so subsequent connections are faster.
 *
 * Prerequisites:
 *   - Chrome 89+ (Web Serial API)
 *   - Both ESPs paired in OS Bluetooth settings first
 *   - HTTPS or localhost (Web Serial requires secure context)
 */

import { useState } from 'react'
import Header from '../layout/Header.jsx'
import { Bluetooth, WifiOff, Activity, Volume2, Vibrate, Heart } from 'lucide-react'
import {
  connectSensorDevice, disconnectSensorDevice,
  connectAudioDevice, disconnectAudioDevice,
  sendHapticCommand, sendFrequencyUpdate,
} from '../services/deviceService.js'
import { useUserProfile } from '../context/UserProfileContext.jsx'
import { useBiometrics } from '../hooks/useBiometrics.js'
import clsx from 'clsx'

export default function DevicePairing() {
  const { profile } = useUserProfile()
  const { gsr, heartRate, stressLevel, onHardwareData } = useBiometrics(profile)

  // Connection state for each device
  const [sensorConnected, setSensorConnected] = useState(false)
  const [audioConnected, setAudioConnected] = useState(false)
  const [sensorConnecting, setSensorConnecting] = useState(false)
  const [audioConnecting, setAudioConnecting] = useState(false)

  // ── Sensor ESP connection ───────────────────────────────────────────
  async function handleConnectSensor() {
    setSensorConnecting(true)
    try {
      // connectSensorDevice opens the Web Serial port picker.
      // The onHardwareData callback from useBiometrics() is passed in so
      // live readings flow directly into the biometrics hook → anomaly
      // detection → stress adaptation → training game difficulty.
      const result = await connectSensorDevice(onHardwareData)
      setSensorConnected(result.connected)
    } catch (err) {
      console.error('Sensor connect failed:', err)
    }
    setSensorConnecting(false)
  }

  async function handleDisconnectSensor() {
    await disconnectSensorDevice()
    setSensorConnected(false)
  }

  // ── Audio/Haptic ESP connection ─────────────────────────────────────
  async function handleConnectAudio() {
    setAudioConnecting(true)
    try {
      const result = await connectAudioDevice()
      setAudioConnected(result.connected)
      // Send the user's tinnitus frequency to the ESP so it can configure
      // on-device audio filtering immediately after connection.
      if (result.connected) {
        await sendFrequencyUpdate(profile.tinnitusFrequencyHz)
      }
    } catch (err) {
      console.error('Audio connect failed:', err)
    }
    setAudioConnecting(false)
  }

  async function handleDisconnectAudio() {
    await disconnectAudioDevice()
    setAudioConnected(false)
  }

  // ── Test haptic patterns ────────────────────────────────────────────
  async function handleTestHaptic(pattern) {
    if (!audioConnected) return
    await sendHapticCommand(pattern)
  }

  const stressColor = stressLevel === 'high' ? 'text-red-400'
                    : stressLevel === 'moderate' ? 'text-yellow-400'
                    : 'text-emerald-400'

  return (
    <div className="flex-1 flex flex-col overflow-y-auto">
      <Header title="Device Pairing" subtitle="Connect your ToneAlign ESP32 headband" />

      <div className="p-6 flex flex-col gap-5 max-w-2xl">

        {/* ── Sensor ESP Card ──────────────────────────────────────── */}
        <DeviceCard
          title="Sensor ESP"
          subtitle="Heart rate + GSR biometric stream"
          deviceName="ToneAlign_Sensor"
          icon={<Heart className="w-5 h-5" />}
          connected={sensorConnected}
          connecting={sensorConnecting}
          onConnect={handleConnectSensor}
          onDisconnect={handleDisconnectSensor}
          accentConnected="bg-emerald-500/20 text-emerald-400"
          accentDisconnected="bg-red-500/10 text-red-400"
        >
          {/* Live biometric readings */}
          {sensorConnected && (
            <div className="grid grid-cols-3 gap-3 mt-3">
              <div className="bg-surface-700 rounded-xl px-3 py-2.5 text-center">
                <p className="text-[10px] text-gray-500">GSR</p>
                <p className="text-sm font-bold text-emerald-400 tabular-nums">{gsr} µS</p>
              </div>
              <div className="bg-surface-700 rounded-xl px-3 py-2.5 text-center">
                <p className="text-[10px] text-gray-500">Heart Rate</p>
                <p className="text-sm font-bold text-red-400 tabular-nums">{heartRate} bpm</p>
              </div>
              <div className="bg-surface-700 rounded-xl px-3 py-2.5 text-center">
                <p className="text-[10px] text-gray-500">Stress</p>
                <p className={clsx('text-sm font-bold capitalize', stressColor)}>{stressLevel}</p>
              </div>
            </div>
          )}
        </DeviceCard>

        {/* ── Audio/Haptic ESP Card ────────────────────────────────── */}
        <DeviceCard
          title="Audio + Haptic ESP"
          subtitle="Speaker output + vibration motor"
          deviceName="ToneAlign_Audio"
          icon={<Volume2 className="w-5 h-5" />}
          connected={audioConnected}
          connecting={audioConnecting}
          onConnect={handleConnectAudio}
          onDisconnect={handleDisconnectAudio}
          accentConnected="bg-brand-500/20 text-brand-400"
          accentDisconnected="bg-red-500/10 text-red-400"
        >
          {/* Haptic test buttons */}
          {audioConnected && (
            <div className="mt-3">
              <p className="text-[11px] text-gray-500 uppercase tracking-wider font-semibold mb-2">
                Test Haptic Patterns
              </p>
              <div className="flex gap-2">
                {[
                  { pattern: 'pulse',   label: 'Pulse',   desc: 'Short buzz' },
                  { pattern: 'breathe', label: 'Breathe', desc: 'Breathing rhythm' },
                  { pattern: 'alert',   label: 'Alert',   desc: 'Stress warning' },
                  { pattern: 'stop',    label: 'Stop',    desc: 'Turn off' },
                ].map(({ pattern, label }) => (
                  <button
                    key={pattern}
                    onClick={() => handleTestHaptic(pattern)}
                    className="flex-1 px-2 py-2 rounded-xl bg-surface-700 border border-surface-500 text-xs font-medium text-gray-300 hover:text-white hover:border-brand-400 transition-colors"
                  >
                    <Vibrate className="w-3 h-3 mx-auto mb-1" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </DeviceCard>

        {/* ── Status summary ───────────────────────────────────────── */}
        <div className={clsx(
          'card border flex items-start gap-3',
          sensorConnected && audioConnected
            ? 'border-emerald-500/30 bg-emerald-500/5'
            : 'border-yellow-500/30 bg-yellow-500/5',
        )}>
          <Activity className={clsx('w-4 h-4 mt-0.5 shrink-0',
            sensorConnected && audioConnected ? 'text-emerald-400' : 'text-yellow-400')} />
          <div>
            <p className={clsx('text-sm font-semibold',
              sensorConnected && audioConnected ? 'text-emerald-300' : 'text-yellow-300')}>
              {sensorConnected && audioConnected
                ? 'Both devices connected — full hardware mode active'
                : sensorConnected
                ? 'Sensor connected — audio/haptic device not connected'
                : audioConnected
                ? 'Audio/haptic connected — sensor not connected (using mock biometrics)'
                : 'No devices connected — running in fallback mode'}
            </p>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
              {!sensorConnected && !audioConnected
                ? 'ToneAlign works without hardware using simulated biometrics. Connect your ESP32 devices for real-time stress adaptation and haptic feedback.'
                : 'Live biometric data is feeding into anomaly detection and stress-adaptive difficulty.'}
            </p>
          </div>
        </div>

        {/* ── How to pair ──────────────────────────────────────────── */}
        <div className="card flex flex-col gap-3">
          <p className="text-sm font-semibold text-white">How to Pair</p>
          <ol className="flex flex-col gap-2 text-sm text-gray-400">
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">1.</span> Power on your ESP32 devices</li>
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">2.</span> Open <b className="text-gray-300">System Settings → Bluetooth</b> and pair "ToneAlign_Sensor" and "ToneAlign_Audio"</li>
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">3.</span> Return here and click <b className="text-gray-300">Connect</b> for each device</li>
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">4.</span> Select the matching serial port in the browser picker</li>
          </ol>
          <p className="text-xs text-gray-600 mt-1">
            Requires Chrome 89+ with Web Serial API. Ports are remembered after first pairing.
          </p>
        </div>
      </div>
    </div>
  )
}

/** Reusable card for each ESP device */
function DeviceCard({ title, subtitle, deviceName, icon, connected, connecting, onConnect, onDisconnect, accentConnected, accentDisconnected, children }) {
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={clsx('w-10 h-10 rounded-xl flex items-center justify-center',
            connected ? accentConnected : accentDisconnected)}>
            {connected ? icon : <WifiOff className="w-5 h-5" />}
          </div>
          <div>
            <p className="font-semibold text-white text-sm">{title}</p>
            <p className="text-xs text-gray-500">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={clsx('text-xs font-medium px-2.5 py-1 rounded-full',
            connected ? 'bg-emerald-500/20 text-emerald-400' : 'bg-surface-700 text-gray-500')}>
            {connected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
      </div>

      <p className="text-xs text-gray-600">Device name: <span className="text-gray-400">{deviceName}</span></p>

      {children}

      <div className="flex gap-3 mt-1">
        {connected ? (
          <button
            onClick={onDisconnect}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 font-medium text-sm transition-colors"
          >
            <WifiOff className="w-4 h-4" /> Disconnect
          </button>
        ) : (
          <button
            onClick={onConnect}
            disabled={connecting}
            className="btn-primary flex items-center gap-2"
          >
            <Bluetooth className="w-4 h-4" />
            {connecting ? 'Scanning...' : 'Connect'}
          </button>
        )}
      </div>
    </div>
  )
}
