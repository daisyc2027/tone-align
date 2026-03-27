/**
 * StreakCard — displays daily streak, best streak, and total sessions
 * at the top of the Training Dashboard.
 */

import clsx from 'clsx'
import { Flame, Trophy, Activity } from 'lucide-react'

/**
 * @param {number} dailyStreak            - current days-in-a-row streak
 * @param {number} bestStreak             - all-time best streak
 * @param {number} totalSessionsCompleted - lifetime sessions
 * @param {string} lastPlayedAt           - ISO timestamp of last session
 */
export default function StreakCard({ dailyStreak, bestStreak, totalSessionsCompleted, lastPlayedAt }) {
  const streakColor = dailyStreak >= 7
    ? 'text-orange-400'
    : dailyStreak >= 3
    ? 'text-yellow-400'
    : 'text-gray-400'

  const flameColor = dailyStreak >= 3 ? 'text-orange-400' : 'text-gray-600'

  return (
    <div className="card flex flex-col gap-5">

      {/* Top row — headline streak */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Daily Streak</p>
          <div className="flex items-end gap-2 mt-1">
            <Flame className={clsx('w-6 h-6 mb-0.5', flameColor)} />
            <span className={clsx('text-4xl font-bold tabular-nums leading-none', streakColor)}>
              {dailyStreak}
            </span>
            <span className="text-gray-500 text-sm mb-0.5">days</span>
          </div>
        </div>
        {dailyStreak >= 3 && (
          <div className={clsx(
            'text-xs font-semibold px-3 py-1.5 rounded-full',
            dailyStreak >= 7
              ? 'bg-orange-500/20 text-orange-300'
              : 'bg-yellow-500/20 text-yellow-300',
          )}>
            {dailyStreak >= 7 ? '🔥 On fire!' : '⚡ Keep going!'}
          </div>
        )}
      </div>

      {/* Bottom stat chips */}
      <div className="grid grid-cols-2 gap-3">
        <StatChip
          icon={<Trophy className="w-4 h-4 text-yellow-400" />}
          label="Best streak"
          value={`${bestStreak} days`}
        />
        <StatChip
          icon={<Activity className="w-4 h-4 text-brand-400" />}
          label="Total sessions"
          value={totalSessionsCompleted}
        />
      </div>

    </div>
  )
}

function StatChip({ icon, label, value }) {
  return (
    <div className="bg-surface-700 rounded-xl px-3 py-3 flex items-center gap-3">
      {icon}
      <div>
        <p className="text-sm font-bold text-white leading-none">{value}</p>
        <p className="text-[11px] text-gray-500 mt-0.5 leading-none">{label}</p>
      </div>
    </div>
  )
}
