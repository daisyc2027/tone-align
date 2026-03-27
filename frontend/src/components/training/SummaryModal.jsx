/**
 * SummaryModal — full-screen summary overlay shown after any training game ends.
 *
 * Rendered by each game page when phase === 'summary'.
 * Handles all three game types; pass whichever stats are relevant — missing
 * ones are gracefully omitted from the display.
 *
 * TODO: when badge unlock logic is added to the backend, pass `newBadge`
 *       from the saveTrainingResult response to display the reward here.
 */

import clsx from 'clsx'
import { Trophy, Brain, ArrowLeft } from 'lucide-react'

/**
 * @param {string}   gameTitle    - display name of the game
 * @param {object}   stats        - { score, accuracy, bestStreak, avgHitRT,
 *                                    avgResponseTime, difficultyReached,
 *                                    roundsCompleted, correctRounds,
 *                                    hits, misses, falseAlarms, correctRejections }
 * @param {object}   newBadge     - optional newly unlocked badge { icon, label, description }
 * @param {Function} onPlayAgain  - restart the same game
 * @param {Function} onDashboard  - navigate back to /training
 */
export default function SummaryModal({ gameTitle, stats, newBadge, onPlayAgain, onDashboard }) {
  const {
    score, accuracy, bestStreak, avgHitRT, avgResponseTime,
    difficultyReached, roundsCompleted, correctRounds,
    hits, misses, falseAlarms, correctRejections,
  } = stats ?? {}

  const tier        = accuracy >= 80 ? 'gold' : accuracy >= 60 ? 'silver' : 'bronze'
  const tierConfig  = {
    gold:   { bg: 'bg-yellow-500/20', icon: 'text-yellow-400', headline: 'Excellent!' },
    silver: { bg: 'bg-brand-500/20',  icon: 'text-brand-400',  headline: 'Good work!' },
    bronze: { bg: 'bg-surface-700',   icon: 'text-gray-500',   headline: 'Keep training!' },
  }[tier]

  // Build the stat tiles dynamically — omit null/undefined values
  const statTiles = [
    { label: 'Score',           value: score,                                    color: 'text-yellow-400'  },
    { label: 'Accuracy',        value: accuracy != null ? `${accuracy}%` : null, color: 'text-emerald-400' },
    { label: 'Best Streak',     value: bestStreak,                               color: 'text-orange-400'  },
    { label: 'Avg Reaction',    value: formatRT(avgHitRT ?? avgResponseTime),    color: 'text-purple-400'  },
    { label: 'Level Reached',   value: difficultyReached != null ? `Lvl ${difficultyReached}` : null, color: 'text-brand-300' },
    { label: 'Rounds',          value: roundsCompleted,                          color: 'text-gray-300'    },
    // Reaction-time-specific
    correctRejections != null && { label: 'Correct',  value: hits != null ? `${hits + correctRejections}/${roundsCompleted}` : null, color: 'text-emerald-400' },
    // Memory-specific
    correctRounds     != null && correctRejections == null && { label: 'Correct Seq', value: correctRounds != null ? `${correctRounds}/${roundsCompleted}` : null, color: 'text-emerald-400' },
  ].filter(Boolean).filter(t => t.value != null)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-900/90 backdrop-blur-sm p-4">
      <div className="card max-w-lg w-full flex flex-col gap-6 animate-in fade-in duration-200">

        {/* Trophy header */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className={clsx('w-16 h-16 rounded-2xl flex items-center justify-center', tierConfig.bg)}>
            <Trophy className={clsx('w-8 h-8', tierConfig.icon)} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">{tierConfig.headline}</h2>
            <p className="text-sm text-gray-400 mt-0.5">{gameTitle} · {roundsCompleted} rounds</p>
          </div>
        </div>

        {/* Stat grid */}
        <div className="grid grid-cols-3 gap-2.5">
          {statTiles.map(({ label, value, color }) => (
            <div key={label} className="bg-surface-700 rounded-xl py-4 text-center">
              <p className={clsx('text-lg font-bold tabular-nums leading-none', color)}>{value}</p>
              <p className="text-[10px] text-gray-500 mt-1 leading-none">{label}</p>
            </div>
          ))}
        </div>

        {/* Performance quip */}
        {avgHitRT != null || avgResponseTime != null ? (
          <p className="text-sm text-gray-500 text-center bg-surface-700 rounded-xl px-4 py-3">
            {(avgHitRT ?? avgResponseTime) < 800
              ? '⚡ Lightning-fast reactions!'
              : (avgHitRT ?? avgResponseTime) < 1400
              ? '🎯 Solid and consistent!'
              : 'Keep training — reaction time improves with practice!'}
          </p>
        ) : accuracy != null ? (
          <p className="text-sm text-gray-500 text-center bg-surface-700 rounded-xl px-4 py-3">
            {accuracy >= 90
              ? '🏆 Near-perfect session!'
              : accuracy >= 75
              ? '🎯 Great accuracy — push for 90%!'
              : 'Consistency builds over time — keep at it!'}
          </p>
        ) : null}

        {/* Badge unlock */}
        {/* TODO: show newBadge from saveTrainingResult response once backend returns it */}
        {newBadge && (
          <div className="flex items-center gap-3 bg-yellow-500/10 border border-yellow-500/30 rounded-xl px-4 py-3">
            <span className="text-3xl">{newBadge.icon}</span>
            <div>
              <p className="text-sm font-bold text-yellow-300">Badge unlocked!</p>
              <p className="text-xs text-yellow-500/80">{newBadge.label} — {newBadge.description}</p>
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-3">
          <button
            onClick={onDashboard}
            className="btn-secondary flex items-center gap-2 flex-1 justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
            Dashboard
          </button>
          <button
            onClick={onPlayAgain}
            className="btn-primary flex items-center gap-2 flex-1 justify-center"
          >
            <Brain className="w-4 h-4" />
            Play Again
          </button>
        </div>

      </div>
    </div>
  )
}

function formatRT(ms) {
  if (ms == null) return null
  return `${ms} ms`
}
