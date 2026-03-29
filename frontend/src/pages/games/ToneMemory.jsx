/**
 * ToneMemory — "Watch the sequence, then reproduce it."
 *
 * The computer lights up tone buttons in a sequence; the player reproduces
 * it by pressing the same buttons in order.
 * A single wrong press ends the round (no partial credit).
 *
 * Backend integration points:
 *   - saveTrainingResult() called on summary
 *   - TODO: pass real sessionId from startSession() once session management is wired
 */

import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Header from '../../layout/Header.jsx'
import { useToneMemoryGame } from '../../hooks/useToneMemoryGame.js'
import { useBiometrics } from '../../hooks/useBiometrics.js'
import { TOTAL_ROUNDS } from '../../lib/toneMemoryConfig.js'
import { saveTrainingResult } from '../../services/trainingService.js'
import SummaryModal from '../../components/training/SummaryModal.jsx'
import StressIndicator from '../../components/training/StressIndicator.jsx'
import { useUserProfile } from '../../context/UserProfileContext.jsx'
import { Layers, Pause, Play, Zap, Flame, Star } from 'lucide-react'
import clsx from 'clsx'

function StatPill({ label, value, color = 'text-white', icon }) {
  return (
    <div className="flex flex-col items-center gap-1 bg-surface-700 rounded-2xl px-4 py-3 min-w-[68px]">
      {icon && <span className={clsx('mb-0.5', color)}>{icon}</span>}
      <span className={clsx('text-lg font-bold leading-none tabular-nums', color)}>{value ?? '—'}</span>
      <span className="text-[10px] text-gray-500 leading-none">{label}</span>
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

/**
 * SequenceIndicator — shows the expected sequence as small colour chips.
 * Revealed only after the input phase so the player can't just read it.
 */
function SequenceIndicator({ seq, userInput, phase, memoryTones }) {
  if (phase !== 'feedback' && phase !== 'input') return null
  const showFull = phase === 'feedback'
  const displaySeq = showFull ? seq : seq.map((_, i) => (i < userInput.length ? seq[i] : null))

  return (
    <div className="flex items-center justify-center gap-1.5 flex-wrap">
      {displaySeq.map((toneId, i) => {
        const tone   = toneId != null ? memoryTones[toneId] : null
        const filled = toneId != null
        const wrong  = showFull && userInput[i] != null && userInput[i] !== toneId
        return (
          <div key={i} className={clsx(
            'w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold transition-all',
            filled && !wrong ? tone.bg + ' text-white'
              : wrong         ? 'bg-red-500 text-white'
              : 'bg-surface-600 text-gray-700',
          )}>
            {filled ? memoryTones[toneId]?.label : '?'}
          </div>
        )
      })}
    </div>
  )
}

/**
 * ToneButtons — the 4 playable buttons the user presses to reproduce the sequence.
 */
function ToneButtons({ activeToneId, phase, onPress, userInput, currentSeq, memoryTones }) {
  const canPress = phase === 'input'
  const nextIdx  = userInput?.length ?? 0

  return (
    <div className="grid grid-cols-2 gap-4 w-full max-w-xs mx-auto">
      {memoryTones.map(tone => {
        const isLit     = activeToneId === tone.id
        const isNext    = canPress && currentSeq?.[nextIdx] === tone.id
        const wasPressed = userInput?.includes(tone.id)

        return (
          <button
            key={tone.id}
            onClick={() => onPress(tone.id)}
            disabled={!canPress}
            className={clsx(
              'relative h-24 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5',
              'font-bold text-xl transition-all duration-100 select-none',
              isLit
                ? `${tone.bg} border-transparent text-white shadow-lg scale-105`
                : canPress
                ? `${tone.bgDim} border-surface-600 ${tone.text} hover:scale-105 active:scale-95 cursor-pointer`
                : 'bg-surface-800 border-surface-700 text-gray-700 cursor-not-allowed',
            )}
          >
            {isLit && (
              <div className={clsx('absolute inset-0 rounded-2xl border-2 animate-ping opacity-40', tone.ring.replace('ring-', 'border-'))} />
            )}
            <span>{tone.label}</span>
            <span className="text-xs font-normal opacity-60">{tone.freq} Hz</span>
          </button>
        )
      })}
    </div>
  )
}

/** Feedback banner shown after input phase */
function FeedbackBanner({ result, memoryTones }) {
  if (!result) return null
  return (
    <div className={clsx(
      'rounded-2xl border px-5 py-3 text-center',
      result.correct ? 'bg-emerald-500/15 border-emerald-500/40' : 'bg-red-500/15 border-red-500/40',
    )}>
      <p className={clsx('font-bold text-sm', result.correct ? 'text-emerald-300' : 'text-red-300')}>
        {result.correct ? '✓ Correct!' : '✗ Wrong sequence'}
      </p>
      {!result.correct && (
        <p className="text-xs mt-0.5 text-red-500/70">
          Expected: {result.expectedSeq?.map(id => memoryTones[id]?.label).join(' → ')}
        </p>
      )}
    </div>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────

export default function ToneMemory() {
  const navigate = useNavigate()
  const { profile: userProfile } = useUserProfile()
  const { tinnitusFrequencyHz } = userProfile
  const { stressLevel } = useBiometrics(userProfile)

  const {
    phase, round, currentSeq, activeToneId, userInput, lastResult, isPaused,
    memoryTones,
    stats, difficultyLevel, totalRounds,
    pressButton, pause, resume, startGame,
  } = useToneMemoryGame({ tinnitusHz: tinnitusFrequencyHz, stressLevel })

  const gameRef = useRef(null)
  gameRef.current = { pause, resume, isPaused, phase }

  useEffect(() => {
    function onKeyDown(e) {
      const g = gameRef.current
      if (e.key === ' ') {
        e.preventDefault()
        if (g.isPaused) g.resume()
        else if (['ready', 'input', 'feedback'].includes(g.phase)) g.pause()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Save result on summary
  useEffect(() => {
    if (phase !== 'summary') return
    // TODO: pass real sessionId from startSession() once session management is wired
    saveTrainingResult(null, userProfile.userId, 'tone_memory', {
      score:              stats.score,
      bestStreak:         stats.bestStreak,
      accuracy:           stats.accuracy,
      difficultyReached:  difficultyLevel,
      roundsCompleted:    stats.roundsCompleted,
    }, stats.stressStateSummary).catch(err => console.error('Failed to save training result:', err))
  }, [phase])

  // ── Start screen
  if (phase === 'start') {
    return (
      <div className="flex-1 flex flex-col">
        <Header title="Tone Memory" subtitle="Watch the sequence, then reproduce it" />
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="card max-w-md w-full flex flex-col gap-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="w-16 h-16 rounded-2xl bg-violet-500/20 flex items-center justify-center">
                <Layers className="w-8 h-8 text-violet-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Tone Memory</h2>
                <p className="text-sm text-gray-400 mt-1">Simon Says — with frequencies</p>
              </div>
            </div>

            {/* Tone key */}
            <div className="grid grid-cols-4 gap-2">
              {memoryTones.map(t => (
                <div key={t.id} className={clsx('rounded-xl py-3 flex flex-col items-center gap-1', t.bgDim, 'border border-surface-600')}>
                  <span className={clsx('text-lg font-bold', t.text)}>{t.label}</span>
                  <span className="text-[10px] text-gray-500">{t.freq} Hz</span>
                </div>
              ))}
            </div>

            <div className="bg-surface-700 rounded-2xl p-4 flex flex-col gap-3">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">How to play</p>
              {[
                { num: '①', text: <>The computer plays a sequence by <b className="text-white">lighting up buttons</b> with tones.</> },
                { num: '②', text: <>When it's your turn, <b className="text-white">press the same buttons in the same order</b>.</> },
                { num: '③', text: <>A wrong press ends the round. Longer sequences = more points.</> },
                { num: '④', text: <>Sequences get longer as you advance!</>, yellow: true },
              ].map(({ num, text, yellow }) => (
                <div key={num} className="flex items-start gap-3 text-sm">
                  <span className={clsx('shrink-0 mt-0.5', yellow ? 'text-yellow-400' : 'text-violet-400')}>{num}</span>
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
                <Layers className="w-4 h-4" /> Start Game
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
        gameTitle="Tone Memory"
        stats={{
          score:              stats.score,
          accuracy:           stats.accuracy,
          bestStreak:         stats.bestStreak,
          difficultyReached:  difficultyLevel,
          roundsCompleted:    stats.roundsCompleted,
          correctRounds:      stats.correctRounds,
        }}
        onPlayAgain={startGame}
        onDashboard={() => navigate('/app/training')}
      />
    )
  }

  // ── Game screen
  const { score, streak, accuracy } = stats
  const isPlayback = phase === 'playback'
  const isInput    = phase === 'input'
  const canPause   = !isPlayback

  const seqLen = currentSeq.length
  const inputProgress = userInput?.length ?? 0

  const phaseLabel =
    phase === 'ready'    ? 'Get Ready…'            :
    phase === 'playback' ? 'Watch the sequence…'   :
    phase === 'input'    ? `Your turn! (${inputProgress}/${seqLen})` :
    lastResult?.correct  ? 'Correct! ✓'            :
                           'Incorrect ✗'

  const phaseColor =
    phase === 'ready'    ? 'text-gray-500'    :
    phase === 'playback' ? 'text-violet-300'  :
    phase === 'input'    ? 'text-white'       :
    lastResult?.correct  ? 'text-emerald-400' :
                           'text-red-400'

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Tone Memory" subtitle={`Round ${round + 1} of ${totalRounds} · Level ${difficultyLevel} · Sequence: ${seqLen} tones`} />
      <div className="h-1 bg-surface-700 shrink-0">
        <div className="h-full bg-violet-500 transition-all duration-500" style={{ width: `${(round / totalRounds) * 100}%` }} />
      </div>

      <div className="p-6 flex flex-col gap-5 max-w-xl mx-auto w-full">
        {/* Stats */}
        <div className="flex gap-2 justify-between flex-wrap">
          <StatPill label="Score"    value={score}  color="text-yellow-400"  icon={<Zap   className="w-3.5 h-3.5" />} />
          <StatPill label="Streak"   value={streak} color="text-orange-400"  icon={<Flame className="w-3.5 h-3.5" />} />
          <StatPill label="Accuracy" value={accuracy != null ? `${accuracy}%` : '—'} color="text-emerald-400" />
          <StatPill label="Level"    value={difficultyLevel} color="text-violet-300" icon={<Star className="w-3.5 h-3.5" />} />
        </div>

        {/* Biometric state */}
        <div className="flex items-center justify-end gap-2 text-xs text-gray-600">
          <span>Biometric state:</span>
          <StressIndicator stressLevel={stressLevel} />
        </div>

        {/* Round card */}
        <div className={clsx(
          'relative card flex flex-col items-center gap-6 py-8 transition-colors duration-300',
          isPlayback && 'border-violet-500/30',
          isInput    && 'border-brand-500/20',
          phase === 'feedback' && (lastResult?.correct ? 'border-emerald-500/30' : 'border-red-500/20'),
        )}>
          {isPaused && <PausedOverlay onResume={resume} />}

          <p className={clsx('text-sm font-semibold uppercase tracking-widest', phaseColor)}>{phaseLabel}</p>

          {/* Sequence indicator */}
          <SequenceIndicator seq={currentSeq} userInput={userInput ?? []} phase={phase} memoryTones={memoryTones} />

          {/* The four tone buttons */}
          <ToneButtons
            activeToneId={activeToneId}
            phase={phase}
            onPress={pressButton}
            userInput={userInput ?? []}
            currentSeq={currentSeq}
            memoryTones={memoryTones}
          />

          {/* Round progress dots */}
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            {Array.from({ length: totalRounds }).map((_, i) => (
              <div key={i} className={clsx(
                'rounded-full transition-all duration-300',
                i < round ? 'w-1.5 h-1.5 bg-violet-500'
                  : i === round ? 'w-2 h-2 bg-violet-300 ring-2 ring-violet-400 ring-offset-1 ring-offset-surface-800'
                  : 'w-1.5 h-1.5 bg-surface-600',
              )} />
            ))}
          </div>
        </div>

        {phase === 'feedback' && <FeedbackBanner result={lastResult} memoryTones={memoryTones} />}

        {/* Pause control */}
        <div className="flex items-center justify-end text-xs text-gray-600">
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
