import clsx from 'clsx'

/**
 * StatCard — generic metric display tile.
 * Props: title, value, unit, icon (React node), trend ('+12%'), color ('brand'|'green'|'yellow'|'red')
 */
export default function StatCard({ title, value, unit, icon, trend, color = 'brand', className }) {
  const colorMap = {
    brand:  'text-brand-400',
    green:  'text-emerald-400',
    yellow: 'text-yellow-400',
    red:    'text-red-400',
    purple: 'text-purple-400',
  }

  return (
    <div className={clsx('card flex flex-col gap-3', className)}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-400 font-medium">{title}</p>
        {icon && (
          <div className={clsx('w-8 h-8 rounded-lg bg-surface-700 flex items-center justify-center', colorMap[color])}>
            {icon}
          </div>
        )}
      </div>
      <div className="flex items-end gap-1.5">
        <span className={clsx('text-2xl font-bold', colorMap[color])}>{value}</span>
        {unit && <span className="text-sm text-gray-400 mb-0.5">{unit}</span>}
      </div>
      {trend && (
        <p className="text-xs text-gray-500">{trend}</p>
      )}
    </div>
  )
}
