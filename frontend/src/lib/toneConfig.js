/**
 * toneConfig.js — Frequency discrimination game configuration
 * ToneAlign Training Mode: "Which tone was higher in pitch?"
 *
 * TODO: Personalise TONE_PAIRS using the user's tinnitus center frequency:
 *       profileService.getProfile(userId) → tinnitusFrequencyHz
 *       Then build pairs centred on that band so training targets the exact
 *       notch region rather than generic frequencies.
 *
 * TODO: When backend is ready, fetch per-user tone pairs via:
 *       GET /api/training/:userId/pairs → { pairs: [[f1, f2], ...] }
 */

export const GAME_TITLE       = 'Frequency Discrimination'
export const GAME_DESCRIPTION = 'Which tone was higher in pitch?'

export const TOTAL_ROUNDS = 15

// ── Oscillator ───────────────────────────────────────────────────────────────
export const TONE_TYPE   = 'sine'   // 'sine' | 'triangle' | 'square'
export const FADE_MS     = 25       // fade-in AND fade-out to prevent audible clicks
export const TONE_VOLUME = 0.45     // peak gain 0–1

// ── Timing ───────────────────────────────────────────────────────────────────
export const FEEDBACK_DURATION_MS = 1500  // how long the result banner stays visible
export const RESPONSE_TIMEOUT_MS  = 5000  // auto-fail if no answer within this window

// ── Difficulty levels ─────────────────────────────────────────────────────────
//
//  freqDelta       — Hz gap between the two tones (smaller = harder to distinguish)
//  toneDurationMs  — how long each individual tone plays
//  gapMs           — silence between Tone A and Tone B
//  readyMs         — "Get Ready" window before the tone pair begins
//  streakToAdvance — consecutive correct answers needed to advance to the next level
//                    (null = this is the maximum level)
//
export const DIFFICULTY_LEVELS = [
  { level: 1, freqDelta: 400, toneDurationMs: 550, gapMs: 600, readyMs: 1400, streakToAdvance: 3 },
  { level: 2, freqDelta: 250, toneDurationMs: 500, gapMs: 500, readyMs: 1200, streakToAdvance: 3 },
  { level: 3, freqDelta: 130, toneDurationMs: 460, gapMs: 450, readyMs: 1000, streakToAdvance: 4 },
  { level: 4, freqDelta: 70,  toneDurationMs: 420, gapMs: 400, readyMs: 800,  streakToAdvance: 4 },
  { level: 5, freqDelta: 35,  toneDurationMs: 380, gapMs: 350, readyMs: 700,  streakToAdvance: null },
]

// ── Tone pair sets ────────────────────────────────────────────────────────────
// Each entry is [lowerHz, higherHz].
// The game randomly assigns which plays as Tone A vs Tone B each round,
// so the correct answer is never predictable from position alone.
//
// Level 1 — large gaps, easy to distinguish
// Level 5 — very close together, close to tinnitus-relevant bands
//
export const TONE_PAIRS = {
  1: [[500, 900],  [600, 1000], [700, 1100], [400, 800],  [500, 1000], [800, 1200]],
  2: [[500, 750],  [600, 850],  [700, 950],  [800, 1050], [650, 900],  [550, 800]],
  3: [[700, 830],  [800, 930],  [900, 1030], [750, 880],  [600, 730],  [1000, 1130]],
  4: [[800, 870],  [900, 970],  [850, 920],  [750, 820],  [1000, 1070],[700, 770]],
  5: [[900, 935],  [950, 990],  [1000, 1040],[880, 920],  [850, 890],  [950, 985]],
}
