/**
 * Onboarding — 6-step guided setup for new users.
 *
 * Steps:
 *   0. Welcome
 *   1. About You — name + age group
 *   2. Pair Headband — BLE device scan (mock)
 *   3. Frequency Diagnostic — interactive tone sweep to find tinnitus pitch
 *   4. Baseline Calibration — resting → active → recovery biometric recording
 *   5. All Done — review + save profile
 *
 * Backend integration points:
 *   - createProfile()       → POST /api/profile
 *   - connectDevice()       → POST /api/device/connect
 *   - submitCalibration()   → POST /api/calibration/baseline
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Waves, ChevronRight, Bluetooth, Activity, Volume2, Heart,
  CheckCircle, ChevronLeft, Play, RefreshCw,
} from 'lucide-react'
import clsx from 'clsx'
import FrequencyBandCard from '../components/FrequencyBandCard.jsx'
import { createProfile } from '../services/profileService.js'
import { connectSensorDevice, disconnectSensorDevice } from '../services/deviceService.js'
import { isSensorConnected } from '../services/bluetoothService.js'
import { submitCalibration } from '../services/calibrationService.js'
import { playTone, resumeAudio } from '../lib/audioEngine.js'
import { useUserProfile } from '../context/UserProfileContext.jsx'

const AGE_GROUPS = ['13–17', '18–24', '25–34', '35–49', '50+']
const STEPS = ['Welcome', 'About You', 'Pair Device', 'Frequency', 'Calibration', 'All Done']

// Preset frequencies for the tone diagnostic (common tinnitus bands)
const FREQ_PRESETS = [2000, 3000, 4000, 6000, 8000, 10000, 12000]

const SUPPORTED_BANDS_HZ = [1000, 2000, 4000, 8000, 12000, 16000]

function nearestBandLabel(hz) {
  const nearest = SUPPORTED_BANDS_HZ.reduce((a, b) =>
    Math.abs(b - hz) < Math.abs(a - hz) ? b : a
  )
  return `${nearest - 500}–${nearest + 500} Hz`
}

// ── Calibration phase config ────────────────────────────────────────────────
const CALIB_PHASES = [
  {
    key: 'resting',
    label: 'Resting Baseline',
    instruction: 'Sit still and breathe normally. We\'re recording your resting biometrics.',
    durationS: 15,
    icon: <Heart className="w-5 h-5" />,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/20',
  },
  {
    key: 'active',
    label: 'Active Phase',
    instruction: 'Do some jumping jacks or deep breathing exercises. We need to see your elevated response.',
    durationS: 30,
    icon: <Activity className="w-5 h-5" />,
    color: 'text-orange-400',
    bg: 'bg-orange-500/20',
  },
  {
    key: 'recovery',
    label: 'Recovery',
    instruction: 'Stop and rest. Breathe normally — we\'re measuring how quickly you recover.',
    durationS: 15,
    icon: <RefreshCw className="w-5 h-5" />,
    color: 'text-blue-400',
    bg: 'bg-blue-500/20',
  },
]

const SAMPLE_INTERVAL_MS = 500 // collect a sample every 500 ms

// ── Mock biometric simulation ───────────────────────────────────────────────
function drift(value, min, max, noise) {
  return Math.min(max, Math.max(min, value + (Math.random() - 0.5) * noise))
}

function simulateBiometrics(prev, phase) {
  // Resting: low GSR, low HR. Active: elevated. Recovery: coming back down.
  const targets = {
    resting:  { gsr: 0.36, hr: 66 },
    active:   { gsr: 0.62, hr: 95 },
    recovery: { gsr: 0.40, hr: 72 },
  }
  const t = targets[phase] || targets.resting
  // Drift toward phase target with noise
  const gsr = drift(prev.gsr + (t.gsr - prev.gsr) * 0.08, 0.15, 0.95, 0.03)
  const hr  = drift(prev.hr + (t.hr - prev.hr) * 0.08, 50, 130, 2.5)
  return { gsr: parseFloat(gsr.toFixed(3)), hr: Math.round(hr) }
}

// ── Reusable UI ─────────────────────────────────────────────────────────────

function ProgressBar({ step, total }) {
  return (
    <div className="flex items-center gap-2 mb-6">
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div className={clsx('h-1.5 w-full rounded-full transition-colors',
            i <= step ? 'bg-brand-500' : 'bg-surface-600')} />
          <span className={clsx('text-[10px] font-medium',
            i === step ? 'text-brand-300' : 'text-gray-600')}>{STEPS[i]}</span>
        </div>
      ))}
    </div>
  )
}

function NavButtons({ onBack, onNext, nextLabel = 'Continue', nextDisabled = false, hideBack = false }) {
  return (
    <div className="flex gap-3 mt-2">
      {!hideBack && (
        <button className="btn-secondary flex-1 flex items-center justify-center gap-1" onClick={onBack}>
          <ChevronLeft className="w-4 h-4" /> Back
        </button>
      )}
      <button className="btn-primary flex-1 flex items-center justify-center gap-1" onClick={onNext} disabled={nextDisabled}>
        {nextLabel} <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════════════════════

export default function Onboarding() {
  const navigate = useNavigate()
  const { setProfile: saveToContext } = useUserProfile()
  const [step, setStep] = useState(0)

  // ── Form state
  const [form, setForm] = useState({
    name: '',
    ageGroup: '',
    tinnitusFrequencyHz: 8000,
  })

  // ── Device state
  const [pairing, setPairing] = useState(false)
  const [paired, setPaired] = useState(false)

  // ── Frequency diagnostic state
  const [selectedPreset, setSelectedPreset] = useState(null)
  const [fineFreq, setFineFreq] = useState(8000)
  const [playingFreq, setPlayingFreq] = useState(null)
  const stopRef = useRef(null)

  // ── Calibration state
  const [calibPhase, setCalibPhase] = useState(-1) // -1 = not started
  const [calibElapsed, setCalibElapsed] = useState(0)
  const [calibSamples, setCalibSamples] = useState({ resting: [], active: [], recovery: [] })
  const [calibDone, setCalibDone] = useState(false)
  const [calibResult, setCalibResult] = useState(null)
  const [liveReading, setLiveReading] = useState({ gsr: 0.36, hr: 66 })
  const calibRunning = useRef(false)
  // Stores the latest reading from the real sensor (updated by BT callback)
  const hwReadingRef = useRef(null)

  function next() { setStep(s => Math.min(s + 1, STEPS.length - 1)) }
  function back() { setStep(s => Math.max(s - 1, 0)) }

  const [pairError, setPairError] = useState(null)

  // ── Device pairing — connects to real Sensor ESP via Web Serial
  async function handlePair() {
    setPairing(true)
    setPairError(null)
    try {
      const result = await connectSensorDevice((data) => {
        hwReadingRef.current = { gsr: data.gsr, hr: data.hr }
        setLiveReading({ gsr: data.gsr, hr: data.hr })
      })
      if (result.connected) {
        setPaired(true)
      } else {
        setPairError('Could not connect. Make sure the device is powered on and paired in Bluetooth settings.')
      }
    } catch (err) {
      setPairError('Connection failed. Pair "ToneAlign_Sensor" in your OS Bluetooth settings first, then try again.')
    }
    setPairing(false)
  }

  // ── Tone playback for frequency diagnostic
  function handlePlayTone(freq) {
    if (stopRef.current) stopRef.current()
    resumeAudio()
    setPlayingFreq(freq)
    const { stop } = playTone(freq, 1200, { volume: 0.35 })
    stopRef.current = stop
    setTimeout(() => setPlayingFreq(null), 1200)
  }

  function handleSelectPreset(freq) {
    setSelectedPreset(freq)
    setFineFreq(freq)
    handlePlayTone(freq)
  }

  function handleFineTuneChange(e) {
    const freq = Number(e.target.value)
    setFineFreq(freq)
    setForm(f => ({ ...f, tinnitusFrequencyHz: freq }))
  }

  function handleConfirmFrequency() {
    setForm(f => ({ ...f, tinnitusFrequencyHz: fineFreq }))
    next()
  }

  // ── Calibration engine
  const startCalibration = useCallback(() => {
    setCalibPhase(0)
    setCalibElapsed(0)
    setCalibSamples({ resting: [], active: [], recovery: [] })
    setCalibDone(false)
    setCalibResult(null)
    calibRunning.current = true
  }, [])

  useEffect(() => {
    if (calibPhase < 0 || calibPhase >= CALIB_PHASES.length || !calibRunning.current) return

    const phase = CALIB_PHASES[calibPhase]
    const phaseKey = phase.key
    const totalSamples = Math.floor(phase.durationS * 1000 / SAMPLE_INTERVAL_MS)
    let sampleCount = 0
    let reading = { ...liveReading }

    setCalibElapsed(0)

    const id = setInterval(() => {
      if (!calibRunning.current) { clearInterval(id); return }

      // Use real sensor data if hardware is connected, otherwise simulate
      if (hwReadingRef.current && isSensorConnected()) {
        reading = { ...hwReadingRef.current }
      } else {
        reading = simulateBiometrics(reading, phaseKey)
      }
      setLiveReading({ ...reading })

      sampleCount++
      setCalibElapsed(sampleCount * SAMPLE_INTERVAL_MS / 1000)

      setCalibSamples(prev => ({
        ...prev,
        [phaseKey]: [
          ...prev[phaseKey],
          { timestamp_s: sampleCount * SAMPLE_INTERVAL_MS / 1000, gsr: reading.gsr, heart_rate: reading.hr },
        ],
      }))

      if (sampleCount >= totalSamples) {
        clearInterval(id)
        // Move to next phase or finish
        if (calibPhase < CALIB_PHASES.length - 1) {
          setCalibPhase(p => p + 1)
        } else {
          calibRunning.current = false
          setCalibDone(true)
        }
      }
    }, SAMPLE_INTERVAL_MS)

    return () => clearInterval(id)
  }, [calibPhase])

  // Submit calibration when all phases complete
  useEffect(() => {
    if (!calibDone) return
    submitCalibration({
      user_id: 'usr_new',
      resting_samples: calibSamples.resting,
      active_samples: calibSamples.active,
      recovery_samples: calibSamples.recovery,
    }).then(result => {
      setCalibResult(result)
    }).catch(err => console.error('Calibration submission failed:', err))
  }, [calibDone])

  // ── Final save
  async function handleFinish() {
    const profileData = {
      ...form,
      userId: 'usr_new',
      nearestSupportedBand: nearestBandLabel(form.tinnitusFrequencyHz),
      notchDepthDb: 20,
      preferredMode: 'passive',
      calmingStyle: 'nature-ambient',
      notificationsEnabled: true,
      sessionReminders: true,
      baselineGsr: calibResult?.resting_gsr?.mean ?? 0.38,
      baselineGsrStd: calibResult?.resting_gsr?.std ?? 0.03,
      restingHeartRate: calibResult?.resting_hr?.mean ?? 68,
      restingHrStd: calibResult?.resting_hr?.std ?? 3,
      activeGsrMean: calibResult?.active_gsr_mean ?? 0.6,
      activeHrMean: calibResult?.active_hr_mean ?? 90,
      recoveryGsrMean: calibResult?.recovery_gsr_mean ?? 0.42,
      recoveryHrMean: calibResult?.recovery_hr_mean ?? 74,
      calibrationCompleted: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    // Persist to shared context (localStorage) so all pages see it
    saveToContext(profileData)
    // TODO: POST /api/profile with full form + calibration data
    await createProfile(profileData)
    navigate('/app/relief')
  }

  const bandLabel = `${((form.tinnitusFrequencyHz - 500) / 1000).toFixed(1)}–${((form.tinnitusFrequencyHz + 500) / 1000).toFixed(1)} kHz`

  return (
    <div className="min-h-screen bg-surface-900 flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg">
        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-brand-500 flex items-center justify-center">
            <Waves className="w-6 h-6 text-white" />
          </div>
          <span className="text-xl font-bold text-white">ToneAlign</span>
        </div>

        <ProgressBar step={step} total={STEPS.length} />

        <div className="card">

          {/* ═══ Step 0: Welcome ═══════════════════════════════════════════ */}
          {step === 0 && (
            <div className="flex flex-col gap-5 items-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-brand-500/20 flex items-center justify-center">
                <Waves className="w-8 h-8 text-brand-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Welcome to ToneAlign</h2>
                <p className="text-gray-400 text-sm mt-2 leading-relaxed">
                  Your personalized tinnitus relief companion. We'll set up your profile,
                  connect your headband, find your tinnitus frequency, and calibrate your
                  stress baseline — all in a few minutes.
                </p>
              </div>
              <button className="btn-primary w-full flex items-center justify-center gap-2" onClick={next}>
                Get Started <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ═══ Step 1: About You ═════════════════════════════════════════ */}
          {step === 1 && (
            <div className="flex flex-col gap-5">
              <h2 className="text-lg font-bold text-white">Tell us about yourself</h2>
              <div>
                <label className="label">Your name</label>
                <input
                  className="input w-full"
                  placeholder="e.g. Alex"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">Age group</label>
                <div className="flex flex-wrap gap-2">
                  {AGE_GROUPS.map(g => (
                    <button
                      key={g}
                      onClick={() => setForm(f => ({ ...f, ageGroup: g }))}
                      className={clsx(
                        'px-4 py-2 rounded-xl text-sm font-medium border transition-colors',
                        form.ageGroup === g
                          ? 'bg-brand-500 border-brand-400 text-white'
                          : 'bg-surface-700 border-surface-500 text-gray-400 hover:border-brand-500 hover:text-white',
                      )}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <NavButtons
                onBack={back}
                onNext={next}
                nextDisabled={!form.name || !form.ageGroup}
              />
            </div>
          )}

          {/* ═══ Step 2: Pair Headband ═════════════════════════════════════ */}
          {step === 2 && (
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-brand-500/20 flex items-center justify-center">
                  <Bluetooth className="w-5 h-5 text-brand-400" />
                </div>
                <h2 className="text-lg font-bold text-white">Pair your headband</h2>
              </div>
              <p className="text-sm text-gray-400 leading-relaxed">
                Turn on your ToneAlign headband and hold the pairing button.
                Keep it within 1 metre of your device.
              </p>

              <div className="bg-surface-700 rounded-xl p-4 flex flex-col items-center gap-3">
                {paired ? (
                  <>
                    <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center">
                      <CheckCircle className="w-6 h-6 text-emerald-400" />
                    </div>
                    <p className="text-emerald-300 font-semibold text-sm">ToneAlign Sensor connected!</p>
                    <p className="text-xs text-gray-500">
                      Live readings: GSR {liveReading.gsr} · HR {liveReading.hr} bpm
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-gray-300 text-center">
                      Make sure "ToneAlign_Sensor" is paired in your OS Bluetooth settings first.
                    </p>
                    <button className="btn-primary flex items-center gap-2" onClick={handlePair} disabled={pairing}>
                      <Bluetooth className="w-4 h-4" />
                      {pairing ? 'Connecting...' : 'Connect Sensor'}
                    </button>
                    {pairError && (
                      <p className="text-xs text-red-400 text-center mt-1">{pairError}</p>
                    )}
                  </>
                )}
              </div>

              <NavButtons onBack={back} onNext={paired ? next : null} nextDisabled={!paired} />
            </div>
          )}

          {/* ═══ Step 3: Frequency Diagnostic ══════════════════════════════ */}
          {step === 3 && (
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-violet-500/20 flex items-center justify-center">
                  <Volume2 className="w-5 h-5 text-violet-400" />
                </div>
                <h2 className="text-lg font-bold text-white">Find your tinnitus pitch</h2>
              </div>
              <p className="text-sm text-gray-400 leading-relaxed">
                Listen to each tone and select the one closest to the sound you hear.
                Then fine-tune with the slider.
              </p>

              {/* Preset grid */}
              <div className="grid grid-cols-4 gap-2">
                {FREQ_PRESETS.map(freq => (
                  <button
                    key={freq}
                    onClick={() => handleSelectPreset(freq)}
                    className={clsx(
                      'flex flex-col items-center gap-1 py-3 rounded-xl border text-sm font-medium transition-all',
                      selectedPreset === freq
                        ? 'bg-violet-500/20 border-violet-400 text-violet-300'
                        : 'bg-surface-700 border-surface-500 text-gray-400 hover:border-violet-500 hover:text-white',
                      playingFreq === freq && 'ring-2 ring-violet-400 scale-105',
                    )}
                  >
                    <Volume2 className={clsx('w-4 h-4', playingFreq === freq ? 'text-violet-300 animate-pulse' : '')} />
                    <span className="text-xs">{freq >= 1000 ? `${freq / 1000}k` : freq}</span>
                  </button>
                ))}
              </div>

              {/* Fine-tune slider */}
              {selectedPreset && (
                <div className="bg-surface-700 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Fine-tune</p>
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-bold text-white tabular-nums">{fineFreq} Hz</span>
                      <button
                        onClick={() => handlePlayTone(fineFreq)}
                        className="p-1.5 rounded-lg bg-violet-500/20 text-violet-300 hover:bg-violet-500/30 transition-colors"
                      >
                        <Play className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={Math.max(500, selectedPreset - 2000)}
                    max={Math.min(16000, selectedPreset + 2000)}
                    step={50}
                    value={fineFreq}
                    onChange={handleFineTuneChange}
                    className="w-full accent-violet-500"
                  />
                  <div className="flex justify-between text-[10px] text-gray-600">
                    <span>{Math.max(500, selectedPreset - 2000)} Hz</span>
                    <span>{Math.min(16000, selectedPreset + 2000)} Hz</span>
                  </div>
                </div>
              )}

              {/* Preview card */}
              {selectedPreset && (
                <FrequencyBandCard
                  frequencyHz={fineFreq}
                  bandLabel={bandLabel}
                  notchDepthDb={20}
                />
              )}

              <NavButtons
                onBack={back}
                onNext={handleConfirmFrequency}
                nextDisabled={!selectedPreset}
              />
            </div>
          )}

          {/* ═══ Step 4: Baseline Calibration ══════════════════════════════ */}
          {step === 4 && (
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                  <Activity className="w-5 h-5 text-emerald-400" />
                </div>
                <h2 className="text-lg font-bold text-white">Baseline Calibration</h2>
              </div>

              {calibPhase < 0 && !calibDone && (
                <>
                  <p className="text-sm text-gray-400 leading-relaxed">
                    We'll measure your biometrics in three phases to build your personal stress profile.
                    This helps us detect anomalies and adapt difficulty during training.
                  </p>
                  <div className="flex flex-col gap-2">
                    {CALIB_PHASES.map((p, i) => (
                      <div key={p.key} className="flex items-center gap-3 bg-surface-700 rounded-xl px-4 py-3">
                        <div className={clsx('w-8 h-8 rounded-lg flex items-center justify-center', p.bg)}>
                          <span className={p.color}>{p.icon}</span>
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-white">{p.label}</p>
                          <p className="text-xs text-gray-500">{p.durationS}s — {p.instruction.split('.')[0]}</p>
                        </div>
                        <span className="text-xs text-gray-600">{i + 1}/3</span>
                      </div>
                    ))}
                  </div>
                  <button className="btn-primary w-full flex items-center justify-center gap-2" onClick={startCalibration}>
                    <Activity className="w-4 h-4" /> Begin Calibration
                  </button>
                  <NavButtons onBack={back} onNext={next} nextLabel="Skip" />
                </>
              )}

              {/* Active calibration phase */}
              {calibPhase >= 0 && calibPhase < CALIB_PHASES.length && !calibDone && (
                <>
                  {/* Phase indicator */}
                  <div className="flex items-center gap-2">
                    {CALIB_PHASES.map((p, i) => (
                      <div key={p.key} className={clsx(
                        'flex-1 h-1.5 rounded-full transition-colors',
                        i < calibPhase ? 'bg-emerald-500'
                          : i === calibPhase ? 'bg-brand-500 animate-pulse'
                          : 'bg-surface-600',
                      )} />
                    ))}
                  </div>

                  <div className={clsx('rounded-xl p-5 flex flex-col items-center gap-4 border',
                    CALIB_PHASES[calibPhase].bg, 'border-transparent')}>
                    <div className={clsx('w-14 h-14 rounded-full flex items-center justify-center', CALIB_PHASES[calibPhase].bg)}>
                      <span className={clsx(CALIB_PHASES[calibPhase].color, 'scale-125')}>
                        {CALIB_PHASES[calibPhase].icon}
                      </span>
                    </div>
                    <div className="text-center">
                      <p className={clsx('font-bold text-sm', CALIB_PHASES[calibPhase].color)}>
                        {CALIB_PHASES[calibPhase].label}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">{CALIB_PHASES[calibPhase].instruction}</p>
                    </div>

                    {/* Timer */}
                    <div className="w-full bg-surface-700 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-brand-500 transition-all duration-500"
                        style={{ width: `${(calibElapsed / CALIB_PHASES[calibPhase].durationS) * 100}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-500 tabular-nums">
                      {Math.ceil(CALIB_PHASES[calibPhase].durationS - calibElapsed)}s remaining
                    </p>

                    {/* Live readings */}
                    <div className="flex gap-4">
                      <div className="bg-surface-800 rounded-xl px-4 py-2 flex flex-col items-center">
                        <span className="text-xs text-gray-500">GSR</span>
                        <span className="text-lg font-bold text-emerald-400 tabular-nums">{liveReading.gsr} µS</span>
                      </div>
                      <div className="bg-surface-800 rounded-xl px-4 py-2 flex flex-col items-center">
                        <span className="text-xs text-gray-500">Heart Rate</span>
                        <span className="text-lg font-bold text-red-400 tabular-nums">{liveReading.hr} bpm</span>
                      </div>
                    </div>

                    <p className="text-[10px] text-gray-600">
                      Samples: {calibSamples[CALIB_PHASES[calibPhase].key]?.length ?? 0}
                    </p>
                  </div>
                </>
              )}

              {/* Calibration complete */}
              {calibDone && (
                <>
                  <div className="bg-surface-700 rounded-xl p-5 flex flex-col items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center">
                      <CheckCircle className="w-6 h-6 text-emerald-400" />
                    </div>
                    <p className="text-emerald-400 font-bold text-sm">Calibration Complete</p>

                    {calibResult ? (
                      <div className="w-full grid grid-cols-2 gap-3 text-center">
                        <div className="bg-surface-800 rounded-xl px-3 py-2">
                          <p className="text-[10px] text-gray-500">Resting GSR</p>
                          <p className="text-sm font-bold text-emerald-400">{calibResult.resting_gsr.mean.toFixed(3)} µS</p>
                        </div>
                        <div className="bg-surface-800 rounded-xl px-3 py-2">
                          <p className="text-[10px] text-gray-500">Resting HR</p>
                          <p className="text-sm font-bold text-red-400">{calibResult.resting_hr.mean.toFixed(0)} bpm</p>
                        </div>
                        <div className="bg-surface-800 rounded-xl px-3 py-2">
                          <p className="text-[10px] text-gray-500">Active GSR</p>
                          <p className="text-sm font-bold text-orange-400">{calibResult.active_gsr_mean.toFixed(3)} µS</p>
                        </div>
                        <div className="bg-surface-800 rounded-xl px-3 py-2">
                          <p className="text-[10px] text-gray-500">Active HR</p>
                          <p className="text-sm font-bold text-orange-400">{calibResult.active_hr_mean.toFixed(0)} bpm</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500">Processing results...</p>
                    )}

                    <p className="text-[10px] text-gray-600 text-center leading-relaxed">
                      Total samples: {calibSamples.resting.length + calibSamples.active.length + calibSamples.recovery.length}
                      {' '}· Your personalised stress thresholds have been computed.
                    </p>
                  </div>

                  <NavButtons onBack={back} onNext={next} nextDisabled={!calibResult} />
                </>
              )}
            </div>
          )}

          {/* ═══ Step 5: All Done ══════════════════════════════════════════ */}
          {step === 5 && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">You're all set, {form.name}!</h2>
                  <p className="text-sm text-gray-400 mt-1">Here's a summary of your profile.</p>
                </div>
              </div>

              {/* Summary */}
              <div className="bg-surface-700 rounded-xl p-4 flex flex-col gap-3">
                <SummaryRow label="Name" value={form.name} />
                <SummaryRow label="Age group" value={form.ageGroup} />
                <SummaryRow label="Tinnitus frequency" value={`${form.tinnitusFrequencyHz} Hz`} />
                <SummaryRow label="Nearest band" value={nearestBandLabel(form.tinnitusFrequencyHz)} />
                <SummaryRow label="Headband" value={paired ? 'Connected' : 'Fallback mode'} />
                {calibResult && (
                  <>
                    <div className="border-t border-surface-600 my-1" />
                    <SummaryRow label="Resting GSR" value={`${calibResult.resting_gsr.mean.toFixed(3)} µS`} />
                    <SummaryRow label="Resting HR" value={`${calibResult.resting_hr.mean.toFixed(0)} bpm`} />
                    <SummaryRow label="Stress range" value={`${calibResult.resting_gsr.mean.toFixed(2)}–${calibResult.active_gsr_mean.toFixed(2)} µS`} />
                    <SummaryRow label="Anomaly detection" value="Enabled" valueClass="text-emerald-400" />
                  </>
                )}
              </div>

              <FrequencyBandCard
                frequencyHz={form.tinnitusFrequencyHz}
                bandLabel={bandLabel}
                notchDepthDb={20}
              />

              <div className="flex gap-3">
                <button className="btn-secondary flex-1" onClick={back}>Back</button>
                <button className="btn-primary flex-1 flex items-center justify-center gap-2" onClick={handleFinish}>
                  Start Using ToneAlign <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}

function SummaryRow({ label, value, valueClass = 'text-white' }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-gray-400">{label}</span>
      <span className={clsx('font-medium', valueClass)}>{value}</span>
    </div>
  )
}
