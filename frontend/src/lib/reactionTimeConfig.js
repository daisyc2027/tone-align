/**
 * reactionTimeConfig.js — Reaction Time / Target Detection difficulty ladder.
 *
 * Task: A single tone plays each round. Press the Hit button (or Space) ONLY
 * if it matches the target frequency. Do nothing if it is a distractor.
 *
 * Difficulty increases by:
 *   - Moving distractors closer to the target frequency (harder to distinguish)
 *   - Shrinking the response window (less time to decide)
 *   - Shortening the tone duration (less audio information)
 */

export const GAME_TITLE       = 'Target Detection'
export const GAME_DESCRIPTION = 'Hit the target tone — ignore distractors'

export const TOTAL_ROUNDS          = 20    // 10 target + 10 distractor per session
export const TARGET_RATIO          = 0.5   // 50 % of rounds are target tones
export const TARGET_FREQ           = 1000  // Hz — the "listening target"
export const FEEDBACK_DURATION_MS  = 1400
export const TONE_TYPE             = 'sine'
export const TONE_VOLUME           = 0.45

export const DIFFICULTY_LEVELS = [
  {
    level: 1,
    label: 'Beginner',
    description: 'Large frequency contrast — easy to detect',
    toneDurationMs:   600,
    responseWindowMs: 2000,
    gapMs:            1000,
    readyMs:          1200,
    streakToAdvance:  3,
  },
  {
    level: 2,
    label: 'Easy',
    description: 'Slightly closer tones, shorter response window',
    toneDurationMs:   550,
    responseWindowMs: 1700,
    gapMs:             900,
    readyMs:          1100,
    streakToAdvance:  3,
  },
  {
    level: 3,
    label: 'Medium',
    description: 'Moderate contrast — balanced timing',
    toneDurationMs:   500,
    responseWindowMs: 1400,
    gapMs:             800,
    readyMs:          1000,
    streakToAdvance:  4,
  },
  {
    level: 4,
    label: 'Hard',
    description: 'Close distractors — fast decisions needed',
    toneDurationMs:   450,
    responseWindowMs: 1100,
    gapMs:             700,
    readyMs:           900,
    streakToAdvance:  4,
  },
  {
    level: 5,
    label: 'Expert',
    description: 'Near-identical tones — split-second accuracy',
    toneDurationMs:   400,
    responseWindowMs:  850,
    gapMs:             600,
    readyMs:           800,
    streakToAdvance:  null, // max level
  },
]

/**
 * Distractor frequency pools per level.
 * Converge toward TARGET_FREQ (1000 Hz) as difficulty increases.
 *
 * TODO: personalise TARGET_FREQ using profile.tinnitus_frequency_hz from the backend.
 */
export const DISTRACTOR_SETS = {
  1: [500,  600,  1500, 1600, 700,  1400],
  2: [650,  720,  1280, 1350, 780,  1230],
  3: [780,  820,  1180, 1220, 850,  1150],
  4: [870,  900,  1100, 1130, 920,  1080],
  5: [930,  950,  1050, 1070, 940,  1060],
}
