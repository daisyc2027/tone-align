import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid } from 'recharts'

/**
 * StressChart — stress level trend chart for the passive relief page.
 * TODO: Replace with live data from deviceService.getGsrTimeline() via a useEffect hook.
 *
 * Props: data (array of { t, gsr }), baseline (number)
 */
export default function StressChart({ data = [], baseline = 0.38 }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-gray-300">Stress Timeline</p>
        <span className="badge bg-surface-700 text-gray-400 text-xs">This session</span>
      </div>
      <ResponsiveContainer width="100%" height={140}>
        <LineChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#262f42" />
          <XAxis dataKey="t" tick={{ fontSize: 10, fill: '#6b7280' }} interval={Math.max(1, Math.floor(data.length / 8))} />
          <YAxis domain={[0.1, 0.9]} tick={{ fontSize: 10, fill: '#6b7280' }} />
          <Tooltip
            contentStyle={{ background: '#1e2535', border: '1px solid #262f42', borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: '#9ca3af' }}
            itemStyle={{ color: '#93b4fd' }}
          />
          <ReferenceLine y={baseline} stroke="#facc15" strokeDasharray="4 3" strokeWidth={1} />
          <Line type="monotone" dataKey="gsr" stroke="#f87171" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
