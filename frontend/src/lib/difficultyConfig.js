/**
 * difficultyConfig.js — unified difficulty ladders for all three training games.
 *
 * All base difficulty levels live here so cross-game tuning is easy.
 * These are CALM-baseline values; stressAdaptation.js applies soft multipliers
 * on top before the hooks use them.
 *
 * Individual config files (toneConfig.js, reactionTimeConfig.js, toneMemoryConfig.js)
 * retain game-specific constants (TOTAL_ROUNDS, TONE_TYPE, TARGET_FREQ, MEMORY_TONES,
 * etc.) that do not belong in this shared ladder file.
 */

// ── 1. Frequency Discrimination ───────────────────────────────────────────────
//
// Difficulty driven by:
//   freqDelta      — Hz gap between the two tones (smaller = harder)
//   toneDurationMs — how long each tone plays (shorter = less audio information)
//   gapMs          — silence between Tone A and Tone B (shorter = less processing time)
//
// Tone zone advances as level increases:
//   levels 1–2 → safeFar (comfortable, far from tinnitus)
//   level  3   → nearBand (approaching tinnitus band)
//   levels 4–5 → edge (flanking the notch — highest therapeutic value)

export const FREQ_DISC_LEVELS = [
  {
    level: 1, label: 'Beginner',
    description: 'Large gap — easy to hear the difference',
    freqDelta: 400, toneDurationMs: 550, gapMs: 600, readyMs: 1400, streakToAdvance: 3,
  },
  {
    level: 2, label: 'Easy',
    description: 'Moderate gap, comfortable frequency region',
    freqDelta: 250, toneDurationMs: 500, gapMs: 500, readyMs: 1200, streakToAdvance: 3,
  },
  {
    level: 3, label: 'Medium',
    description: 'Smaller gap, moving toward tinnitus band',
    freqDelta: 130, toneDurationMs: 460, gapMs: 450, readyMs: 1000, streakToAdvance: 4,
  },
  {
    level: 4, label: 'Hard',
    description: 'Narrow gap, near tinnitus band',
    freqDelta: 70,  toneDurationMs: 420, gapMs: 400, readyMs:  800, streakToAdvance: 4,
  },
  {
    level: 5, label: 'Expert',
    description: 'Tiny gap right at the notch edge — highest clinical value',
    freqDelta: 35,  toneDurationMs: 380, gapMs: 350, readyMs:  700, streakToAdvance: null,
  },
]

// ── 2. Reaction Time / Target Detection ───────────────────────────────────────
//
// Difficulty driven by:
//   responseWindowMs — time available to respond (shorter = harder)
//   toneDurationMs   — how long the tone plays (shorter = less audio evidence)
//   gapMs            — gap between rounds (shorter = less predictable onset timing)
//
// Distractor frequencies converge toward the target as level increases
// (handled in personalizedTonePool.js → getReactionDistractor).

export const REACTION_LEVELS = [
  {
    level: 1, label: 'Beginner',
    description: 'Large frequency contrast — easy to detect',
    toneDurationMs:  600, responseWindowMs: 2000, gapMs: 1000, readyMs: 1200, streakToAdvance: 3,
  },
  {
    level: 2, label: 'Easy',
    description: 'Slightly closer tones, shorter response window',
    toneDurationMs:  550, responseWindowMs: 1700, gapMs:  900, readyMs: 1100, streakToAdvance: 3,
  },
  {
    level: 3, label: 'Medium',
    description: 'Moderate contrast — balanced timing',
    toneDurationMs:  500, responseWindowMs: 1400, gapMs:  800, readyMs: 1000, streakToAdvance: 4,
  },
  {
    level: 4, label: 'Hard',
    description: 'Close distractors — fast decisions needed',
    toneDurationMs:  450, responseWindowMs: 1100, gapMs:  700, readyMs:  900, streakToAdvance: 4,
  },
  {
    level: 5, label: 'Expert',
    description: 'Near-identical tones — split-second accuracy',
    toneDurationMs:  400, responseWindowMs:  850, gapMs:  600, readyMs:  800, streakToAdvance: null,
  },
]

// ── 3. Tone Sequence Memory ────────────────────────────────────────────────────
//
// Difficulty driven by:
//   sequenceLength — number of tones in the sequence (longer = harder)
//   playbackMs     — how long each tone lights up during playback (shorter = harder)
//   playbackGapMs  — silence between tones in playback (shorter = harder)

export const MEMORY_LEVELS = [
  {
    level: 1, label: 'Starter',
    description: '2-tone sequences — gentle warm-up',
    sequenceLength: 2, playbackMs: 600, playbackGapMs: 350, readyMs: 1200, streakToAdvance: 2,
  },
  {
    level: 2, label: 'Easy',
    description: '3-tone sequences',
    sequenceLength: 3, playbackMs: 550, playbackGapMs: 300, readyMs: 1100, streakToAdvance: 2,
  },
  {
    level: 3, label: 'Medium',
    description: '4-tone sequences, faster playback',
    sequenceLength: 4, playbackMs: 480, playbackGapMs: 250, readyMs: 1000, streakToAdvance: 3,
  },
  {
    level: 4, label: 'Hard',
    description: '5-tone sequences — sharp memory needed',
    sequenceLength: 5, playbackMs: 420, playbackGapMs: 200, readyMs:  900, streakToAdvance: 3,
  },
  {
    level: 5, label: 'Expert',
    description: '6-tone sequences, rapid-fire playback',
    sequenceLength: 6, playbackMs: 360, playbackGapMs: 160, readyMs:  800, streakToAdvance: null,
  },
]
