import { Play, Pause, Square, Zap } from 'lucide-react'
import clsx from 'clsx'

/**
 * SessionControls — start / pause / end / simulate stress spike.
 * Props: status ('idle'|'active'|'paused'), onStart, onPause, onEnd, onStressSpike
 */
export default function SessionControls({ status = 'idle', onStart, onPause, onEnd, onStressSpike }) {
  const isActive = status === 'active'
  const isPaused = status === 'paused'
  const isIdle   = status === 'idle'

  return (
    <div className="card flex flex-wrap items-center gap-3">
      <p className="text-sm font-semibold text-gray-300 mr-2 shrink-0">Controls</p>

      {(isIdle || isPaused) && (
        <button className="btn-primary flex items-center gap-2" onClick={onStart}>
          <Play className="w-4 h-4" />
          {isPaused ? 'Resume' : 'Start Session'}
        </button>
      )}

      {isActive && (
        <button className="btn-secondary flex items-center gap-2" onClick={onPause}>
          <Pause className="w-4 h-4" />
          Pause
        </button>
      )}

      {!isIdle && (
        <button
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 font-medium text-sm transition-colors"
          onClick={onEnd}
        >
          <Square className="w-4 h-4" />
          End Session
        </button>
      )}

      {/* Simulate stress spike — useful for demo / testing adaptation logic */}
      {isActive && (
        <button
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/20 font-medium text-sm transition-colors ml-auto"
          onClick={onStressSpike}
          title="Simulate a stress spike for demo purposes"
        >
          <Zap className="w-4 h-4" />
          Simulate Spike
        </button>
      )}
    </div>
  )
}
