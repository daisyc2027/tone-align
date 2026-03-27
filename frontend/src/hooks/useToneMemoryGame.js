/**
 * useToneMemoryGame — Tone Sequence Memory game state machine.
 *
 * Computer lights up tone buttons in a sequence; player reproduces it.
 * A single wrong press ends the round immediately.
 *
 * Personalization:
 *   The 4 tone buttons use frequencies drawn from the safeFar zone of the
 *   user's personalised tone pool (memory challenge is recall, not proximity
 *   to tinnitus). Exposed as `memoryTones` in the return value so the page
 *   renders the correct frequencies and labels.
 *
 * Stress adaptation:
 *   High stress shortens sequences and slows playback.
 *   Advancement requires extra streak when stressed.
 *   See stressAdaptation.js.
 *
 * TODO: pass real tinnitusHz from profileService.getProfile().tinnitus_frequency_hz
 * TODO: pass real stressLevel from useBiometrics() in the game page
 */

import { useState, useRef, useCallback, useEffect } from 'react'
import {
  TOTAL_ROUNDS, FEEDBACK_DURATION_MS, TONE_TYPE, TONE_VOLUME,
} from '../lib/toneMemoryConfig.js'
import { MEMORY_LEVELS } from '../lib/difficultyConfig.js'
import { buildPersonalizedTonePool, getPersonalizedMemoryTones } from '../lib/personalizedTonePool.js'
import { applyMemoryModifier } from '../lib/stressAdaptation.js'
import { playTone, resumeAudio } from '../lib/audioEngine.js'

const MAX_DIFF_IDX = MEMORY_LEVELS.length - 1

function buildSequence(seqLen, numTones) {
  return Array.from({ length: seqLen }, () => Math.floor(Math.random() * numTones))
}

function roundScore(seqLen) {
  return 50 + seqLen * 10
}

const BLANK_STATS = {
  score: 0, streak: 0, bestStreak: 0,
  correctRounds: 0, roundsCompleted: 0, stressLog: [],
}

/**
 * @param {object} opts
 * @param {number}  opts.tinnitusHz  — user's tinnitus center freq (default 8000)
 * @param {string}  opts.stressLevel — 'calm' | 'moderate' | 'high' (default 'calm')
 */
export function useToneMemoryGame({ tinnitusHz = 8000, stressLevel = 'calm' } = {}) {
  const [phase,        setPhase]        = useState('start')
  const [round,        setRound]        = useState(0)
  const [diffIdx,      setDiffIdx]      = useState(0)
  const [stats,        setStats]        = useState(BLANK_STATS)
  const [currentSeq,   setCurrentSeq]   = useState([])
  const [activeToneId, setActiveToneId] = useState(-1)
  const [userInput,    setUserInput]    = useState([])
  const [lastResult,   setLastResult]   = useState(null)
  const [isPaused,     setIsPaused]     = useState(false)
  const [memoryTones,  setMemoryTones]  = useState([])

  const timerRef       = useRef(null)
  const phaseRef       = useRef('start')
  const roundRef       = useRef(0)
  const diffIdxRef     = useRef(0)
  const statsRef       = useRef(BLANK_STATS)
  const isPausedRef    = useRef(false)
  const seqRef         = useRef([])
  const inputRef       = useRef([])
  const stressLevelRef = useRef(stressLevel)
  const tonePoolRef    = useRef(null)
  const memoryTonesRef = useRef([])
  const activeTonesRef = useRef([])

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
    tonePoolRef.current   = buildPersonalizedTonePool(tinnitusHz)
    memoryTonesRef.current = getPersonalizedMemoryTones(tonePoolRef.current)
    setMemoryTones(memoryTonesRef.current)
  }

  function syncPhase(p)  { phaseRef.current = p;    setPhase(p)   }
  function syncRound(r)  { roundRef.current = r;    setRound(r)   }
  function syncDiff(d)   { diffIdxRef.current = d;  setDiffIdx(d) }
  function syncStats(s)  { statsRef.current = s;    setStats(s)   }
  function syncPaused(v) { isPausedRef.current = v; setIsPaused(v) }

  function after(ms, fn) {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(fn, ms)
  }

  function beginRound() {
    const baseCfg = MEMORY_LEVELS[diffIdxRef.current]
    const cfg     = applyMemoryModifier(baseCfg, stressLevelRef.current)

    const seq = buildSequence(cfg.sequenceLength, memoryTonesRef.current.length)
    seqRef.current   = seq
    inputRef.current = []
    setCurrentSeq(seq)
    setUserInput([])
    setLastResult(null)
    setActiveToneId(-1)
    syncPhase('ready')

    after(cfg.readyMs, () => {
      if (isPausedRef.current) return
      playbackStep(seq, 0, cfg)
    })
  }

  function playbackStep(seq, idx, cfg) {
    if (isPausedRef.current) return
    if (idx >= seq.length) {
      setActiveToneId(-1)
      syncPhase('input')
      return
    }

    const toneId = seq[idx]
    const freq   = memoryTonesRef.current[toneId]?.freq
    if (!freq) { setActiveToneId(-1); syncPhase('input'); return }

    resumeAudio().then(() => {
      const tone = playTone(freq, cfg.playbackMs, { type: TONE_TYPE, volume: TONE_VOLUME, fadeMs: 25 })
      activeTonesRef.current.push(tone)
      setActiveToneId(toneId)
      syncPhase('playback')

      after(cfg.playbackMs, () => {
        setActiveToneId(-1)
        after(cfg.playbackGapMs, () => playbackStep(seq, idx + 1, cfg))
      })
    })
  }

  function handleInput(toneId) {
    if (phaseRef.current !== 'input' || isPausedRef.current) return

    const newInput   = [...inputRef.current, toneId]
    inputRef.current = newInput
    setUserInput([...newInput])

    const freq = memoryTonesRef.current[toneId]?.freq
    if (freq) {
      resumeAudio().then(() => {
        const t = playTone(freq, 300, { type: TONE_TYPE, volume: TONE_VOLUME * 0.8, fadeMs: 20 })
        activeTonesRef.current.push(t)
      })
    }

    const seq     = seqRef.current
    const correct = toneId === seq[newInput.length - 1]

    if (!correct) { endRound(false, newInput); return }
    if (newInput.length === seq.length) { endRound(true, newInput) }
  }

  function endRound(success, finalInput) {
    clearTimeout(timerRef.current)
    const prev   = statsRef.current
    const seqLen = seqRef.current.length

    const newStreak = success ? prev.streak + 1 : 0
    const newBest   = Math.max(prev.bestStreak, newStreak)
    const newScore  = prev.score + (success ? roundScore(seqLen) : 0)

    const next = {
      score:           newScore,
      streak:          newStreak,
      bestStreak:      newBest,
      correctRounds:   prev.correctRounds  + (success ? 1 : 0),
      roundsCompleted: prev.roundsCompleted + 1,
      stressLog:       [...prev.stressLog, stressLevelRef.current],
    }
    syncStats(next)

    // Difficulty advancement with stress-adjusted threshold
    const adjCfg = applyMemoryModifier(MEMORY_LEVELS[diffIdxRef.current], stressLevelRef.current)
    if (success && newStreak >= adjCfg._streakNeeded && diffIdxRef.current < MAX_DIFF_IDX) {
      syncDiff(diffIdxRef.current + 1)
    }

    setActiveToneId(-1)
    setLastResult({ correct: success, expectedSeq: [...seqRef.current], userSeq: finalInput })
    syncPhase('feedback')

    const nextRound = roundRef.current + 1
    after(FEEDBACK_DURATION_MS, () => {
      syncRound(nextRound)
      if (nextRound >= TOTAL_ROUNDS) syncPhase('summary')
      else beginRound()
    })
  }

  const pressButton = useCallback((toneId) => { handleInput(toneId) }, [])

  const startGame = useCallback(() => {
    clearTimeout(timerRef.current)
    syncRound(0)
    syncDiff(0)
    syncStats({ ...BLANK_STATS })
    syncPaused(false)
    seqRef.current   = []
    inputRef.current = []
    setLastResult(null)
    setCurrentSeq([])
    setUserInput([])
    setActiveToneId(-1)
    setTimeout(beginRound, 50)
  }, [])

  const pause = useCallback(() => {
    const p = phaseRef.current
    if (p === 'playback' || p === 'start' || p === 'summary') return
    clearTimeout(timerRef.current)
    syncPaused(true)
  }, [])

  const resume = useCallback(() => {
    if (!isPausedRef.current) return
    syncPaused(false)
    const p = phaseRef.current
    if (p === 'ready' || p === 'input') beginRound()
    else if (p === 'feedback') {
      const nextRound = roundRef.current + 1
      if (nextRound >= TOTAL_ROUNDS) syncPhase('summary')
      else { syncRound(nextRound); beginRound() }
    }
  }, [])

  // ── Derived values ─────────────────────────────────────────────────────────
  const { score, streak, bestStreak, correctRounds, roundsCompleted, stressLog } = stats
  const accuracy = roundsCompleted > 0
    ? Math.round((correctRounds / roundsCompleted) * 100)
    : null

  const stressStateSummary = computeStressSummary(stressLog)

  return {
    phase, round, currentSeq, activeToneId, userInput, lastResult, isPaused,
    memoryTones,
    difficultyLevel: MEMORY_LEVELS[diffIdx].level,
    totalRounds: TOTAL_ROUNDS,
    stats: { score, streak, bestStreak, correctRounds, accuracy, roundsCompleted, stressStateSummary },
    pressButton, pause, resume, startGame,
  }
}

function computeStressSummary(log) {
  if (!log || log.length === 0) return null
  const counts = { calm: 0, moderate: 0, high: 0 }
  for (const s of log) counts[s] = (counts[s] ?? 0) + 1
  const predominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
  return { predominant, rounds: counts }
}
