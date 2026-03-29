/**
 * FrequencyDiscrimination — "Which tone was higher in pitch?"
 *
 * Two tones play in sequence (A then B); the player picks which was higher.
 * Keyboard shortcuts: 1 = first higher, 2 = second higher, Space = pause.
 *
 * Backend integration points:
 *   - saveTrainingResult() is called when phase transitions to 'summary'
 *   - TODO: pass a real sessionId from startSession() if a session was started
 *           before launching the game
 */

import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Header from '../../layout/Header.jsx'
import { useTrainingGame } from '../../hooks/useTrainingGame.js'
import { useBiometrics } from '../../hooks/useBiometrics.js'
import { TOTAL_ROUNDS } from '../../lib/toneConfig.js'
import { saveTrainingResult } from '../../services/trainingService.js'
import SummaryModal from '../../components/training/SummaryModal.jsx'
import StressIndicator from '../../components/training/StressIndicator.jsx'
import { useUserProfile } from '../../context/UserProfileContext.jsx'
import {
  Brain, Pause, Play, Music,
  Flame, Target, Clock, Zap, Star,
} from 'lucide-react'
import clsx from 'clsx'

// ── Sub-components ─────────────────────────────────────────────────────────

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

function ToneSequenceDisplay({ phase }) {
  const isPlayingA = phase === 'playing_a'
  const isGap      = phase === 'gap'
  const isPlayingB = phase === 'playing_b'
  const isDone     = phase === 'responding' || phase === 'feedback'

  return (
    <div className="flex items-center justify-center gap-5">
      <ToneCircle label="Tone A" isPlaying={isPlayingA} isDone={isDone} />

      <div className="flex flex-col items-center gap-1.5 w-12">
        <div className="flex gap-1 items-center justify-center">
          {[0, 1, 2].map(i => (
            <div
              key={i}
              className={clsx(
                'w-1.5 h-1.5 rounded-full transition-colors',
                isGap ? 'bg-gray-400 animate-pulse' : 'bg-surface-600',
              )}
              style={isGap ? { animationDelay: `${i * 150}ms` } : undefined}
            />
          ))}
        </div>
        <span className="text-[9px] text-gray-700 leading-none">pause</span>
      </div>

      <ToneCircle label="Tone B" isPlaying={isPlayingB} isDone={isDone} dimmed={!isDone && !isPlayingB} />
    </div>
  )
}

function ToneCircle({ label, isPlaying, isDone, dimmed }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={clsx(
        'relative w-20 h-20 rounded-full flex items-center justify-center border-2 transition-all duration-200',
        isPlaying ? 'bg-brand-500/20 border-brand-400 shadow-lg shadow-brand-500/30'
          : isDone ? 'bg-surface-700 border-surface-500'
          : dimmed  ? 'bg-surface-700 border-surface-600 opacity-25'
          : 'bg-surface-700 border-surface-600 opacity-50',
      )}>
        {isPlaying && <div className="absolute inset-0 rounded-full border-2 border-brand-400 animate-ping opacity-30" />}
        {isPlaying ? (
          <div className="flex gap-0.5 items-end h-8">
            {[0.5, 0.8, 1.0, 0.8, 0.5].map((h, i) => (
              <div key={i} className="w-1.5 rounded-full bg-brand-400 animate-pulse"
                style={{ height: `${h * 100}%`, animationDelay: `${i * 80}ms` }} />
            ))}
          </div>
        ) : (
          <Music className={clsx('w-7 h-7', isDone ? 'text-gray-500' : 'text-gray-700')} />
        )}
      </div>
      <span className={clsx(
        'text-xs font-semibold transition-colors',
        isPlaying ? 'text-brand-300' : isDone ? 'text-gray-500' : 'text-gray-700',
      )}>{label}</span>
    </div>
  )
}

function FeedbackBanner({ result }) {
  if (!result) return null
  const { correct, timedOut, rtMs, correctAnswer } = result
  const correctLabel = correctAnswer === 'first' ? 'First' : 'Second'
  if (timedOut) {
    return (
      <div className="rounded-2xl bg-yellow-500/15 border border-yellow-500/40 px-5 py-3 text-center">
        <p className="font-bold text-sm text-yellow-300">Time's up!</p>
        <p className="text-xs mt-0.5 text-yellow-500/70">The {correctLabel.toLowerCase()} tone was higher</p>
      </div>
    )
  }
  return (
    <div className={clsx(
      'rounded-2xl border px-5 py-3 flex items-center justify-between gap-4',
      correct ? 'bg-emerald-500/15 border-emerald-500/40' : 'bg-red-500/15 border-red-500/40',
    )}>
      <p className={clsx('font-bold text-sm', correct ? 'text-emerald-300' : 'text-red-300')}>
        {correct ? '✓ Correct!' : '✗ Incorrect'}
      </p>
      <div className={clsx('text-xs text-right', correct ? 'text-emerald-500/80' : 'text-red-400/70')}>
        {!correct && <p>The {correctLabel.toLowerCase()} tone was higher</p>}
        {rtMs != null && <p>{rtMs} ms</p>}
      </div>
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

export default function FrequencyDiscrimination() {
  const navigate = useNavigate()
  const { profile: userProfile } = useUserProfile()
  const { tinnitusFrequencyHz } = userProfile
  const { stressLevel, gsr, heartRate } = useBiometrics(userProfile)

  const {
    phase, round, currentTrial, lastResult,
    stats, difficultyLevel, totalRounds, isPaused,
    respond, pause, resume, startGame,
  } = useTrainingGame({
    tinnitusHz:  tinnitusFrequencyHz,
    stressLevel,
  })

  // Stable ref for keyboard handler
  const gameRef = useRef(null)
  gameRef.current = { respond, pause, resume, isPaused }

  useEffect(() => {
    function onKeyDown(e) {
      const g = gameRef.current
      if (e.key === '1') g.respond('first')
      if (e.key === '2') g.respond('second')
      if (e.key === ' ') { e.preventDefault(); g.isPaused ? g.resume() : g.pause() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Save result when game ends
  useEffect(() => {
    if (phase !== 'summary') return
    // TODO: pass real sessionId from startSession() once session management is wired
    // TODO: pass real sessionId from startSession() once session management is wired
    saveTrainingResult(
      null,
      userProfile.userId,
      'frequency_discrimination',
      {
        score:             stats.score,
        bestStreak:        stats.bestStreak,
        accuracy:          stats.accuracy,
        avgResponseTime:   stats.avgResponseTime,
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
        <Header title="Frequency Discrimination" subtitle="Which tone was higher in pitch?" />
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="card max-w-md w-full flex flex-col gap-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="w-16 h-16 rounded-2xl bg-brand-500/20 flex items-center justify-center">
                <Brain className="w-8 h-8 text-brand-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Frequency Discrimination</h2>
                <p className="text-sm text-gray-400 mt-1">Two tones play in sequence — which was higher?</p>
              </div>
            </div>
            <div className="bg-surface-700 rounded-2xl p-4 flex flex-col gap-3">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">How to play</p>
              {[
                { num: '①', text: <>Two tones play — <b className="text-white">Tone A</b>, then <b className="text-white">Tone B</b>. Listen carefully.</> },
                { num: '②', text: <>Decide which tone was <b className="text-white">higher in pitch</b>.</> },
                { num: '③', text: <>Press <b className="text-white">"First higher"</b> or <b className="text-white">"Second higher"</b>, or use keys <Kbd>1</Kbd> / <Kbd>2</Kbd>.</> },
                { num: '④', text: <>Faster correct answers earn more points!</>, yellow: true },
              ].map(({ num, text, yellow }) => (
                <div key={num} className="flex items-start gap-3 text-sm">
                  <span className={clsx('shrink-0 mt-0.5', yellow ? 'text-yellow-400' : 'text-brand-400')}>{num}</span>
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
                <Brain className="w-4 h-4" /> Start Game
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
        gameTitle="Frequency Discrimination"
        stats={{
          score:             stats.score,
          accuracy:          stats.accuracy,
          bestStreak:        stats.bestStreak,
          avgResponseTime:   stats.avgResponseTime,
          difficultyReached: difficultyLevel,
          roundsCompleted:   stats.roundsCompleted,
        }}
        onPlayAgain={startGame}
        onDashboard={() => navigate('/app/training')}
      />
    )
  }

  // ── Game screen
  const { score, streak, accuracy, avgResponseTime } = stats
  const isAudioPhase = phase === 'playing_a' || phase === 'gap' || phase === 'playing_b'
  const canRespond   = phase === 'responding' && !isPaused
  const canPause     = !isAudioPhase

  const phaseLabel =
    phase === 'ready'      ? 'Get Ready…'       :
    phase === 'playing_a'  ? '♪  Tone A'         :
    phase === 'gap'        ? '— pause —'         :
    phase === 'playing_b'  ? '♪  Tone B'         :
    phase === 'responding' ? 'Which was higher?' :
    lastResult?.timedOut   ? "Time's up!"        :
    lastResult?.correct    ? 'Correct ✓'         :
                             'Incorrect ✗'

  const phaseColor =
    phase === 'ready'             ? 'text-gray-500'    :
    isAudioPhase                  ? 'text-brand-300'   :
    phase === 'responding'        ? 'text-white'       :
    lastResult?.timedOut          ? 'text-yellow-400'  :
    lastResult?.correct           ? 'text-emerald-400' :
                                    'text-red-400'

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Frequency Discrimination" subtitle={`Round ${round + 1} of ${totalRounds} · Level ${difficultyLevel}`} />
      <div className="h-1 bg-surface-700 shrink-0">
        <div className="h-full bg-brand-500 transition-all duration-500" style={{ width: `${(round / totalRounds) * 100}%` }} />
      </div>
      <div className="p-6 flex flex-col gap-5 max-w-xl mx-auto w-full">
        <div className="flex gap-2 justify-between flex-wrap">
          <StatPill label="Score"    value={score}  color="text-yellow-400"  icon={<Zap   className="w-3.5 h-3.5" />} />
          <StatPill label="Streak"   value={streak} color="text-orange-400"  icon={<Flame className="w-3.5 h-3.5" />} />
          <StatPill label="Accuracy" value={accuracy != null ? `${accuracy}%` : '—'} color="text-emerald-400" icon={<Target className="w-3.5 h-3.5" />} />
          <StatPill label="Avg RT"   value={avgResponseTime != null ? `${avgResponseTime}ms` : '—'} color="text-purple-400" icon={<Clock className="w-3.5 h-3.5" />} />
          <StatPill label="Level"    value={difficultyLevel} color="text-brand-300" icon={<Star className="w-3.5 h-3.5" />} />
        </div>
        {/* Stress indicator — difficulty modifiers are applied automatically */}
        <div className="flex items-center justify-end gap-2 text-xs text-gray-600">
          <span>Biometric state:</span>
          <StressIndicator stressLevel={stressLevel} />
        </div>

        <div className={clsx(
          'relative card flex flex-col items-center gap-6 py-8 transition-colors duration-300',
          isAudioPhase && 'border-brand-500/30',
          phase === 'feedback' && lastResult?.correct && 'border-emerald-500/30',
          phase === 'feedback' && !lastResult?.correct && !lastResult?.timedOut && 'border-red-500/20',
        )}>
          {isPaused && <PausedOverlay onResume={resume} />}
          <p className={clsx('text-sm font-semibold uppercase tracking-widest transition-colors', phaseColor)}>{phaseLabel}</p>
          <ToneSequenceDisplay phase={phase} />
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            {Array.from({ length: totalRounds }).map((_, i) => (
              <div key={i} className={clsx(
                'rounded-full transition-all duration-300',
                i < round ? 'w-1.5 h-1.5 bg-brand-500'
                  : i === round ? 'w-2 h-2 bg-brand-300 ring-2 ring-brand-400 ring-offset-1 ring-offset-surface-800'
                  : 'w-1.5 h-1.5 bg-surface-600',
              )} />
            ))}
          </div>
        </div>

        {phase === 'feedback' && <FeedbackBanner result={lastResult} />}

        <div className="grid grid-cols-2 gap-4">
          {[
            { answer: 'first',  label: 'First tone',  key: '1', primary: true },
            { answer: 'second', label: 'Second tone', key: '2', primary: false },
          ].map(({ answer, label, key, primary }) => (
            <button
              key={answer}
              onClick={() => respond(answer)}
              disabled={!canRespond}
              className={clsx(
                'flex flex-col items-center gap-3 py-7 rounded-2xl border-2 font-semibold transition-all duration-150 select-none',
                canRespond && primary  ? 'bg-brand-500/10 border-brand-500 text-brand-200 hover:bg-brand-500/20 active:scale-95 cursor-pointer'
                  : canRespond         ? 'bg-surface-600/60 border-surface-400 text-gray-200 hover:bg-surface-600 active:scale-95 cursor-pointer'
                  : 'bg-surface-700 border-surface-600 text-gray-700 cursor-not-allowed',
              )}
            >
              <span className="text-3xl leading-none">↑</span>
              <span className="text-sm leading-tight text-center">{label}<br/>was higher</span>
              <Kbd>{key}</Kbd>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs text-gray-600">
          <span><Kbd>1</Kbd> <Kbd>2</Kbd> to answer &ensp;·&ensp; <Kbd>Space</Kbd> pause</span>
          <button
            onClick={isPaused ? resume : pause}
            disabled={!canPause && !isPaused}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors',
              canPause || isPaused
                ? 'bg-surface-700 border-surface-500 text-gray-300 hover:text-white hover:border-gray-400'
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
