/**
 * ModeCard — card displayed on the Training Dashboard for one game mode.
 * Shows current / best level, last score, and a quick-start button.
 */

import clsx from 'clsx'
import { ChevronRight, Star, Trophy, Clock } from 'lucide-react'

/**
 * @param {ReactNode} icon          - lucide icon element for the game type
 * @param {string}    title         - game display name
 * @param {string}    description   - one-line description
 * @param {object}    stats         - { currentLevel, bestLevel, lastScore, lastPlayedAt, totalPlays }
 * @param {string}    accentClass   - Tailwind bg class for icon background, e.g. 'bg-brand-500/20'
 * @param {string}    iconClass     - Tailwind text class for icon colour, e.g. 'text-brand-400'
 * @param {Function}  onStart       - called when the Quick Start button is clicked
 */
export default function ModeCard({
  icon, title, description, stats, accentClass, iconClass, onStart,
}) {
  const { currentLevel, bestLevel, lastScore, lastPlayedAt, totalPlays } = stats ?? {}

  const playedLabel = lastPlayedAt
    ? formatRelativeDate(lastPlayedAt)
    : 'Never played'

  return (
    <div className="card flex flex-col gap-5 hover:border-surface-500 transition-colors">

      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-1">
        <div className="flex items-center gap-3">
          <div className={clsx('w-11 h-11 rounded-xl flex items-center justify-center shrink-0', accentClass)}>
            <span className={iconClass}>{icon}</span>
          </div>
          <div className="min-h-[3rem]">
            <h3 className="text-sm font-semibold text-white leading-tight">{title}</h3>
            <p className="text-xs text-gray-500 mt-0.5 leading-tight">{description}</p>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-2">
        <Chip
          label="Level"
          value={currentLevel ?? '—'}
          icon={<Star className="w-3 h-3" />}
          iconClass="text-yellow-400"
        />
        <Chip
          label="Best"
          value={bestLevel != null ? `Lvl ${bestLevel}` : '—'}
          icon={<Trophy className="w-3 h-3" />}
          iconClass="text-orange-400"
        />
        <Chip
          label="Last score"
          value={lastScore ?? '—'}
          icon={<ChevronRight className="w-3 h-3 opacity-0" />} // spacer
          iconClass=""
        />
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-auto">
        <div className="flex items-center gap-1 text-[11px] text-gray-600">
          <Clock className="w-3 h-3" />
          <span>{playedLabel}</span>
          {totalPlays != null && totalPlays > 0 && (
            <span className="text-gray-700 ml-1">· {totalPlays} plays</span>
          )}
        </div>

        <button
          onClick={onStart}
          className={clsx(
            'flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl',
            'bg-brand-500/15 text-brand-300 hover:bg-brand-500/25 transition-colors',
          )}
        >
          Quick Start
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

    </div>
  )
}

function Chip({ label, value, icon, iconClass }) {
  return (
    <div className="bg-surface-700 rounded-xl px-2 py-2.5 flex flex-col items-center gap-1 text-center">
      <span className="text-sm font-bold text-white tabular-nums leading-none">{value}</span>
      <span className="text-[10px] text-gray-500 leading-none">{label}</span>
    </div>
  )
}

function formatRelativeDate(isoString) {
  const date = new Date(isoString)
  const now  = new Date()
  const diffMs = now - date
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7)   return `${diffDays}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
