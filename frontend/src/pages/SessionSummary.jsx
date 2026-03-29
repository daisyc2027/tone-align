import { useEffect, useState } from 'react'
import Header from '../layout/Header.jsx'
import StatCard from '../components/StatCard.jsx'
import HistoryChart from '../charts/HistoryChart.jsx'
import { Clock, TrendingDown, Music, Radio } from 'lucide-react'
import { getWeeklySummary, getSessionHistory } from '../services/sessionService.js'
import { buildSessionSummary } from '../mock/sessionSummary.js'
import { useUserProfile } from '../context/UserProfileContext.jsx'

export default function SessionSummary() {
  const { profile } = useUserProfile()
  const [summary, setSummary] = useState(null)
  const [weekly, setWeekly] = useState([])
  const [history, setHistory] = useState([])

  useEffect(() => {
    // Build summary from user's actual profile data (tinnitus freq, baseline GSR)
    setSummary(buildSessionSummary(profile))
    getWeeklySummary(profile.userId).then(setWeekly)
    getSessionHistory(profile.userId).then(setHistory)
  }, [profile])

  if (!summary) return <div className="flex-1 flex items-center justify-center text-gray-500">Loading…</div>

  // Derive blocked band from profile if not stored on the session
  const freq = profile.tinnitusFrequencyHz ?? 8000
  const blockedBand = summary.blockedBandHz ?? [freq - 500, freq + 500]

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Session Summary" subtitle={`Session on ${new Date(summary.startedAt).toLocaleDateString()}`} />

      <div className="p-6 flex flex-col gap-5">
        {/* Key metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Stress Reduction"
            value={`${summary.stressReductionPercent}%`}
            icon={<TrendingDown className="w-4 h-4" />}
            color="green"
            trend="↓ from baseline"
          />
          <StatCard
            title="Listening Time"
            value={summary.durationMinutes}
            unit="min"
            icon={<Clock className="w-4 h-4" />}
            color="brand"
          />
          <StatCard
            title="Mode"
            value={summary.mode.charAt(0).toUpperCase() + summary.mode.slice(1)}
            icon={<Music className="w-4 h-4" />}
            color="brand"
          />
          <StatCard
            title="Blocked Band"
            value={`${(blockedBand[0] / 1000).toFixed(1)}–${(blockedBand[1] / 1000).toFixed(1)}`}
            unit="kHz"
            icon={<Radio className="w-4 h-4" />}
            color="red"
          />
        </div>

        {/* Session notes */}
        {summary.notes && (
          <div className="card">
            <p className="text-sm font-semibold text-gray-300 mb-2">Notes</p>
            <p className="text-sm text-gray-400 leading-relaxed">{summary.notes}</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Weekly chart */}
          <HistoryChart data={weekly} />

          {/* Recent sessions */}
          <div className="card flex flex-col gap-3">
            <p className="text-sm font-semibold text-gray-300">Recent Sessions</p>
            <div className="flex flex-col gap-2">
              {history.map(s => (
                <div key={s.sessionId} className="flex items-center justify-between py-2.5 border-b border-surface-600 last:border-0">
                  <div>
                    <p className="text-sm text-white font-medium capitalize">{s.mode}</p>
                    <p className="text-xs text-gray-500">{s.date}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-brand-300">{s.durationMinutes} min</p>
                    {s.stressReductionPercent != null && (
                      <p className="text-xs text-emerald-400">−{s.stressReductionPercent}% stress</p>
                    )}
                    {s.accuracyPercent != null && (
                      <p className="text-xs text-purple-400">{s.accuracyPercent}% accuracy</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* GSR comparison */}
        <div className="grid grid-cols-3 gap-4">
          <div className="card text-center">
            <p className="text-xs text-gray-400 mb-1">Your Baseline</p>
            <p className="text-2xl font-bold text-gray-300">{(profile.baselineGsr ?? 0.38).toFixed(2)} µS</p>
            <p className="text-xs text-gray-500 mt-1">Resting GSR</p>
          </div>
          <div className="card text-center">
            <p className="text-xs text-gray-400 mb-1">GSR at Start</p>
            <p className="text-2xl font-bold text-red-400">{summary.avgGsrStart.toFixed(2)} µS</p>
            <p className="text-xs text-gray-500 mt-1">Higher = more stress</p>
          </div>
          <div className="card text-center">
            <p className="text-xs text-gray-400 mb-1">GSR at End</p>
            <p className="text-2xl font-bold text-emerald-400">{summary.avgGsrEnd.toFixed(2)} µS</p>
            <p className="text-xs text-gray-500 mt-1">{summary.avgGsrEnd <= (profile.baselineGsr ?? 0.38) + 0.05 ? 'Near baseline' : 'Improvement detected'}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
