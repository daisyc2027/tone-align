/**
 * DevicePairing — manage connections to both ToneAlign ESP32 devices.
 *
 * Two physical ESP32 boards, three connections:
 *
 *   Node 1 (Audio + Haptic ESP):
 *     - "ToneAlignAudio"  — A2DP Bluetooth speaker (paired in OS settings)
 *     - "ToneAlign_Haptic" — Web Serial for haptic commands
 *
 *   Node 2 (Sensor ESP):
 *     - "ToneAlign_Sensor" — Web Serial for biometric data stream
 */

import { useState } from 'react'
import Header from '../layout/Header.jsx'
import { Bluetooth, WifiOff, Activity, Volume2, Vibrate, Heart } from 'lucide-react'
import {
  connectSensorDevice, disconnectSensorDevice,
  connectHapticDevice, disconnectHapticDevice,
  sendHapticCommand,
} from '../services/deviceService.js'
import { useUserProfile } from '../context/UserProfileContext.jsx'
import { useBiometrics } from '../hooks/useBiometrics.js'
import clsx from 'clsx'

export default function DevicePairing() {
  const { profile } = useUserProfile()
  const { gsr, heartRate, stressLevel, spo2, onHardwareData } = useBiometrics(profile)

  const [sensorConnected, setSensorConnected] = useState(false)
  const [hapticConnected, setHapticConnected] = useState(false)
  const [sensorConnecting, setSensorConnecting] = useState(false)
  const [hapticConnecting, setHapticConnecting] = useState(false)

  // ── Sensor ESP ──────────────────────────────────────────────────────
  async function handleConnectSensor() {
    setSensorConnecting(true)
    try {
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

  // ── Haptic ESP ──────────────────────────────────────────────────────
  async function handleConnectHaptic() {
    setHapticConnecting(true)
    try {
      const result = await connectHapticDevice()
      setHapticConnected(result.connected)
    } catch (err) {
      console.error('Haptic connect failed:', err)
    }
    setHapticConnecting(false)
  }

  async function handleDisconnectHaptic() {
    await disconnectHapticDevice()
    setHapticConnected(false)
  }

  async function handleTestHaptic(pattern) {
    if (!hapticConnected) return
    await sendHapticCommand(pattern)
  }

  const stressColor = stressLevel === 'high' ? 'text-red-400'
    : stressLevel === 'moderate' ? 'text-yellow-400' : 'text-emerald-400'

  return (
    <div className="flex-1 flex flex-col overflow-y-auto">
      <Header title="Device Pairing" subtitle="Connect your ToneAlign headband" />

      <div className="p-6 flex flex-col gap-5 max-w-2xl">

        {/* ── Node 2: Sensor ESP ───────────────────────────────────── */}
        <DeviceCard
          title="Sensor ESP"
          subtitle="Heart rate + GSR + SpO2 biometric stream"
          deviceName="ToneAlign_Sensor"
          protocol="Web Serial (SPP)"
          icon={<Heart className="w-5 h-5" />}
          connected={sensorConnected}
          connecting={sensorConnecting}
          onConnect={handleConnectSensor}
          onDisconnect={handleDisconnectSensor}
        >
          {sensorConnected && (
            <div className="grid grid-cols-4 gap-2 mt-3">
              <LiveStat label="GSR (raw)" value={gsr} color="text-emerald-400" />
              <LiveStat label="Heart Rate" value={`${heartRate} bpm`} color="text-red-400" />
              <LiveStat label="SpO2" value={spo2 ? `${spo2}%` : '--'} color="text-blue-400" />
              <LiveStat label="Stress" value={stressLevel} color={stressColor} capitalize />
            </div>
          )}
        </DeviceCard>

        {/* ── Node 1: Audio (A2DP — OS pairing) ────────────────────── */}
        <div className="card flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-brand-500/20">
              <Volume2 className="w-5 h-5 text-brand-400" />
            </div>
            <div>
              <p className="font-semibold text-white text-sm">Audio Output (Bluetooth Speaker)</p>
              <p className="text-xs text-gray-500">Bone conduction exciters via I2S</p>
            </div>
          </div>
          <p className="text-xs text-gray-600">
            Device name: <span className="text-gray-400">ToneAlignAudio</span>
          </p>
          <div className="bg-surface-700 rounded-xl px-4 py-3 text-sm text-gray-400">
            <p className="font-medium text-gray-300 mb-1">Paired as a Bluetooth speaker</p>
            <p className="text-xs text-gray-500 leading-relaxed">
              Open <b className="text-gray-300">System Settings → Bluetooth</b> and pair
              "ToneAlignAudio". Once paired, all audio from the browser routes to the
              bone conduction exciters automatically — no action needed here.
            </p>
          </div>
        </div>

        {/* ── Node 1: Haptic (Web Serial) ──────────────────────────── */}
        <DeviceCard
          title="Haptic Motors"
          subtitle="Dual DRV2605L vibration feedback"
          deviceName="ToneAlign_Haptic"
          protocol="Web Serial (SPP)"
          icon={<Vibrate className="w-5 h-5" />}
          connected={hapticConnected}
          connecting={hapticConnecting}
          onConnect={handleConnectHaptic}
          onDisconnect={handleDisconnectHaptic}
        >
          {hapticConnected && (
            <div className="mt-3">
              <p className="text-[11px] text-gray-500 uppercase tracking-wider font-semibold mb-2">
                Test Haptic Patterns
              </p>
              <div className="flex gap-2">
                {[
                  { pattern: 'pulse',   label: 'Pulse' },
                  { pattern: 'breathe', label: 'Breathe' },
                  { pattern: 'alert',   label: 'Alert' },
                  { pattern: 'stop',    label: 'Stop' },
                ].map(({ pattern, label }) => (
                  <button
                    key={pattern}
                    onClick={() => handleTestHaptic(pattern)}
                    className="flex-1 px-2 py-2 rounded-xl bg-surface-700 border border-surface-500 text-xs font-medium text-gray-300 hover:text-white hover:border-brand-400 transition-colors"
                  >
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
          sensorConnected && hapticConnected
            ? 'border-emerald-500/30 bg-emerald-500/5'
            : 'border-yellow-500/30 bg-yellow-500/5',
        )}>
          <Activity className={clsx('w-4 h-4 mt-0.5 shrink-0',
            sensorConnected && hapticConnected ? 'text-emerald-400' : 'text-yellow-400')} />
          <div>
            <p className={clsx('text-sm font-semibold',
              sensorConnected && hapticConnected ? 'text-emerald-300' : 'text-yellow-300')}>
              {sensorConnected && hapticConnected
                ? 'All devices connected — full hardware mode'
                : sensorConnected
                ? 'Sensor connected — haptic not connected'
                : hapticConnected
                ? 'Haptic connected — sensor not connected (using mock biometrics)'
                : 'No devices connected — running in software-only mode'}
            </p>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
              {!sensorConnected
                ? 'ToneAlign works without hardware using simulated biometrics. Connect your ESP32 devices for real-time stress adaptation and haptic feedback.'
                : 'Live biometric data is feeding into anomaly detection and stress-adaptive difficulty.'}
            </p>
          </div>
        </div>

        {/* ── How to pair ──────────────────────────────────────────── */}
        <div className="card flex flex-col gap-3">
          <p className="text-sm font-semibold text-white">How to Pair</p>
          <ol className="flex flex-col gap-2 text-sm text-gray-400">
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">1.</span> Power on both ESP32 boards</li>
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">2.</span> Open <b className="text-gray-300">System Settings → Bluetooth</b></li>
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">3.</span> Pair <b className="text-gray-300">ToneAlignAudio</b> (appears as a speaker — for audio output)</li>
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">4.</span> Pair <b className="text-gray-300">ToneAlign_Sensor</b> and <b className="text-gray-300">ToneAlign_Haptic</b> (appear as serial devices)</li>
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">5.</span> Return here and click <b className="text-gray-300">Connect</b> for Sensor and Haptic</li>
            <li className="flex gap-2"><span className="text-brand-400 shrink-0">6.</span> Select the matching serial port in the browser picker</li>
          </ol>
          <p className="text-xs text-gray-600 mt-1">
            Requires Chrome 89+. Ports are remembered after first pairing.
          </p>
        </div>
      </div>
    </div>
  )
}

function DeviceCard({ title, subtitle, deviceName, protocol, icon, connected, connecting, onConnect, onDisconnect, children }) {
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={clsx('w-10 h-10 rounded-xl flex items-center justify-center',
            connected ? 'bg-emerald-500/20' : 'bg-red-500/10')}>
            {connected ? icon : <WifiOff className="w-5 h-5 text-red-400" />}
          </div>
          <div>
            <p className="font-semibold text-white text-sm">{title}</p>
            <p className="text-xs text-gray-500">{subtitle}</p>
          </div>
        </div>
        <span className={clsx('text-xs font-medium px-2.5 py-1 rounded-full',
          connected ? 'bg-emerald-500/20 text-emerald-400' : 'bg-surface-700 text-gray-500')}>
          {connected ? 'Connected' : 'Disconnected'}
        </span>
      </div>

      <div className="flex items-center gap-3 text-xs text-gray-600">
        <span>Device: <span className="text-gray-400">{deviceName}</span></span>
        <span>Protocol: <span className="text-gray-400">{protocol}</span></span>
      </div>

      {children}

      <div className="flex gap-3 mt-1">
        {connected ? (
          <button onClick={onDisconnect}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 font-medium text-sm transition-colors">
            <WifiOff className="w-4 h-4" /> Disconnect
          </button>
        ) : (
          <button onClick={onConnect} disabled={connecting}
            className="btn-primary flex items-center gap-2">
            <Bluetooth className="w-4 h-4" />
            {connecting ? 'Scanning...' : 'Connect'}
          </button>
        )}
      </div>
    </div>
  )
}

function LiveStat({ label, value, color, capitalize }) {
  return (
    <div className="bg-surface-700 rounded-xl px-2 py-2 text-center">
      <p className="text-[10px] text-gray-500">{label}</p>
      <p className={clsx('text-sm font-bold tabular-nums', color, capitalize && 'capitalize')}>{value}</p>
    </div>
  )
}
