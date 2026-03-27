import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import Sidebar from './Sidebar.jsx'
import AudioPlayer from '../components/AudioPlayer.jsx'
import { usePassiveSession } from '../context/PassiveSessionContext.jsx'
import { Headphones, Square, Clock } from 'lucide-react'

function formatTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0')
  const s = (sec % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

export default function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    sessionStatus, passiveState, elapsedSec,
    generating, playerRef, handleEnd, handleTrackEnding,
  } = usePassiveSession()

  const isOnRelief = location.pathname === '/relief'
  const isActive   = sessionStatus === 'active' || sessionStatus === 'paused'

  return (
    <div className="flex min-h-screen bg-surface-900">
      <Sidebar />
      <main className="flex-1 flex flex-col min-w-0 overflow-auto">
        <Outlet />

        {/* Persistent AudioPlayer — always mounted, hidden when no session.
            The <audio> elements stay alive across route changes so music
            keeps playing when the user visits Training, Profile, etc. */}
        <div className={isActive ? 'hidden' : 'hidden'}>
          <AudioPlayer
            ref={playerRef}
            mood={passiveState?.mood ?? 'calm'}
            bpm={passiveState?.bpm ?? 65}
            instrument={passiveState?.instrument ?? 'piano'}
            loading={generating}
            onTrackEnding={handleTrackEnding}
          />
        </div>

        {/* Mini "Now Playing" bar — shown on every page EXCEPT /relief
            while a passive session is active. Lets the user see status
            and stop the session from anywhere. */}
        {isActive && !isOnRelief && (
          <div className="sticky bottom-0 border-t border-surface-600 bg-surface-800/95 backdrop-blur-sm px-4 py-2.5 flex items-center gap-4 z-20">
            <button
              onClick={() => navigate('/relief')}
              className="flex items-center gap-2 text-sm text-brand-300 hover:text-brand-200 transition-colors"
            >
              <Headphones className="w-4 h-4" />
              <span className="font-medium">Passive Relief</span>
            </button>

            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <Clock className="w-3 h-3" />
              <span className="tabular-nums">{formatTime(elapsedSec)}</span>
            </div>

            {passiveState && (
              <span className="text-xs text-gray-600 capitalize">
                {passiveState.mood} · {passiveState.instrument}
              </span>
            )}

            <div className="flex-1" />

            <button
              onClick={handleEnd}
              className="flex items-center gap-1.5 text-xs font-medium text-red-400 hover:text-red-300 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 transition-colors"
            >
              <Square className="w-3 h-3" />
              Stop Session
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
