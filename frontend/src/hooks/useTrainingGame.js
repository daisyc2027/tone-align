/**
 * useTrainingGame — frequency discrimination game state machine.
 *
 * Phase flow per round:
 *   ready → playing_a → gap → playing_b → responding → feedback
 *   └─ loops until TOTAL_ROUNDS complete → summary
 *
 * Personalization:
 *   Tone pairs are drawn from a zone of the user's personalised tone pool
 *   (built from tinnitusHz via personalizedTonePool.js).
 *   At low difficulty the zone is far from the tinnitus band; at high
 *   difficulty it flanks the notch edge (highest therapeutic relevance).
 *
 * Stress adaptation:
 *   stressLevel is a soft modifier. High stress widens the frequency gap
 *   and slows playback; it also increases the streak needed to advance levels.
 *   See stressAdaptation.js for the modifier table.
 *
 * All timer callbacks read state via mutable refs — no stale-closure issues.
 *
 * TODO: call trainingService.saveTrainingResult() at summary phase once the
 *       game page has wired up a real sessionId from startSession().
 */

import { useState, useRef, useEffect } from 'react'
import { playTone, resumeAudio } from '../lib/audioEngine.js'
import {
  TOTAL_ROUNDS, TONE_TYPE, TONE_VOLUME, FADE_MS,
  RESPONSE_TIMEOUT_MS, FEEDBACK_DURATION_MS,
} from '../lib/toneConfig.js'
import { FREQ_DISC_LEVELS } from '../lib/difficultyConfig.js'
import { buildPersonalizedTonePool, getDiscriminationTrial } from '../lib/personalizedTonePool.js'
import { applyFreqDiscModifier } from '../lib/stressAdaptation.js'

const MAX_DIFF_IDX = FREQ_DISC_LEVELS.length - 1

function emptyStats() {
  return {
    score: 0, streak: 0, bestStreak: 0,
    totalCorrect: 0, responseTimes: [], roundsCompleted: 0,
    stressLog: [],  // array of stressLevel strings, one per round
  }
}

function scoreForRt(rtMs) {
  return Math.max(10, Math.round(100 - rtMs / 30))
}

/**
 * @param {object} opts
 * @param {number}  opts.tinnitusHz  — user's tinnitus center freq (default 8000)
 * @param {string}  opts.stressLevel — 'calm' | 'moderate' | 'high' (default 'calm')
 *
 * TODO: pass real tinnitusHz from profileService.getProfile(userId).tinnitus_frequency_hz
 * TODO: pass real stressLevel from useBiometrics() in the game page
 */
export function useTrainingGame({ tinnitusHz = 8000, stressLevel = 'calm' } = {}) {
  const [phase,          setPhase]          = useState('start')
  const [round,          setRound]          = useState(0)
  const [difficultyIndex,setDifficultyIndex]= useState(0)
  const [currentTrial,   setCurrentTrial]   = useState(null)
  const [lastResult,     setLastResult]     = useState(null)
  const [stats,          setStats]          = useState(emptyStats)
  const [isPaused,       setIsPaused]       = useState(false)

  const phaseRef         = useRef('start')
  const roundRef         = useRef(0)
  const diffIdxRef       = useRef(0)
  const streakForDiffRef = useRef(0)
  const trialRef         = useRef(null)
  const responseStartRef = useRef(null)
  const timerRef         = useRef(null)
  const isPausedRef      = useRef(false)
  const pausePhaseRef    = useRef(null)
  const stressLevelRef   = useRef(stressLevel)
  const tonePoolRef      = useRef(null)
  const activeTonesRef   = useRef([])

  // Stop all playing tones and clear timers on unmount
  useEffect(() => () => {
    clearTimeout(timerRef.current)
    isPausedRef.current = true
    activeTonesRef.current.forEach(t => t.stop())
    activeTonesRef.current = []
  }, [])

  // Keep refs in sync with reactive props
  stressLevelRef.current = stressLevel
  if (!tonePoolRef.current || tonePoolRef.current.tinnitusHz !== tinnitusHz) {
    tonePoolRef.current = buildPersonalizedTonePool(tinnitusHz)
  }

  phaseRef.current = phase

  function setPhaseSync(p) { phaseRef.current = p; setPhase(p) }
  function clearTimer()    { clearTimeout(timerRef.current) }
  function after(fn, ms)   { clearTimeout(timerRef.current); timerRef.current = setTimeout(fn, ms) }

  function openResponseWindow() {
    responseStartRef.current = performance.now()
    setPhaseSync('responding')
    after(() => {
      if (phaseRef.current === 'responding') endRound(null, true)
    }, RESPONSE_TIMEOUT_MS)
  }

  function advanceRound() {
    const next = roundRef.current + 1
    if (next >= TOTAL_ROUNDS) {
      setPhaseSync('summary')
    } else {
      roundRef.current = next
      setRound(next)
      beginRound()
    }
  }

  function beginRound() {
    const baseDiff = FREQ_DISC_LEVELS[diffIdxRef.current]
    // Apply stress modifier — widens gap and slows playback when stressed
    const diff = applyFreqDiscModifier(baseDiff, stressLevelRef.current)

    // Draw a personalized tone pair from the zone matching this difficulty level
    const trial = getDiscriminationTrial(tonePoolRef.current, baseDiff.level, diff.freqDelta)
    trialRef.current = trial
    setCurrentTrial(trial)
    setLastResult(null)
    setPhaseSync('ready')

    after(async () => {
      if (phaseRef.current !== 'ready') return
      await resumeAudio()
      const toneA = playTone(trial.freqA, diff.toneDurationMs, { fadeMs: FADE_MS, type: TONE_TYPE, volume: TONE_VOLUME })
      activeTonesRef.current.push(toneA)
      setPhaseSync('playing_a')

      after(() => {
        toneA.stop()
        setPhaseSync('gap')

        after(() => {
          const toneB = playTone(trial.freqB, diff.toneDurationMs, { fadeMs: FADE_MS, type: TONE_TYPE, volume: TONE_VOLUME })
          activeTonesRef.current.push(toneB)
          setPhaseSync('playing_b')

          after(() => {
            toneB.stop()
            openResponseWindow()
          }, diff.toneDurationMs)

        }, diff.gapMs)
      }, diff.toneDurationMs)

    }, diff.readyMs)
  }

  function endRound(answer, timedOut = false) {
    clearTimer()
    const trial  = trialRef.current
    const rtMs   = timedOut || responseStartRef.current == null
      ? null
      : Math.round(performance.now() - responseStartRef.current)

    const correct = !timedOut && trial != null && answer === trial.correctAnswer
    const xp      = correct && rtMs != null ? scoreForRt(rtMs) : 0

    setLastResult({ correct, timedOut, answer, rtMs, correctAnswer: trial?.correctAnswer ?? null })
    setPhaseSync('feedback')

    setStats(s => {
      const newStreak = correct ? s.streak + 1 : 0
      return {
        score:           s.score + xp,
        streak:          newStreak,
        bestStreak:      Math.max(s.bestStreak, newStreak),
        totalCorrect:    s.totalCorrect + (correct ? 1 : 0),
        responseTimes:   correct && rtMs != null ? [...s.responseTimes, rtMs] : s.responseTimes,
        roundsCompleted: s.roundsCompleted + 1,
        stressLog:       [...s.stressLog, stressLevelRef.current],
      }
    })

    // Difficulty advancement — uses stress-adjusted streakNeeded
    if (correct) {
      streakForDiffRef.current++
      const diff = applyFreqDiscModifier(FREQ_DISC_LEVELS[diffIdxRef.current], stressLevelRef.current)
      if (streakForDiffRef.current >= diff._streakNeeded && diffIdxRef.current < MAX_DIFF_IDX) {
        const next = diffIdxRef.current + 1
        diffIdxRef.current = next
        setDifficultyIndex(next)
        streakForDiffRef.current = 0
      }
    } else {
      streakForDiffRef.current = 0
    }

    after(advanceRound, FEEDBACK_DURATION_MS)
  }

  function respond(answer) {
    if (phaseRef.current !== 'responding') return
    endRound(answer)
  }

  function pause() {
    const p = phaseRef.current
    if (!['ready', 'responding', 'feedback'].includes(p)) return
    clearTimer()
    pausePhaseRef.current = p
    isPausedRef.current   = true
    setIsPaused(true)
  }

  function resume() {
    isPausedRef.current = false
    setIsPaused(false)
    if (pausePhaseRef.current === 'feedback') advanceRound()
    else beginRound()
  }

  async function startGame() {
    clearTimer()
    await resumeAudio()
    roundRef.current         = 0
    diffIdxRef.current       = 0
    streakForDiffRef.current = 0
    isPausedRef.current      = false
    responseStartRef.current = null
    pausePhaseRef.current    = null
    setRound(0)
    setDifficultyIndex(0)
    setStats(emptyStats())
    setIsPaused(false)
    beginRound()
  }

  // ── Derived values ─────────────────────────────────────────────────────────
  const avgResponseTime =
    stats.responseTimes.length > 0
      ? Math.round(stats.responseTimes.reduce((a, b) => a + b, 0) / stats.responseTimes.length)
      : null

  const accuracy =
    stats.roundsCompleted > 0
      ? Math.round((stats.totalCorrect / stats.roundsCompleted) * 100)
      : null

  // Summarise stress distribution for saving with training result
  const stressStateSummary = computeStressSummary(stats.stressLog)

  return {
    phase, round, currentTrial, lastResult, isPaused,
    stats:          { ...stats, avgResponseTime, accuracy, stressStateSummary },
    difficultyLevel: FREQ_DISC_LEVELS[difficultyIndex].level,
    totalRounds:    TOTAL_ROUNDS,
    respond, pause, resume, startGame,
  }
}

function computeStressSummary(log) {
  if (!log || log.length === 0) return null
  const counts = { calm: 0, moderate: 0, high: 0 }
  for (const s of log) counts[s] = (counts[s] ?? 0) + 1
  const predominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
  return { predominant, rounds: counts }
}
