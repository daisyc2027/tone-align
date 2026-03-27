import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

/**
 * HistoryChart — weekly session history (stress reduction % per day).
 * TODO: Replace with real data from sessionService.getWeeklySummary(userId).
 *
 * Props: data (array of { day, stressReduction, minutes })
 */
export default function HistoryChart({ data = [] }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-gray-300">Weekly Stress Relief</p>
        <span className="badge bg-surface-700 text-gray-400 text-xs">Past 7 days</span>
      </div>
      <ResponsiveContainer width="100%" height={140}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
          <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#6b7280' }} />
          <YAxis domain={[0, 40]} tick={{ fontSize: 10, fill: '#6b7280' }} unit="%" />
          <Tooltip
            contentStyle={{ background: '#1e2535', border: '1px solid #262f42', borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: '#9ca3af' }}
            formatter={(v) => [`${v}%`, 'Stress reduction']}
          />
          <Bar dataKey="stressReduction" radius={[4, 4, 0, 0]}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.stressReduction > 0 ? '#3b63f6' : '#262f42'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
