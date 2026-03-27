import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts'
import { mockGsrTimeline } from '../mock/gsrTimeline.js'

/**
 * GSRChart — plots GSR (galvanic skin response) over session time.
 * TODO: Replace mockGsrTimeline with a live data subscription via useGsrStream() hook.
 *       The hook will push samples received from the headband via WebSocket.
 *
 * Props: data (array of { t, gsr }), baseline (number)
 */
export default function GSRChart({ data = mockGsrTimeline, baseline = 0.38 }) {
  const formatted = data.map(d => ({ ...d, t: `${d.t}s` }))

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-gray-300">GSR (Stress Proxy)</p>
        <span className="badge bg-surface-700 text-gray-400 text-xs">Mock data</span>
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <AreaChart data={formatted} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="gsrGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#608bfa" stopOpacity={0.4} />
              <stop offset="95%" stopColor="#608bfa" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="t" tick={{ fontSize: 10, fill: '#6b7280' }} interval={11} />
          <YAxis domain={[0.2, 0.9]} tick={{ fontSize: 10, fill: '#6b7280' }} />
          <Tooltip
            contentStyle={{ background: '#1e2535', border: '1px solid #262f42', borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: '#9ca3af' }}
            itemStyle={{ color: '#93b4fd' }}
          />
          <ReferenceLine y={baseline} stroke="#facc15" strokeDasharray="4 3" strokeWidth={1} label={{ value: 'baseline', fill: '#facc15', fontSize: 9 }} />
          <Area type="monotone" dataKey="gsr" stroke="#608bfa" fill="url(#gsrGrad)" strokeWidth={2} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
      <p className="text-xs text-gray-500 mt-2">
        Baseline: {baseline} µS · Higher = more stress
      </p>
    </div>
  )
}
