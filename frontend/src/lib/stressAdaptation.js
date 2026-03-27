/**
 * stressAdaptation.js — derive stress level from biometric signals and apply
 * a soft difficulty modifier to any of the three training games.
 *
 * Stress is a SOFT modifier — it is never the sole driver of difficulty.
 * Performance (streak-based advancement) remains the primary mechanism.
 *
 * Effect table:
 *   calm    → parameters unchanged; advancement at normal threshold
 *   moderate→ gaps slightly wider, playback slightly slower, +1 streak needed
 *   high    → gaps much wider, playback slower, longer windows, shorter memory
 *             sequences; advancement blocked until stress subsides
 *
 * TODO: replace GSR_CALM / HR_CALM thresholds with personalised baselines
 *       loaded from the backend after Onboarding GSR calibration:
 *         GET /api/profile/{userId} → { baseline_gsr, resting_heart_rate }
 *
 * TODO: wire real hardware readings via deviceService.getTelemetry() once the
 *       BLE headband is paired. See useBiometrics.js for the polling hook.
 */

// ── Classification thresholds ─────────────────────────────────────────────────
// TODO: personalise with profile.baseline_gsr from the backend once stored.
const GSR_CALM     = 0.42   // µS — below this → calm
const GSR_MODERATE = 0.62   // µS — above this → high

const HR_CALM      = 72     // bpm — below this → calm
const HR_MODERATE  = 88     // bpm — above this → high

/**
 * Classify a pair of biometric readings into a stress level.
 *
 * @param {number} gsr       — galvanic skin response in µS
 * @param {number} heartRate — heart rate in bpm
 * @returns {'calm' | 'moderate' | 'high'}
 */
export function deriveStressLevel(gsr, heartRate) {
  const gsrScore = gsr > GSR_MODERATE ? 2 : gsr > GSR_CALM ? 1 : 0
  const hrScore  = heartRate > HR_MODERATE ? 2 : heartRate > HR_CALM ? 1 : 0
  const score    = Math.max(gsrScore, hrScore) // worst signal wins
  return score === 0 ? 'calm' : score === 1 ? 'moderate' : 'high'
}

// ── Modifier tables ───────────────────────────────────────────────────────────
//
// Multipliers ≥ 1 make the task easier (larger gap, longer duration, etc.).
// streakRequired — extra consecutive-correct answers on top of the ladder's
//   base streakToAdvance before the difficulty level advances.
//   Set to 99 for 'high' stress to effectively block advancement.

export const STRESS_MODIFIERS = {
  calm: {
    gapMultiplier:      1.00,
    durationMultiplier: 1.00,
    windowMultiplier:   1.00,
    seqLenOffset:       0,
    streakRequired:     0,
  },
  moderate: {
    gapMultiplier:      1.20,
    durationMultiplier: 1.10,
    windowMultiplier:   1.20,
    seqLenOffset:       0,
    streakRequired:     1,
  },
  high: {
    gapMultiplier:      1.55,
    durationMultiplier: 1.35,
    windowMultiplier:   1.50,
    seqLenOffset:       -1,  // shorten memory sequences by 1 (minimum 2)
    streakRequired:     99,  // block level advancement while highly stressed
  },
}

// ── Per-game modifier functions ───────────────────────────────────────────────
// Each function returns a modified COPY of the difficulty config object.
// A private `_streakNeeded` field is added for the hooks to use instead of
// the raw streakToAdvance; it already includes the stress penalty.

/**
 * Apply stress modifier to a frequency discrimination difficulty config.
 *
 * Stressed listeners need a wider frequency gap and longer tone/gap durations
 * to reliably tell apart two pitches.
 */
export function applyFreqDiscModifier(cfg, stressLevel) {
  const m = STRESS_MODIFIERS[stressLevel] ?? STRESS_MODIFIERS.calm
  return {
    ...cfg,
    freqDelta:      Math.round(cfg.freqDelta      * m.gapMultiplier),
    toneDurationMs: Math.round(cfg.toneDurationMs * m.durationMultiplier),
    gapMs:          Math.round(cfg.gapMs          * m.gapMultiplier),
    _streakNeeded:  (cfg.streakToAdvance ?? 999)  + m.streakRequired,
  }
}

/**
 * Apply stress modifier to a reaction time difficulty config.
 *
 * Stressed listeners need a longer tone and a wider response window.
 * Higher stress also increases the gap jitter between rounds (less predictable onset).
 */
export function applyReactionModifier(cfg, stressLevel) {
  const m = STRESS_MODIFIERS[stressLevel] ?? STRESS_MODIFIERS.calm
  return {
    ...cfg,
    toneDurationMs:   Math.round(cfg.toneDurationMs   * m.durationMultiplier),
    responseWindowMs: Math.round(cfg.responseWindowMs * m.windowMultiplier),
    gapMs:            Math.round(cfg.gapMs            * m.gapMultiplier),
    _streakNeeded:    (cfg.streakToAdvance ?? 999)    + m.streakRequired,
  }
}

/**
 * Apply stress modifier to a tone memory difficulty config.
 *
 * Stressed listeners need slower playback and possibly shorter sequences.
 */
export function applyMemoryModifier(cfg, stressLevel) {
  const m = STRESS_MODIFIERS[stressLevel] ?? STRESS_MODIFIERS.calm
  return {
    ...cfg,
    sequenceLength: Math.max(2, cfg.sequenceLength + m.seqLenOffset),
    playbackMs:     Math.round(cfg.playbackMs     * m.durationMultiplier),
    playbackGapMs:  Math.round(cfg.playbackGapMs  * m.durationMultiplier),
    _streakNeeded:  (cfg.streakToAdvance ?? 999)  + m.streakRequired,
  }
}
