/**
 * toneMemoryConfig.js — Tone Sequence Memory difficulty ladder.
 *
 * Task: Watch a sequence of tone buttons light up, then reproduce
 * the same sequence by pressing the buttons in order.
 * Think "Simon Says" with pitched tones.
 *
 * Difficulty increases by:
 *   - Longer sequences (more items to hold in memory)
 *   - Faster playback speed (less time to encode each tone)
 *   - Shorter gap between tones during playback
 */

export const GAME_TITLE       = 'Tone Memory'
export const GAME_DESCRIPTION = 'Watch the sequence, then reproduce it'

export const TOTAL_ROUNDS         = 10   // total sequence attempts per session
export const FEEDBACK_DURATION_MS = 1400
export const TONE_TYPE            = 'sine'
export const TONE_VOLUME          = 0.45

/**
 * The four tone buttons shown to the player.
 * Each has a fixed frequency, label, and Tailwind colour tokens.
 *
 * TODO: consider offsetting these frequencies relative to
 *       profile.tinnitus_frequency_hz to avoid the notch band.
 */
export const MEMORY_TONES = [
  { id: 0, freq: 440,  label: 'A', bg: 'bg-indigo-500',  bgDim: 'bg-indigo-900/40',  ring: 'ring-indigo-400',  text: 'text-indigo-100'  },
  { id: 1, freq: 587,  label: 'B', bg: 'bg-violet-500',  bgDim: 'bg-violet-900/40',  ring: 'ring-violet-400',  text: 'text-violet-100'  },
  { id: 2, freq: 784,  label: 'C', bg: 'bg-cyan-500',    bgDim: 'bg-cyan-900/40',    ring: 'ring-cyan-400',    text: 'text-cyan-100'    },
  { id: 3, freq: 1047, label: 'D', bg: 'bg-emerald-500', bgDim: 'bg-emerald-900/40', ring: 'ring-emerald-400', text: 'text-emerald-100' },
]

export const DIFFICULTY_LEVELS = [
  {
    level: 1,
    label: 'Starter',
    description: '2-tone sequences — gentle warm-up',
    sequenceLength:  2,
    playbackMs:      600,  // how long each tone lights up during playback
    playbackGapMs:   350,  // silence between tones during playback
    readyMs:        1200,
    streakToAdvance: 2,    // correct sequences in a row to advance
  },
  {
    level: 2,
    label: 'Easy',
    description: '3-tone sequences',
    sequenceLength:  3,
    playbackMs:      550,
    playbackGapMs:   300,
    readyMs:        1100,
    streakToAdvance: 2,
  },
  {
    level: 3,
    label: 'Medium',
    description: '4-tone sequences, faster playback',
    sequenceLength:  4,
    playbackMs:      480,
    playbackGapMs:   250,
    readyMs:        1000,
    streakToAdvance: 3,
  },
  {
    level: 4,
    label: 'Hard',
    description: '5-tone sequences — sharp memory needed',
    sequenceLength:  5,
    playbackMs:      420,
    playbackGapMs:   200,
    readyMs:         900,
    streakToAdvance: 3,
  },
  {
    level: 5,
    label: 'Expert',
    description: '6-tone sequences, rapid-fire playback',
    sequenceLength:  6,
    playbackMs:      360,
    playbackGapMs:   160,
    readyMs:         800,
    streakToAdvance: null, // max level
  },
]
