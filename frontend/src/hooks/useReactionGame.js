/**
 * useReactionGame — Target Detection game state machine.
 *
 * Each round plays a single tone. The player presses Hit ONLY if the tone
 * matches the target frequency; they do nothing for distractors.
 *
 * Outcomes per round:
 *   HIT              — target + pressed in time   → RT-weighted score
 *   MISS             — target + no press (timeout) → streak reset
 *   FALSE_ALARM      — distractor + pressed        → −10 pts, streak reset
 *   CORRECT_REJECTION — distractor + no press      → +15 pts
 *
 * Personalization:
 *   The target frequency is drawn from the pool zone matching the starting
 *   difficulty. Distractors converge toward the target at higher levels.
 *   See personalizedTonePool.js.
 *
 * Stress adaptation:
 *   High stress widens the response window and slows the tone, making correct
 *   decisions easier. Advancement requires extra streak when stressed.
 *   See stressAdaptation.js.
 *
 * TODO: pass real tinnitusHz from profileService.getProfile().tinnitus_frequency_hz
 * TODO: pass real stressLevel from useBiometrics() in the game page
 */

import { useState, useRef, useCallback, useEffect } from 'react'
import {
  TOTAL_ROUNDS, TARGET_RATIO, FEEDBACK_DURATION_MS, TONE_TYPE, TONE_VOLUME,
} from '../lib/reactionTimeConfig.js'
import { REACTION_LEVELS } from '../lib/difficultyConfig.js'
import { buildPersonalizedTonePool, getReactionTarget, getReactionDistractor } from '../lib/personalizedTonePool.js'
import { applyReactionModifier } from '../lib/stressAdaptation.js'
import { playTone, resumeAudio } from '../lib/audioEngine.js'

const MAX_DIFF_IDX = REACTION_LEVELS.length - 1

function hitScore(rtMs) {
  return Math.max(10, 100 - Math.floor(rtMs / 18))
}

const BLANK_STATS = {
  score: 0, streak: 0, bestStreak: 0,
  hits: 0, misses: 0, falseAlarms: 0, correctRejections: 0,
  hitRTs: [], roundsCompleted: 0, stressLog: [],
}

/**
 * @param {object} opts
 * @param {number}  opts.tinnitusHz  — user's tinnitus center freq (default 8000)
 * @param {string}  opts.stressLevel — 'calm' | 'moderate' | 'high' (default 'calm')
 */
export function useReactionGame({ tinnitusHz = 8000, stressLevel = 'calm' } = {}) {
  const [phase,        setPhase]        = useState('start')
  const [round,        setRound]        = useState(0)
  const [diffIdx,      setDiffIdx]      = useState(0)
  const [stats,        setStats]        = useState(BLANK_STATS)
  const [currentRound, setCurrentRound] = useState(null)
  const [lastResult,   setLastResult]   = useState(null)
  const [isPaused,     setIsPaused]     = useState(false)
  // Exposed so the UI can show "Your target: X Hz"
  const [targetFreq,   setTargetFreq]   = useState(null)

  const timerRef        = useRef(null)
  const phaseRef        = useRef('start')
  const roundRef        = useRef(0)
  const diffIdxRef      = useRef(0)
  const statsRef        = useRef(BLANK_STATS)
  const isPausedRef     = useRef(false)
  const respondedAtRef  = useRef(null)
  const currentRoundRef = useRef(null)
  const stressLevelRef  = useRef(stressLevel)
  const tonePoolRef     = useRef(null)
  const targetFreqRef   = useRef(null)  // fixed for the session, set in startGame()
  const activeTonesRef  = useRef([])

  // Stop all playing tones and clear timers on unmount
  useEffect(() => () => {
    clearTimeout(timerRef.current)
    isPausedRef.current = true
    activeTonesRef.current.forEach(t => t.stop())
    activeTonesRef.current = []
  }, [])

  // Sync reactive props to refs
  stressLevelRef.current = stressLevel
  if (!tonePoolRef.current || tonePoolRef.current.tinnitusHz !== tinnitusHz) {
    tonePoolRef.current = buildPersonalizedTonePool(tinnitusHz)
  }

  function syncPhase(p)  { phaseRef.current = p;   setPhase(p)   }
  function syncRound(r)  { roundRef.current = r;   setRound(r)   }
  function syncDiff(d)   { diffIdxRef.current = d; setDiffIdx(d) }
  function syncStats(s)  { statsRef.current = s;   setStats(s)   }
  function syncPaused(v) { isPausedRef.current = v; setIsPaused(v) }

  function after(ms, fn) {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(fn, ms)
  }

  function buildRound() {
    const isTarget = Math.random() < TARGET_RATIO
    const freq = isTarget
      ? targetFreqRef.current
      : getReactionDistractor(targetFreqRef.current, REACTION_LEVELS[diffIdxRef.current].level)
    return { isTarget, freq }
  }

  function beginRound() {
    const rd  = buildRound()
    currentRoundRef.current = rd
    setCurrentRound(rd)
    setLastResult(null)
    syncPhase('ready')

    const baseCfg = REACTION_LEVELS[diffIdxRef.current]
    const cfg     = applyReactionModifier(baseCfg, stressLevelRef.current)

    after(cfg.readyMs, async () => {
      if (isPausedRef.current) return
      await resumeAudio()
      const tone = playTone(rd.freq, cfg.toneDurationMs, { type: TONE_TYPE, volume: TONE_VOLUME, fadeMs: 25 })
      activeTonesRef.current.push(tone)
      syncPhase('playing')

      after(cfg.toneDurationMs + 50, () => {
        if (isPausedRef.current) return
        respondedAtRef.current = performance.now()
        syncPhase('responding')

        after(cfg.responseWindowMs, () => {
          if (phaseRef.current === 'responding') endRound(false)
        })
      })
    })
  }

  function endRound(pressed) {
    const rd   = currentRoundRef.current
    const rtMs = respondedAtRef.current != null
      ? Math.round(performance.now() - respondedAtRef.current)
      : null
    const prev = statsRef.current

    let outcome, scoreDelta = 0
    if (rd.isTarget && pressed) {
      outcome    = 'hit'
      scoreDelta = hitScore(rtMs ?? 2000)
    } else if (rd.isTarget && !pressed) {
      outcome    = 'miss'
    } else if (!rd.isTarget && pressed) {
      outcome    = 'false_alarm'
      scoreDelta = -10
    } else {
      outcome    = 'correct_rejection'
      scoreDelta = 15
    }

    const isGood    = outcome === 'hit' || outcome === 'correct_rejection'
    const newStreak = isGood ? prev.streak + 1 : 0
    const newBest   = Math.max(prev.bestStreak, newStreak)
    const newScore  = Math.max(0, prev.score + scoreDelta)
    const newHitRTs = outcome === 'hit' && rtMs != null ? [...prev.hitRTs, rtMs] : prev.hitRTs

    const next = {
      ...prev,
      score:             newScore,
      streak:            newStreak,
      bestStreak:        newBest,
      hits:              prev.hits              + (outcome === 'hit'               ? 1 : 0),
      misses:            prev.misses            + (outcome === 'miss'              ? 1 : 0),
      falseAlarms:       prev.falseAlarms       + (outcome === 'false_alarm'       ? 1 : 0),
      correctRejections: prev.correctRejections + (outcome === 'correct_rejection' ? 1 : 0),
      hitRTs:            newHitRTs,
      roundsCompleted:   prev.roundsCompleted   + 1,
      stressLog:         [...prev.stressLog, stressLevelRef.current],
    }
    syncStats(next)

    // Difficulty advancement with stress-adjusted streak threshold
    const adjCfg = applyReactionModifier(REACTION_LEVELS[diffIdxRef.current], stressLevelRef.current)
    if (isGood && newStreak >= adjCfg._streakNeeded && diffIdxRef.current < MAX_DIFF_IDX) {
      syncDiff(diffIdxRef.current + 1)
    }

    setLastResult({ outcome, rtMs: outcome === 'hit' ? rtMs : null, isTarget: rd.isTarget, freq: rd.freq })
    syncPhase('feedback')

    const nextRound = roundRef.current + 1
    after(FEEDBACK_DURATION_MS, () => {
      syncRound(nextRound)
      if (nextRound >= TOTAL_ROUNDS) syncPhase('summary')
      else beginRound()
    })
  }

  const respond = useCallback(() => {
    if (phaseRef.current !== 'responding' || isPausedRef.current) return
    clearTimeout(timerRef.current)
    endRound(true)
  }, [])

  const startGame = useCallback(async () => {
    clearTimeout(timerRef.current)
    // Fix the target frequency for this session — draw from pool at starting level
    const target = getReactionTarget(tonePoolRef.current, 1)
    targetFreqRef.current = target
    setTargetFreq(target)

    syncRound(0)
    syncDiff(0)
    syncStats({ ...BLANK_STATS })
    syncPaused(false)
    setLastResult(null)
    setCurrentRound(null)

    // Preview phase: play the target tone twice so the user knows what to listen for
    syncPhase('preview')
    await resumeAudio()
    const t1 = playTone(target, 800, { type: TONE_TYPE, volume: TONE_VOLUME, fadeMs: 25 })
    activeTonesRef.current.push(t1)
    after(1200, () => {
      if (isPausedRef.current) return
      const t2 = playTone(target, 800, { type: TONE_TYPE, volume: TONE_VOLUME, fadeMs: 25 })
      activeTonesRef.current.push(t2)
      after(1400, () => {
        if (isPausedRef.current) return
        beginRound()
      })
    })
  }, [])

  const pause = useCallback(() => {
    const p = phaseRef.current
    if (p === 'playing' || p === 'start' || p === 'summary') return
    clearTimeout(timerRef.current)
    syncPaused(true)
  }, [])

  const resume = useCallback(() => {
    if (!isPausedRef.current) return
    syncPaused(false)
    const p = phaseRef.current
    if (p === 'ready' || p === 'responding') beginRound()
    else if (p === 'feedback') {
      const nextRound = roundRef.current + 1
      if (nextRound >= TOTAL_ROUNDS) syncPhase('summary')
      else { syncRound(nextRound); beginRound() }
    }
  }, [])

  // ── Derived values ─────────────────────────────────────────────────────────
  const {
    score, streak, bestStreak, hits, misses, falseAlarms,
    correctRejections, hitRTs, roundsCompleted, stressLog,
  } = stats

  const accuracy = roundsCompleted > 0
    ? Math.round(((hits + correctRejections) / roundsCompleted) * 100)
    : null

  const avgHitRT = hitRTs.length > 0
    ? Math.round(hitRTs.reduce((a, b) => a + b, 0) / hitRTs.length)
    : null

  const stressStateSummary = computeStressSummary(stressLog)

  return {
    phase, round, currentRound, lastResult, isPaused,
    targetFreq,
    difficultyLevel: REACTION_LEVELS[diffIdx].level,
    totalRounds: TOTAL_ROUNDS,
    stats: {
      score, streak, bestStreak,
      hits, misses, falseAlarms, correctRejections,
      accuracy, avgHitRT, roundsCompleted, stressStateSummary,
    },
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
