import { useState, useEffect, useRef, useCallback } from 'react'
import Header from '../layout/Header.jsx'
import FrequencyBandCard from '../components/FrequencyBandCard.jsx'
import { User, Bell, Save, CheckCircle, Activity, Heart, RefreshCw } from 'lucide-react'
import { updateProfile } from '../services/profileService.js'
import { submitCalibration } from '../services/calibrationService.js'
import { useUserProfile } from '../context/UserProfileContext.jsx'
import { useBiometrics } from '../hooks/useBiometrics.js'
import { isSensorConnected } from '../services/bluetoothService.js'
import clsx from 'clsx'

const MODES = ['passive', 'training', 'both']
const STYLES = ['nature-ambient', 'lo-fi', 'classical', 'minimal-electronic', 'jazz']

const SUPPORTED_BANDS_HZ = [1000, 2000, 4000, 8000, 12000, 16000]

function nearestBandLabel(hz) {
  const nearest = SUPPORTED_BANDS_HZ.reduce((a, b) =>
    Math.abs(b - hz) < Math.abs(a - hz) ? b : a
  )
  return `${nearest - 500}–${nearest + 500} Hz`
}

// ── Calibration phase config (shared with Onboarding) ───────────────────────
const CALIB_PHASES = [
  { key: 'resting',  label: 'Resting Baseline', durationS: 15, color: 'text-emerald-400', bg: 'bg-emerald-500/20', icon: <Heart className="w-4 h-4" />, instruction: 'Sit still and breathe normally.' },
  { key: 'active',   label: 'Active Phase',     durationS: 30, color: 'text-orange-400',  bg: 'bg-orange-500/20',  icon: <Activity className="w-4 h-4" />, instruction: 'Do jumping jacks or deep breathing.' },
  { key: 'recovery', label: 'Recovery',          durationS: 15, color: 'text-blue-400',    bg: 'bg-blue-500/20',    icon: <RefreshCw className="w-4 h-4" />, instruction: 'Rest and breathe normally.' },
]
const SAMPLE_INTERVAL_MS = 500

function drift(value, min, max, noise) {
  return Math.min(max, Math.max(min, value + (Math.random() - 0.5) * noise))
}

function simulateBiometrics(prev, phase) {
  const targets = { resting: { gsr: 0.36, hr: 66 }, active: { gsr: 0.62, hr: 95 }, recovery: { gsr: 0.40, hr: 72 } }
  const t = targets[phase] || targets.resting
  const gsr = drift(prev.gsr + (t.gsr - prev.gsr) * 0.08, 0.15, 0.95, 0.03)
  const hr  = drift(prev.hr + (t.hr - prev.hr) * 0.08, 50, 130, 2.5)
  return { gsr: parseFloat(gsr.toFixed(3)), hr: Math.round(hr) }
}

// ═══════════════════════════════════════════════════════════════════════════

export default function Profile() {
  const { profile: contextProfile, setProfile: setContextProfile } = useUserProfile()
  const [profile, setProfile] = useState(null)
  const [saved, setSaved] = useState(false)

  // ── Recalibration state
  const [recalibrating, setRecalibrating] = useState(false)
  const [calibPhase, setCalibPhase] = useState(-1)
  const [calibElapsed, setCalibElapsed] = useState(0)
  const [calibSamples, setCalibSamples] = useState({ resting: [], active: [], recovery: [] })
  const [calibDone, setCalibDone] = useState(false)
  const [calibResult, setCalibResult] = useState(null)
  const [liveReading, setLiveReading] = useState({ gsr: 0.36, hr: 66 })
  const calibRunning = useRef(false)

  // Read live sensor data when hardware is connected
  const bio = useBiometrics(contextProfile)

  useEffect(() => {
    setProfile({ ...contextProfile })
  }, [contextProfile])

  async function handleSave() {
    // TODO: PUT /api/profile/:userId
    await updateProfile(profile.userId, profile)
    setContextProfile(profile)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  // ── Recalibration engine
  const startRecalibration = useCallback(() => {
    setRecalibrating(true)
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

      // Use real sensor data if connected, otherwise simulate
      if (isSensorConnected()) {
        reading = { gsr: bio.gsr, hr: bio.heartRate }
      } else {
        reading = simulateBiometrics(reading, phaseKey)
      }
      setLiveReading({ ...reading })
      sampleCount++
      setCalibElapsed(sampleCount * SAMPLE_INTERVAL_MS / 1000)

      setCalibSamples(prev => ({
        ...prev,
        [phaseKey]: [...prev[phaseKey], { timestamp_s: sampleCount * SAMPLE_INTERVAL_MS / 1000, gsr: reading.gsr, heart_rate: reading.hr }],
      }))

      if (sampleCount >= totalSamples) {
        clearInterval(id)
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

  useEffect(() => {
    if (!calibDone) return
    submitCalibration({
      user_id: profile?.userId ?? 'usr_new',
      resting_samples: calibSamples.resting,
      active_samples: calibSamples.active,
      recovery_samples: calibSamples.recovery,
    }).then(result => {
      setCalibResult(result)
      // Update profile with new calibration data
      const updated = {
        ...profile,
        baselineGsr: result.resting_gsr.mean,
        baselineGsrStd: result.resting_gsr.std,
        restingHeartRate: result.resting_hr.mean,
        restingHrStd: result.resting_hr.std,
        activeGsrMean: result.active_gsr_mean,
        activeHrMean: result.active_hr_mean,
        recoveryGsrMean: result.recovery_gsr_mean,
        recoveryHrMean: result.recovery_hr_mean,
        calibrationCompleted: 1,
        updatedAt: new Date().toISOString(),
      }
      setProfile(updated)
      setContextProfile(updated)
    }).catch(err => console.error('Recalibration failed:', err))
  }, [calibDone])

  if (!profile) return <div className="flex-1 flex items-center justify-center text-gray-500">Loading…</div>

  const bandLabel = `${((profile.tinnitusFrequencyHz - 500) / 1000).toFixed(1)}–${((profile.tinnitusFrequencyHz + 500) / 1000).toFixed(1)} kHz`

  return (
    <div className="flex-1 flex flex-col overflow-y-auto">
      <Header title="Profile & Settings" subtitle="Manage your tinnitus profile and preferences" />

      <div className="p-6 flex flex-col gap-5 max-w-2xl">
        {/* User info */}
        <div className="card flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-brand-500 flex items-center justify-center text-xl font-bold text-white shrink-0">
            {profile.name?.charAt(0) ?? '?'}
          </div>
          <div className="flex-1">
            <p className="font-bold text-white text-base">{profile.name}</p>
            <p className="text-sm text-gray-400">Age group: {profile.ageGroup}</p>
            <p className="text-xs text-gray-500 mt-0.5">User ID: {profile.userId}</p>
          </div>
        </div>

        {/* Tinnitus settings */}
        <div className="card flex flex-col gap-4">
          <div className="flex items-center gap-2 mb-1">
            <User className="w-4 h-4 text-brand-400" />
            <p className="text-sm font-semibold text-white">Tinnitus Configuration</p>
          </div>

          <div>
            <label className="label">Center Frequency (Hz)</label>
            <input
              type="number"
              className="input w-full"
              min={500}
              max={16000}
              step={100}
              value={profile.tinnitusFrequencyHz}
              onChange={e => setProfile(p => ({ ...p, tinnitusFrequencyHz: Number(e.target.value) }))}
            />
          </div>

          <FrequencyBandCard
            frequencyHz={profile.tinnitusFrequencyHz}
            bandLabel={bandLabel}
            notchDepthDb={profile.notchDepthDb ?? 20}
          />

          <div className="bg-surface-700 rounded-xl px-4 py-3">
            <p className="text-xs text-gray-400">Nearest supported preset band</p>
            <p className="text-sm font-semibold text-orange-300 mt-0.5">{nearestBandLabel(profile.tinnitusFrequencyHz)}</p>
          </div>
        </div>

        {/* Preferences */}
        <div className="card flex flex-col gap-4">
          <p className="text-sm font-semibold text-white">Preferences</p>

          <div>
            <label className="label">Preferred Mode</label>
            <div className="flex gap-2">
              {MODES.map(m => (
                <button
                  key={m}
                  onClick={() => setProfile(p => ({ ...p, preferredMode: m }))}
                  className={clsx(
                    'flex-1 py-2 rounded-xl text-sm font-medium capitalize border transition-colors',
                    profile.preferredMode === m
                      ? 'bg-brand-500 border-brand-400 text-white'
                      : 'bg-surface-700 border-surface-500 text-gray-400 hover:text-white hover:border-brand-400',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Calming Style Preset</label>
            <div className="flex flex-wrap gap-2">
              {STYLES.map(s => (
                <button
                  key={s}
                  onClick={() => setProfile(p => ({ ...p, calmingStyle: s }))}
                  className={clsx(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors capitalize',
                    profile.calmingStyle === s
                      ? 'bg-brand-500 border-brand-400 text-white'
                      : 'bg-surface-700 border-surface-500 text-gray-400 hover:text-white hover:border-brand-400',
                  )}
                >
                  {s.replace('-', ' ')}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Calibration & Baselines */}
        <div className="card flex flex-col gap-4">
          <div className="flex items-center gap-2 mb-1">
            <Activity className="w-4 h-4 text-emerald-400" />
            <p className="text-sm font-semibold text-white">Stress Calibration</p>
          </div>

          {!recalibrating ? (
            <>
              {profile.calibrationCompleted ? (
                <div className="grid grid-cols-2 gap-3">
                  <CalibStat label="Resting GSR" value={`${(profile.baselineGsr ?? 0).toFixed(3)} µS`} color="text-emerald-400" />
                  <CalibStat label="Resting HR" value={`${Math.round(profile.restingHeartRate ?? 0)} bpm`} color="text-red-400" />
                  <CalibStat label="Active GSR" value={`${(profile.activeGsrMean ?? 0).toFixed(3)} µS`} color="text-orange-400" />
                  <CalibStat label="Active HR" value={`${Math.round(profile.activeHrMean ?? 0)} bpm`} color="text-orange-400" />
                  <CalibStat label="Recovery GSR" value={`${(profile.recoveryGsrMean ?? 0).toFixed(3)} µS`} color="text-blue-400" />
                  <CalibStat label="Recovery HR" value={`${Math.round(profile.recoveryHrMean ?? 0)} bpm`} color="text-blue-400" />
                </div>
              ) : (
                <p className="text-sm text-gray-400">No calibration data yet. Run a calibration to personalise your stress thresholds and enable anomaly detection.</p>
              )}

              <button className="btn-secondary flex items-center justify-center gap-2 w-full" onClick={startRecalibration}>
                <RefreshCw className="w-4 h-4" />
                {profile.calibrationCompleted ? 'Recalibrate' : 'Run Calibration'}
              </button>
            </>
          ) : (
            <>
              {/* Running calibration inline */}
              {calibPhase >= 0 && calibPhase < CALIB_PHASES.length && !calibDone && (
                <>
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

                  <div className={clsx('rounded-xl p-4 flex flex-col items-center gap-3', CALIB_PHASES[calibPhase].bg)}>
                    <span className={CALIB_PHASES[calibPhase].color}>{CALIB_PHASES[calibPhase].icon}</span>
                    <p className={clsx('font-bold text-sm', CALIB_PHASES[calibPhase].color)}>
                      {CALIB_PHASES[calibPhase].label}
                    </p>
                    <p className="text-xs text-gray-400 text-center">{CALIB_PHASES[calibPhase].instruction}</p>

                    <div className="w-full bg-surface-700 rounded-full h-2 overflow-hidden">
                      <div className="h-full bg-brand-500 transition-all duration-500"
                        style={{ width: `${(calibElapsed / CALIB_PHASES[calibPhase].durationS) * 100}%` }} />
                    </div>
                    <p className="text-xs text-gray-500 tabular-nums">
                      {Math.ceil(CALIB_PHASES[calibPhase].durationS - calibElapsed)}s remaining
                    </p>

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
                  </div>
                </>
              )}

              {calibDone && (
                <div className="bg-surface-700 rounded-xl p-4 flex flex-col items-center gap-3">
                  <CheckCircle className="w-6 h-6 text-emerald-400" />
                  <p className="text-emerald-400 font-bold text-sm">Recalibration Complete</p>
                  {calibResult && (
                    <div className="grid grid-cols-2 gap-2 w-full text-center">
                      <CalibStat label="Resting GSR" value={`${calibResult.resting_gsr.mean.toFixed(3)} µS`} color="text-emerald-400" />
                      <CalibStat label="Resting HR" value={`${calibResult.resting_hr.mean.toFixed(0)} bpm`} color="text-red-400" />
                      <CalibStat label="Active GSR" value={`${calibResult.active_gsr_mean.toFixed(3)} µS`} color="text-orange-400" />
                      <CalibStat label="Active HR" value={`${calibResult.active_hr_mean.toFixed(0)} bpm`} color="text-orange-400" />
                    </div>
                  )}
                  <button className="btn-secondary text-xs" onClick={() => setRecalibrating(false)}>Done</button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Notifications */}
        <div className="card flex flex-col gap-4">
          <div className="flex items-center gap-2 mb-1">
            <Bell className="w-4 h-4 text-brand-400" />
            <p className="text-sm font-semibold text-white">Notifications</p>
          </div>

          {[
            { key: 'notificationsEnabled', label: 'Enable notifications' },
            { key: 'sessionReminders', label: 'Daily session reminders' },
          ].map(({ key, label }) => (
            <label key={key} className="flex items-center justify-between cursor-pointer">
              <span className="text-sm text-gray-300">{label}</span>
              <div
                onClick={() => setProfile(p => ({ ...p, [key]: !p[key] }))}
                className={clsx('w-10 h-5 rounded-full relative transition-colors cursor-pointer',
                  profile[key] ? 'bg-brand-500' : 'bg-surface-600')}
              >
                <div className={clsx('absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all',
                  profile[key] ? 'left-5' : 'left-0.5')} />
              </div>
            </label>
          ))}
        </div>

        {/* Save */}
        <button className="btn-primary flex items-center justify-center gap-2 w-full" onClick={handleSave}>
          {saved ? (
            <><CheckCircle className="w-4 h-4" /> Saved!</>
          ) : (
            <><Save className="w-4 h-4" /> Save Settings</>
          )}
        </button>
      </div>
    </div>
  )
}

function CalibStat({ label, value, color }) {
  return (
    <div className="bg-surface-700 rounded-xl px-3 py-2 text-center">
      <p className="text-[10px] text-gray-500">{label}</p>
      <p className={clsx('text-sm font-bold', color)}>{value}</p>
    </div>
  )
}
