/**
 * BadgeDisplay — grid of earned and locked badges.
 * Earned badges are fully visible; locked ones are dimmed with a lock overlay.
 *
 * TODO: fetch badges from GET /api/badges/{userId} once the reward system
 *       is implemented on the backend. For now, pass mockTrainingProgress.badges.
 */

import clsx from 'clsx'

/**
 * @param {Array} badges - array of badge objects from mockTrainingProgress.badges
 */
export default function BadgeDisplay({ badges = [] }) {
  const earned = badges.filter(b => b.earned)
  const locked = badges.filter(b => !b.earned)

  return (
    <div className="card flex flex-col gap-4">

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Badges &amp; Rewards</h3>
        <span className="text-xs text-gray-500">
          {earned.length} / {badges.length} earned
        </span>
      </div>

      <div className="grid grid-cols-4 gap-3">
        {earned.map(badge => (
          <BadgeTile key={badge.id} badge={badge} earned />
        ))}
        {locked.map(badge => (
          <BadgeTile key={badge.id} badge={badge} earned={false} />
        ))}
      </div>

    </div>
  )
}

function BadgeTile({ badge, earned }) {
  return (
    <div
      title={badge.description}
      className={clsx(
        'flex flex-col items-center gap-2 rounded-2xl p-3 text-center transition-opacity',
        earned
          ? 'bg-surface-700 border border-surface-600'
          : 'bg-surface-800 border border-surface-700 opacity-40 grayscale',
      )}
    >
      <span className="text-2xl leading-none">{badge.icon}</span>
      <p className={clsx(
        'text-[10px] font-semibold leading-tight',
        earned ? 'text-gray-300' : 'text-gray-600',
      )}>
        {badge.label}
      </p>
      {earned && badge.earnedAt && (
        <p className="text-[9px] text-gray-600 leading-none">{badge.earnedAt}</p>
      )}
      {!earned && (
        <p className="text-[9px] text-gray-700 leading-none">Locked</p>
      )}
    </div>
  )
}
