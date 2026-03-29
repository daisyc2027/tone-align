/**
 * ReactionTime — "Hit the target tone, ignore distractors."
 *
 * A single tone plays each round. Press Space / the Hit button ONLY if
 * the frequency matches the displayed target. Do nothing for distractors.
 *
 * Outcomes per round:
 *   HIT              — target pressed in time → RT-weighted score
 *   MISS             — target, no press        → streak reset
 *   FALSE ALARM      — distractor pressed      → −10 pts, streak reset
 *   CORRECT REJECTION — distractor, no press  → +15 pts
 *
 * Backend integration points:
 *   - saveTrainingResult() called on summary
 *   - TODO: pass real sessionId from startSession() once session management is wired
 */

import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Header from '../../layout/Header.jsx'
import { useReactionGame } from '../../hooks/useReactionGame.js'
import { useBiometrics } from '../../hooks/useBiometrics.js'
import { TOTAL_ROUNDS } from '../../lib/reactionTimeConfig.js'
import { saveTrainingResult } from '../../services/trainingService.js'
import SummaryModal from '../../components/training/SummaryModal.jsx'
import StressIndicator from '../../components/training/StressIndicator.jsx'
import { useUserProfile } from '../../context/UserProfileContext.jsx'
import {
  Zap, Flame, Target, Clock, Star, Pause, Play, Radio, Volume2,
} from 'lucide-react'
import clsx from 'clsx'

function Kbd({ children }) {
  return (
    <kbd className="bg-surface-600 border border-surface-500 rounded px-1.5 py-0.5 font-mono text-[10px] text-gray-300">
      {children}
    </kbd>
  )
}

function StatPill({ label, value, color = 'text-white', icon }) {
  return (
    <div className="flex flex-col items-center gap-1 bg-surface-700 rounded-2xl px-4 py-3 min-w-[68px]">
      {icon && <span className={clsx('mb-0.5', color)}>{icon}</span>}
      <span className={clsx('text-lg font-bold leading-none tabular-nums', color)}>{value ?? '—'}</span>
      <span className="text-[10px] text-gray-500 leading-none">{label}</span>
    </div>
  )
}

/** Central tone display during a round */
function ToneDisplay({ phase, currentRound, targetFreq }) {
  const isPlaying   = phase === 'playing'
  const isResponding = phase === 'responding'

  const freq = currentRound?.freq ?? '—'
  const isTarget = currentRound?.isTarget

  return (
    <div className="flex flex-col items-center gap-4">
      <div className={clsx(
        'relative w-28 h-28 rounded-full flex items-center justify-center border-2 transition-all duration-300',
        isPlaying
          ? 'bg-brand-500/20 border-brand-400 shadow-xl shadow-brand-500/20'
          : isResponding
          ? 'bg-surface-700 border-gray-500'
          : 'bg-surface-700 border-surface-600',
      )}>
        {isPlaying && <div className="absolute inset-0 rounded-full border-2 border-brand-400 animate-ping opacity-25" />}
        {isPlaying ? (
          <div className="flex gap-0.5 items-end h-10">
            {[0.4, 0.7, 1.0, 0.7, 0.4].map((h, i) => (
              <div key={i} className="w-2 rounded-full bg-brand-400 animate-pulse"
                style={{ height: `${h * 100}%`, animationDelay: `${i * 90}ms` }} />
            ))}
          </div>
        ) : (
          <Radio className={clsx('w-10 h-10', isResponding ? 'text-gray-400' : 'text-gray-700')} />
        )}
      </div>

      {isResponding && (
        <p className="text-xs text-gray-500">
          Was that <span className="text-white font-semibold">{targetFreq ?? '—'} Hz</span>?
        </p>
      )}
    </div>
  )
}

/** Outcome banner shown during feedback phase */
function OutcomeBanner({ result }) {
  if (!result) return null
  const { outcome, rtMs, freq } = result

  const config = {
    hit: {
      bg: 'bg-emerald-500/15 border-emerald-500/40',
      label: '✓ Hit!',
      labelColor: 'text-emerald-300',
      detail: rtMs != null ? `${rtMs} ms reaction` : null,
    },
    miss: {
      bg: 'bg-red-500/15 border-red-500/40',
      label: '✗ Miss',
      labelColor: 'text-red-300',
      detail: 'That was the target — press faster!',
    },
    false_alarm: {
      bg: 'bg-red-500/15 border-red-500/40',
      label: '✗ False Alarm',
      labelColor: 'text-red-300',
      detail: `${freq} Hz was a distractor`,
    },
    correct_rejection: {
      bg: 'bg-surface-700 border-surface-600',
      label: '✓ Correct',
      labelColor: 'text-gray-300',
      detail: 'Good — that was a distractor',
    },
  }[outcome]

  if (!config) return null

  return (
    <div className={clsx('rounded-2xl border px-5 py-3 flex items-center justify-between gap-4', config.bg)}>
      <p className={clsx('font-bold text-sm', config.labelColor)}>{config.label}</p>
      {config.detail && <p className="text-xs text-gray-500">{config.detail}</p>}
    </div>
  )
}

function PausedOverlay({ onResume }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-surface-900/85 backdrop-blur-sm rounded-2xl z-10">
      <div className="flex flex-col items-center gap-4">
        <Pause className="w-10 h-10 text-gray-400" />
        <p className="text-white font-bold text-lg">Paused</p>
        <button className="btn-primary flex items-center gap-2" onClick={onResume}>
          <Play className="w-4 h-4" /> Resume
        </button>
      </div>
    </div>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────

export default function ReactionTime() {
  const navigate = useNavigate()
  const { profile: userProfile } = useUserProfile()
  const { tinnitusFrequencyHz } = userProfile
  const { stressLevel } = useBiometrics(userProfile)

  const {
    phase, round, currentRound, lastResult, isPaused,
    targetFreq,
    stats, difficultyLevel, totalRounds,
    respond, pause, resume, startGame,
  } = useReactionGame({
    tinnitusHz:  tinnitusFrequencyHz,
    stressLevel,
  })

  const gameRef = useRef(null)
  gameRef.current = { respond, pause, resume, isPaused }

  useEffect(() => {
    function onKeyDown(e) {
      const g = gameRef.current
      if (e.key === ' ') {
        e.preventDefault()
        if (g.isPaused) g.resume()
        else g.pause()
      }
      if (e.key === 'h' || e.key === 'H') g.respond()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase])

  // Save result on summary
  useEffect(() => {
    if (phase !== 'summary') return
    // TODO: pass real sessionId from startSession() once session management is wired
    // TODO: pass real sessionId from startSession() once session management is wired
    saveTrainingResult(
      null,
      userProfile.userId,
      'reaction_time',
      {
        score:             stats.score,
        bestStreak:        stats.bestStreak,
        accuracy:          stats.accuracy,
        avgHitRT:          stats.avgHitRT,
        difficultyReached: difficultyLevel,
        roundsCompleted:   stats.roundsCompleted,
      },
      stats.stressStateSummary,
    ).catch(err => console.error('Failed to save training result:', err))
  }, [phase])

  // ── Start screen
  if (phase === 'start') {
    return (
      <div className="flex-1 flex flex-col">
        <Header title="Target Detection" subtitle="Hit the target tone — ignore distractors" />
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="card max-w-md w-full flex flex-col gap-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 flex items-center justify-center">
                <Target className="w-8 h-8 text-indigo-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Target Detection</h2>
                {/* targetFreq is null before startGame() — show placeholder */}
              <p className="text-sm text-gray-400 mt-1">
                Personalised to your tinnitus frequency ({tinnitusFrequencyHz} Hz)
              </p>
              </div>
            </div>

            <div className="bg-surface-700 rounded-2xl p-4 flex flex-col gap-3">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">How to play</p>
              {[
                { num: '①', text: <>A tone plays each round. Your <b className="text-white">personalised target</b> is shown above the game.</> },
                { num: '②', text: <>Press <Kbd>H</Kbd> or tap the HIT button if you hear the target. Do <b className="text-white">nothing</b> for distractors.</> },
                { num: '③', text: <>Hitting the target scores points. False alarms lose points.</> },
                { num: '④', text: <>Distractors converge on your target as difficulty rises!</>, yellow: true },
              ].map(({ num, text, yellow }) => (
                <div key={num} className="flex items-start gap-3 text-sm">
                  <span className={clsx('shrink-0 mt-0.5', yellow ? 'text-yellow-400' : 'text-indigo-400')}>{num}</span>
                  <p className="text-gray-400 leading-snug">{text}</p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-gray-500 bg-surface-700 rounded-xl px-4 py-2.5">
              <span>{TOTAL_ROUNDS} rounds · 5 difficulty levels</span>
            </div>

            <div className="flex gap-3">
              <button onClick={() => navigate('/app/training')} className="btn-secondary flex-1">← Back</button>
              <button onClick={startGame} className="btn-primary flex items-center justify-center gap-2 flex-1">
                <Target className="w-4 h-4" /> Start Game
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ── Summary
  if (phase === 'summary') {
    return (
      <SummaryModal
        gameTitle="Target Detection"
        stats={{
          score:              stats.score,
          accuracy:           stats.accuracy,
          bestStreak:         stats.bestStreak,
          avgHitRT:           stats.avgHitRT,
          difficultyReached:  difficultyLevel,
          roundsCompleted:    stats.roundsCompleted,
          hits:               stats.hits,
          misses:             stats.misses,
          falseAlarms:        stats.falseAlarms,
          correctRejections:  stats.correctRejections,
        }}
        onPlayAgain={startGame}
        onDashboard={() => navigate('/app/training')}
      />
    )
  }

  // ── Game screen
  const { score, streak, accuracy, avgHitRT } = stats
  const isAudioPhase = phase === 'playing'
  const canRespond   = phase === 'responding' && !isPaused
  const canPause     = !isAudioPhase

  // Preview phase — show a dedicated screen while target tone plays
  if (phase === 'preview') {
    return (
      <div className="flex-1 flex flex-col">
        <Header title="Target Detection" subtitle="Listen to your target tone" />
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="card max-w-sm w-full flex flex-col items-center gap-6 py-10">
            <div className="w-20 h-20 rounded-full bg-indigo-500/20 flex items-center justify-center border-2 border-indigo-400 animate-pulse">
              <Volume2 className="w-10 h-10 text-indigo-300" />
            </div>
            <div className="text-center">
              <p className="text-lg font-bold text-white">Memorise this tone</p>
              <p className="text-sm text-gray-400 mt-1">This is your target — <span className="text-white font-semibold">{targetFreq} Hz</span></p>
              <p className="text-xs text-gray-500 mt-2">Press HIT only when you hear this frequency</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const phaseLabel =
    phase === 'ready'      ? 'Get Ready…'             :
    phase === 'playing'    ? '♪ Listening…'            :
    phase === 'responding' ? 'Target or distractor?'  :
    lastResult?.outcome === 'hit'               ? 'Hit! ✓'              :
    lastResult?.outcome === 'miss'              ? 'Miss ✗'              :
    lastResult?.outcome === 'false_alarm'       ? 'False Alarm ✗'       :
    lastResult?.outcome === 'correct_rejection' ? 'Correct Rejection ✓' :
    ''

  const phaseColor =
    phase === 'ready'                               ? 'text-gray-500'    :
    phase === 'playing'                             ? 'text-brand-300'   :
    phase === 'responding'                          ? 'text-white'       :
    lastResult?.outcome === 'hit'                   ? 'text-emerald-400' :
    lastResult?.outcome === 'correct_rejection'     ? 'text-gray-400'    :
                                                      'text-red-400'

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Target Detection" subtitle={`Round ${round + 1} of ${totalRounds} · Level ${difficultyLevel}`} />
      <div className="h-1 bg-surface-700 shrink-0">
        <div className="h-full bg-indigo-500 transition-all duration-500" style={{ width: `${(round / totalRounds) * 100}%` }} />
      </div>

      <div className="p-6 flex flex-col gap-5 max-w-xl mx-auto w-full">
        {/* Stats */}
        <div className="flex gap-2 justify-between flex-wrap">
          <StatPill label="Score"    value={score}  color="text-yellow-400"  icon={<Zap   className="w-3.5 h-3.5" />} />
          <StatPill label="Streak"   value={streak} color="text-orange-400"  icon={<Flame className="w-3.5 h-3.5" />} />
          <StatPill label="Accuracy" value={accuracy != null ? `${accuracy}%` : '—'} color="text-emerald-400" icon={<Target className="w-3.5 h-3.5" />} />
          <StatPill label="Avg RT"   value={avgHitRT != null ? `${avgHitRT}ms` : '—'} color="text-purple-400" icon={<Clock className="w-3.5 h-3.5" />} />
          <StatPill label="Level"    value={difficultyLevel} color="text-indigo-300" icon={<Star className="w-3.5 h-3.5" />} />
        </div>

        {/* Biometric state */}
        <div className="flex items-center justify-end gap-2 text-xs text-gray-600">
          <span>Biometric state:</span>
          <StressIndicator stressLevel={stressLevel} />
        </div>

        {/* Target reminder */}
        <div className="flex items-center justify-center gap-2 text-sm bg-surface-700/50 rounded-xl py-2.5">
          <Target className="w-3.5 h-3.5 text-indigo-400" />
          <span className="text-gray-500">Target frequency:</span>
          <span className="font-semibold text-white">{targetFreq ?? '—'} Hz</span>
        </div>

        {/* Round card */}
        <div className={clsx(
          'relative card flex flex-col items-center gap-6 py-10 transition-colors duration-300',
          isAudioPhase && 'border-brand-500/30',
          lastResult?.outcome === 'hit'               && phase === 'feedback' && 'border-emerald-500/30',
          lastResult?.outcome === 'false_alarm'        && phase === 'feedback' && 'border-red-500/20',
          lastResult?.outcome === 'miss'               && phase === 'feedback' && 'border-red-500/20',
        )}>
          {isPaused && <PausedOverlay onResume={resume} />}
          <p className={clsx('text-sm font-semibold uppercase tracking-widest', phaseColor)}>{phaseLabel}</p>
          <ToneDisplay phase={phase} currentRound={currentRound} targetFreq={targetFreq} />

          {/* Round dots */}
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            {Array.from({ length: totalRounds }).map((_, i) => (
              <div key={i} className={clsx(
                'rounded-full transition-all duration-300',
                i < round ? 'w-1.5 h-1.5 bg-indigo-500'
                  : i === round ? 'w-2 h-2 bg-indigo-300 ring-2 ring-indigo-400 ring-offset-1 ring-offset-surface-800'
                  : 'w-1.5 h-1.5 bg-surface-600',
              )} />
            ))}
          </div>
        </div>

        {phase === 'feedback' && <OutcomeBanner result={lastResult} />}

        {/* Hit button */}
        <button
          onClick={respond}
          disabled={!canRespond}
          className={clsx(
            'flex flex-col items-center justify-center gap-3 py-8 rounded-2xl border-2 font-bold text-lg transition-all duration-150 select-none',
            canRespond
              ? 'bg-indigo-500/10 border-indigo-500 text-indigo-200 hover:bg-indigo-500/20 active:scale-95 cursor-pointer shadow-lg shadow-indigo-900/20'
              : 'bg-surface-700 border-surface-600 text-gray-700 cursor-not-allowed',
          )}
        >
          <Zap className={clsx('w-7 h-7', canRespond ? 'text-indigo-300' : 'text-gray-700')} />
          <span>HIT</span>
          <Kbd>H</Kbd>
        </button>

        {/* Pause */}
        <div className="flex items-center justify-between text-xs text-gray-600">
          <span><Kbd>H</Kbd> to hit &ensp;·&ensp; <Kbd>Space</Kbd> to pause &ensp;·&ensp; do nothing for distractors</span>
          <button
            onClick={isPaused ? resume : pause}
            disabled={!canPause && !isPaused}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors',
              canPause || isPaused
                ? 'bg-surface-700 border-surface-500 text-gray-300 hover:text-white'
                : 'bg-surface-800 border-surface-700 text-gray-700 cursor-not-allowed',
            )}
          >
            {isPaused ? <><Play className="w-3.5 h-3.5" /> Resume</> : <><Pause className="w-3.5 h-3.5" /> Pause</>}
          </button>
        </div>
      </div>
    </div>
  )
}
