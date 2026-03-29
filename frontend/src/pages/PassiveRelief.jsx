import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import Header from '../layout/Header.jsx'
import StatCard from '../components/StatCard.jsx'
import AudioPlayer from '../components/AudioPlayer.jsx'
import SpectrogramPanel from '../components/SpectrogramPanel.jsx'
import SessionControls from '../components/SessionControls.jsx'
import GSRChart from '../components/GSRChart.jsx'
import FrequencyBandCard from '../components/FrequencyBandCard.jsx'
import { Activity, Music, Clock, TrendingDown, Check, Heart } from 'lucide-react'
import { useBiometrics } from '../hooks/useBiometrics.js'
import { MOODS, INSTRUMENTS } from '../services/generationService.js'
import { getGsrTimeline } from '../services/deviceService.js'
import { useUserProfile } from '../context/UserProfileContext.jsx'
import { usePassiveSession } from '../context/PassiveSessionContext.jsx'
import clsx from 'clsx'

export default function PassiveRelief() {
  const { profile: userProfile } = useUserProfile()
  const bio = useBiometrics(userProfile)
  const {
    sessionStatus, passiveState, setPassiveState, elapsedSec,
    generating, genError, playerRef,
    handleStart, handleEnd, handlePause, handleStressSpike,
    handleTrackEnding, applyPreferenceChange, initState,
  } = usePassiveSession()

  const [gsrData, setGsrData] = useState([])

  // Pending preference changes — staged until user confirms
  const [pendingMood, setPendingMood] = useState(null)
  const [pendingInstrument, setPendingInstrument] = useState(null)

  useEffect(() => {
    initState(userProfile)
    getGsrTimeline('sess_active').then(setGsrData)
  }, [userProfile])

  // Reset pending when session state changes
  useEffect(() => {
    setPendingMood(null)
    setPendingInstrument(null)
  }, [sessionStatus])

  function formatTime(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, '0')
    const s = (sec % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  if (!passiveState) return <div className="flex-1 flex items-center justify-center text-gray-500">Loading…</div>

  const { adaptiveState, mood, instrument } = passiveState
  const isPlaying = sessionStatus === 'active'
  const isPaused  = sessionStatus === 'paused'
  const isIdle    = sessionStatus === 'idle'

  // Settings are only changeable when paused or idle
  const canChangeSettings = isPaused || isIdle

  // Check if user has pending changes
  const activeMood = pendingMood ?? mood
  const activeInstrument = pendingInstrument ?? instrument
  const hasPendingChanges = (pendingMood && pendingMood !== mood) ||
                            (pendingInstrument && pendingInstrument !== instrument)

  function handleConfirmChanges() {
    const newMood = pendingMood ?? mood
    const newInstrument = pendingInstrument ?? instrument
    setPassiveState(p => ({ ...p, mood: newMood, instrument: newInstrument }))
    // If session is paused, switch to the new pre-generated track and restart inference
    if (isPaused && applyPreferenceChange) {
      applyPreferenceChange(newMood, newInstrument, userProfile)
    }
    setPendingMood(null)
    setPendingInstrument(null)
  }

  const stressColor =
    adaptiveState.stressLevel === 'high' ? 'red' : adaptiveState.stressLevel === 'moderate' ? 'yellow' : 'green'

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Passive Relief" subtitle="Personalized tinnitus-aware music generation" />

      <div className="p-6 flex flex-col gap-5">
        {/* Stats row */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard title="Session Time" value={formatTime(elapsedSec)} icon={<Clock className="w-4 h-4" />} color="brand" />
          <StatCard title="Heart Rate" value={`${bio.heartRate} bpm`} icon={<Heart className="w-4 h-4" />} color="red" />
          <StatCard title="GSR" value={typeof bio.gsr === 'number' ? bio.gsr.toFixed ? bio.gsr.toFixed(2) + ' µS' : bio.gsr : '—'} icon={<Activity className="w-4 h-4" />} color="brand" />
          <StatCard title="Stress Level" value={bio.stressLevel} icon={<Activity className="w-4 h-4" />} color={stressColor} />
          <StatCard title="Predicted Relief" value={`${Math.round(adaptiveState.predictedReliefScore * 100)}%`} icon={<TrendingDown className="w-4 h-4" />} color="green" />
        </div>

        {/* Controls — Simulate Spike button always visible */}
        <SessionControls
          status={sessionStatus}
          onStart={() => handleStart(userProfile)}
          onPause={handlePause}
          onEnd={handleEnd}
          onStressSpike={handleStressSpike}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left col */}
          <div className="flex flex-col gap-5">
            {/* AudioPlayer rendered inline on this page */}
            <AudioPlayer
              ref={playerRef}
              mood={mood}
              bpm={65}
              instrument={instrument}
              loading={generating}
              onTrackEnding={handleTrackEnding}
            />
            {genError && (
              <p className="text-xs text-red-400 px-1">Generation error: {genError}</p>
            )}

            {/* Generation settings — locked during playback */}
            <div className={clsx('card flex flex-col gap-4', isPlaying && 'opacity-60')}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-300">Generation Settings</p>
                {isPlaying && (
                  <span className="text-[10px] text-yellow-400 bg-yellow-500/10 px-2 py-0.5 rounded-full">
                    Pause to change
                  </span>
                )}
              </div>

              <div>
                <label className="label">Mood</label>
                <div className="flex flex-wrap gap-2">
                  {MOODS.map(m => (
                    <button
                      key={m}
                      disabled={isPlaying}
                      onClick={() => setPendingMood(m)}
                      className={clsx(
                        'px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-colors',
                        activeMood === m
                          ? 'bg-brand-500 border-brand-400 text-white'
                          : 'bg-surface-700 border-surface-500 text-gray-400 hover:text-white hover:border-brand-400',
                        isPlaying && 'cursor-not-allowed',
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="label">Instrument</label>
                <div className="flex flex-wrap gap-2">
                  {INSTRUMENTS.map(ins => (
                    <button
                      key={ins}
                      disabled={isPlaying}
                      onClick={() => setPendingInstrument(ins)}
                      className={clsx(
                        'px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-colors',
                        activeInstrument === ins
                          ? 'bg-brand-500 border-brand-400 text-white'
                          : 'bg-surface-700 border-surface-500 text-gray-400 hover:text-white hover:border-brand-400',
                        isPlaying && 'cursor-not-allowed',
                      )}
                    >
                      {ins}
                    </button>
                  ))}
                </div>
              </div>

              {/* Confirm button — only shows when there are pending changes */}
              {hasPendingChanges && canChangeSettings && (
                <button
                  onClick={handleConfirmChanges}
                  className="btn-primary flex items-center justify-center gap-2 w-full"
                >
                  <Check className="w-4 h-4" />
                  Apply Changes
                </button>
              )}
            </div>

            <FrequencyBandCard
              frequencyHz={userProfile.tinnitusFrequencyHz}
              bandLabel={`${((userProfile.tinnitusFrequencyHz - 500) / 1000).toFixed(1)}–${((userProfile.tinnitusFrequencyHz + 500) / 1000).toFixed(1)} kHz`}
              notchDepthDb={userProfile.notchDepthDb ?? 20}
            />
          </div>

          {/* Right col */}
          <div className="flex flex-col gap-5">
            <SpectrogramPanel />
            <GSRChart data={gsrData} baseline={adaptiveState.baselineGsr} />

            <div className="grid grid-cols-4 gap-3">
              <div className="card text-center">
                <p className="text-xs text-gray-400 mb-1">Heart Rate</p>
                <p className="text-base font-bold text-red-400">{bio.heartRate} bpm</p>
              </div>
              <div className="card text-center">
                <p className="text-xs text-gray-400 mb-1">GSR</p>
                <p className="text-base font-bold text-brand-300">{typeof bio.gsr === 'number' && bio.gsr.toFixed ? bio.gsr.toFixed(2) : bio.gsr}</p>
              </div>
              <div className="card text-center">
                <p className="text-xs text-gray-400 mb-1">Stress</p>
                <p className={`text-base font-bold capitalize ${stressColor === 'red' ? 'text-red-400' : stressColor === 'yellow' ? 'text-yellow-400' : 'text-emerald-400'}`}>
                  {bio.stressLevel}
                </p>
              </div>
              <div className="card text-center">
                <p className="text-xs text-gray-400 mb-1">Relief</p>
                <p className="text-base font-bold text-emerald-400">{Math.round(adaptiveState.predictedReliefScore * 100)}%</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
