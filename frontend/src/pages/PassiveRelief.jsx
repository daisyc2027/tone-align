import { useEffect, useState } from 'react'
import Header from '../layout/Header.jsx'
import StatCard from '../components/StatCard.jsx'
import AudioPlayer from '../components/AudioPlayer.jsx'
import SpectrogramPanel from '../components/SpectrogramPanel.jsx'
import SessionControls from '../components/SessionControls.jsx'
import GSRChart from '../components/GSRChart.jsx'
import FrequencyBandCard from '../components/FrequencyBandCard.jsx'
import { Activity, Music, Clock, TrendingDown } from 'lucide-react'
import { getGsrTimeline } from '../services/deviceService.js'
import { useUserProfile } from '../context/UserProfileContext.jsx'
import { usePassiveSession } from '../context/PassiveSessionContext.jsx'

const MOODS = ['calm', 'focused', 'energized', 'dreamy']
const INSTRUMENTS = ['piano', 'strings', 'ambient-pad', 'guitar', 'bells']

export default function PassiveRelief() {
  const { profile: userProfile } = useUserProfile()
  const {
    sessionStatus, passiveState, setPassiveState, elapsedSec,
    generating, genError, playerRef,
    handleStart, handleEnd, handlePause, handleStressSpike,
    handleTrackEnding, initState,
  } = usePassiveSession()

  const [gsrData, setGsrData] = useState([])

  // Initialize passive state from profile (only if not already set)
  useEffect(() => {
    initState(userProfile)
    getGsrTimeline('sess_active').then(setGsrData)
  }, [userProfile])

  function formatTime(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, '0')
    const s = (sec % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  if (!passiveState) return <div className="flex-1 flex items-center justify-center text-gray-500">Loading…</div>

  const { adaptiveState, mood, bpm, instrument } = passiveState

  const stressColor =
    adaptiveState.stressLevel === 'high' ? 'red' : adaptiveState.stressLevel === 'moderate' ? 'yellow' : 'green'

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Passive Relief" subtitle="Personalized tinnitus-aware music generation" />

      <div className="p-6 flex flex-col gap-5">
        {/* Stats row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Mode" value="Passive" icon={<Music className="w-4 h-4" />} color="brand" />
          <StatCard
            title="Session Time"
            value={formatTime(elapsedSec)}
            icon={<Clock className="w-4 h-4" />}
            color="brand"
          />
          <StatCard
            title="Stress Level"
            value={adaptiveState.stressLevel}
            icon={<Activity className="w-4 h-4" />}
            color={stressColor}
          />
          <StatCard
            title="Predicted Relief"
            value={`${Math.round(adaptiveState.predictedReliefScore * 100)}%`}
            icon={<TrendingDown className="w-4 h-4" />}
            color="green"
          />
        </div>

        {/* Controls */}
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
            {/* Audio player — visible inline on this page for full controls */}
            <AudioPlayer
              ref={playerRef}
              mood={mood}
              bpm={bpm}
              instrument={instrument}
              loading={generating}
              onTrackEnding={handleTrackEnding}
            />
            {genError && (
              <p className="text-xs text-red-400 px-1">Generation error: {genError}</p>
            )}

            {/* Mood / BPM / Instrument selectors */}
            <div className="card flex flex-col gap-4">
              <p className="text-sm font-semibold text-gray-300">Generation Settings</p>
              <div>
                <label className="label">Mood</label>
                <div className="flex flex-wrap gap-2">
                  {MOODS.map(m => (
                    <button
                      key={m}
                      onClick={() => setPassiveState(p => ({ ...p, mood: m }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-colors ${
                        mood === m ? 'bg-brand-500 border-brand-400 text-white' : 'bg-surface-700 border-surface-500 text-gray-400 hover:text-white hover:border-brand-400'
                      }`}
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
                      onClick={() => setPassiveState(p => ({ ...p, instrument: ins }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-colors ${
                        instrument === ins ? 'bg-brand-500 border-brand-400 text-white' : 'bg-surface-700 border-surface-500 text-gray-400 hover:text-white hover:border-brand-400'
                      }`}
                    >
                      {ins}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label">BPM: {bpm}</label>
                <input
                  type="range"
                  min={50} max={90} step={1}
                  value={bpm}
                  onChange={e => setPassiveState(p => ({ ...p, bpm: Number(e.target.value) }))}
                  className="w-full accent-brand-400"
                />
              </div>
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

            {/* Adaptive state cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="card text-center">
                <p className="text-xs text-gray-400 mb-1">Stress</p>
                <p className={`text-base font-bold capitalize ${stressColor === 'red' ? 'text-red-400' : stressColor === 'yellow' ? 'text-yellow-400' : 'text-emerald-400'}`}>
                  {adaptiveState.stressLevel}
                </p>
              </div>
              <div className="card text-center">
                <p className="text-xs text-gray-400 mb-1">GSR</p>
                <p className="text-base font-bold text-brand-300">{adaptiveState.currentGsr.toFixed(2)} µS</p>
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
