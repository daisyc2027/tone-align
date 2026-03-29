/**
 * TrainingMode — Training Dashboard (main page at /training).
 *
 * Shows:
 *   - Streak & totals (StreakCard)
 *   - 3 mode cards with quick-start buttons
 *   - Badges & rewards (BadgeDisplay)
 *   - Progress charts: 7-day activity, accuracy trend, reaction time trend
 *
 * Backend integration points:
 *   - getTrainingProgress() → TODO: GET /api/training/progress/{userId}
 *   - getTrainingHistory()  → TODO: GET /api/training/history/{userId}
 *   - Badge state → TODO: GET /api/badges/{userId} (endpoint not yet built)
 */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts'
import Header from '../layout/Header.jsx'
import ModeCard    from '../components/training/ModeCard.jsx'
import StreakCard   from '../components/training/StreakCard.jsx'
import ProgressCard from '../components/training/ProgressCard.jsx'
import BadgeDisplay from '../components/training/BadgeDisplay.jsx'
import { getTrainingProgress } from '../services/trainingService.js'
import { useUserProfile } from '../context/UserProfileContext.jsx'
import { Brain, Target, Layers } from 'lucide-react'

// ── Recharts shared style helpers ──────────────────────────────────────────
const CHART_COLORS = {
  brand:  '#6366f1',  // indigo-ish (brand-500)
  green:  '#34d399',  // emerald-400
  purple: '#a78bfa',  // violet-400
  grid:   '#374151',  // surface-ish
  axis:   '#6b7280',  // gray-500
  tooltip: { bg: '#1f2937', border: '#374151', text: '#f9fafb' },
}

const CustomTooltipStyle = {
  contentStyle: {
    background: CHART_COLORS.tooltip.bg,
    border:     `1px solid ${CHART_COLORS.tooltip.border}`,
    borderRadius: 10,
    color:      CHART_COLORS.tooltip.text,
    fontSize:   12,
  },
}

// ── Game mode definitions (drives the three ModeCards) ────────────────────
const MODES = [
  {
    key:         'frequency',
    title:       'Frequency Discrimination',
    description: 'Which tone was higher in pitch?',
    path:        '/training/frequency',
    icon:        <Brain className="w-5 h-5" />,
    accentClass: 'bg-brand-500/20',
    iconClass:   'text-brand-400',
  },
  {
    key:         'reaction',
    title:       'Target Detection',
    description: 'Hit the target tone — ignore distractors',
    path:        '/training/reaction',
    icon:        <Target className="w-5 h-5" />,
    accentClass: 'bg-indigo-500/20',
    iconClass:   'text-indigo-400',
  },
  {
    key:         'memory',
    title:       'Tone Memory',
    description: 'Watch the sequence, then reproduce it',
    path:        '/training/memory',
    icon:        <Layers className="w-5 h-5" />,
    accentClass: 'bg-violet-500/20',
    iconClass:   'text-violet-400',
  },
]

// ── Main dashboard ─────────────────────────────────────────────────────────

export default function TrainingDashboard() {
  const navigate  = useNavigate()
  const { profile: userProfile } = useUserProfile()
  const [progress, setProgress] = useState(null)
  const [loading,  setLoading]  = useState(true)

  useEffect(() => {
    // TODO: replace userId with real auth'd user once auth is implemented
    getTrainingProgress(userProfile.userId, userProfile)
      .then(data => { setProgress(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Training" subtitle="Sharpen your tonal perception" />

      <div className="flex-1 overflow-y-auto">
        <div className="p-6 flex flex-col gap-6 max-w-3xl mx-auto">

          {/* ── Streak & totals ──────────────────────────────────────────── */}
          {progress && (
            <StreakCard
              dailyStreak={progress.dailyStreak}
              bestStreak={progress.bestStreak}
              totalSessionsCompleted={progress.totalSessionsCompleted}
              lastPlayedAt={progress.lastPlayedAt}
            />
          )}

          {/* ── Game mode cards ──────────────────────────────────────────── */}
          <section>
            <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
              Game Modes
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {MODES.map(mode => (
                <ModeCard
                  key={mode.key}
                  icon={mode.icon}
                  title={mode.title}
                  description={mode.description}
                  accentClass={mode.accentClass}
                  iconClass={mode.iconClass}
                  stats={progress?.modes?.[mode.key] ?? {}}
                  onStart={() => navigate(mode.path)}
                />
              ))}
            </div>
          </section>

          {/* ── Progress charts ──────────────────────────────────────────── */}
          {progress && (
            <section>
              <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                Progress
              </h2>
              {/* TODO: replace mock chart data with real results from
                        GET /api/training/history/{userId}
                        after deriving per-day session counts and accuracy trends server-side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                <ProgressCard title="7-Day Activity" subtitle="Sessions completed per day">
                  <ResponsiveContainer width="100%" height={140}>
                    <BarChart data={progress.weeklyActivity} barSize={22}>
                      <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} strokeDasharray="3 3" />
                      <XAxis dataKey="day" tick={{ fill: CHART_COLORS.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: CHART_COLORS.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={20} />
                      <Tooltip {...CustomTooltipStyle} cursor={{ fill: '#ffffff08' }} />
                      <Bar dataKey="sessions" fill={CHART_COLORS.brand} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ProgressCard>

                <ProgressCard title="Accuracy Trend" subtitle="Last 7 sessions (%)">
                  <ResponsiveContainer width="100%" height={140}>
                    <LineChart data={progress.accuracyTrend}>
                      <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" />
                      <XAxis dataKey="session" tick={{ fill: CHART_COLORS.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[50, 100]} tick={{ fill: CHART_COLORS.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                      <Tooltip {...CustomTooltipStyle} formatter={v => [`${v}%`, 'Accuracy']} />
                      <Line type="monotone" dataKey="accuracy" stroke={CHART_COLORS.green} strokeWidth={2} dot={{ r: 3, fill: CHART_COLORS.green }} activeDot={{ r: 5 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </ProgressCard>

                <ProgressCard
                  title="Reaction Time Trend"
                  subtitle="Average hit reaction time (ms) — lower is better"
                >
                  <ResponsiveContainer width="100%" height={140}>
                    <LineChart data={progress.reactionTimeTrend}>
                      <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" />
                      <XAxis dataKey="session" tick={{ fill: CHART_COLORS.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: CHART_COLORS.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={34} />
                      <Tooltip {...CustomTooltipStyle} formatter={v => [`${v} ms`, 'Avg RT']} />
                      <Line type="monotone" dataKey="rtMs" stroke={CHART_COLORS.purple} strokeWidth={2} dot={{ r: 3, fill: CHART_COLORS.purple }} activeDot={{ r: 5 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </ProgressCard>

              </div>
            </section>
          )}

          {/* ── Badges ───────────────────────────────────────────────────── */}
          {progress && (
            <BadgeDisplay badges={progress.badges} />
          )}

          {loading && (
            <div className="flex items-center justify-center py-12 text-gray-600 text-sm">
              Loading progress…
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
