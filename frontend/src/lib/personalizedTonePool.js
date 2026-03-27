/**
 * personalizedTonePool.js — build a training tone pool tailored to the user's
 * tinnitus center frequency.
 *
 * Three zones, ordered from safe to clinically relevant:
 *
 *   safeFar   — well outside the tinnitus band (50–80 % away from center).
 *               Used at low difficulty. Comfortable for most listeners.
 *
 *   nearBand  — approaching the tinnitus band (18–45 % away from center).
 *               Used at medium difficulty. Begins to engage perceptual learning
 *               near the affected frequency region.
 *
 *   edge      — flanking the notch band (5–18 % away from center).
 *               Used at high difficulty. Highest therapeutic relevance —
 *               training discrimination right at the edge of the tinnitus notch.
 *
 * The tinnitus center frequency itself is NEVER used as a training tone.
 * All tones are kept in [SAFE_MIN, SAFE_MAX] Hz to avoid adding energy in
 * a potentially uncomfortable upper range.
 *
 * TODO: call profileService.getProfile(userId) to load the real tinnitusFrequencyHz
 *       before constructing the pool. Currently the game pages pass
 *       mockUserProfile.tinnitusFrequencyHz as a prop. Replace with:
 *         const profile = await getProfile(userId)
 *         buildPersonalizedTonePool(profile.tinnitus_frequency_hz)
 */

const SAFE_MIN = 200   // Hz
const SAFE_MAX = 5000  // Hz  — avoids adding too much energy near most tinnitus bands

function clampHz(f) {
  return Math.round(Math.min(Math.max(f, SAFE_MIN), SAFE_MAX))
}

/** Deduplicate and sort a frequency array, removing values too close together. */
function dedupeHz(arr, minGap = 30) {
  const sorted = [...new Set(arr.map(f => Math.round(f)))]
    .filter(f => f >= SAFE_MIN && f <= SAFE_MAX)
    .sort((a, b) => a - b)

  const result = []
  for (const f of sorted) {
    if (result.length === 0 || f - result[result.length - 1] >= minGap) result.push(f)
  }
  return result
}

/**
 * Build a personalized tone pool from the user's tinnitus center frequency.
 *
 * @param {number} tinnitusHz — user's tinnitus center frequency in Hz
 * @returns {{
 *   tinnitusHz: number,
 *   safeFar:    number[],
 *   nearBand:   number[],
 *   edge:       number[],
 *   all:        number[],
 * }}
 */
export function buildPersonalizedTonePool(tinnitusHz) {
  const T = Math.max(SAFE_MIN, tinnitusHz)

  // Anchor ratios relative to T, on both sides of the tinnitus frequency
  const below = [0.08, 0.12, 0.18, 0.25, 0.32, 0.40, 0.50, 0.60, 0.72, 0.82, 0.88, 0.93]
  const above = [1.08, 1.14, 1.22, 1.32, 1.45, 1.60, 1.80, 2.10, 2.50, 3.00]

  const raw = [...below, ...above].map(r => clampHz(T * r))
  const all = dedupeHz(raw)

  const distFrac  = f => Math.abs(f - T) / T

  const safeFar  = all.filter(f => distFrac(f) > 0.45)
  const nearBand = all.filter(f => distFrac(f) > 0.18 && distFrac(f) <= 0.45)
  const edge     = all.filter(f => distFrac(f) > 0.05 && distFrac(f) <= 0.18)

  // Guarantee each zone has ≥ 2 entries by borrowing from adjacent zones
  function withFallback(zone, ...fallbacks) {
    if (zone.length >= 2) return zone
    const merged = [...zone]
    for (const fb of fallbacks) {
      for (const f of fb) {
        if (!merged.includes(f)) merged.push(f)
        if (merged.length >= 2) break
      }
      if (merged.length >= 2) break
    }
    return merged.sort((a, b) => a - b)
  }

  return {
    tinnitusHz: T,
    safeFar:    withFallback(safeFar,  all.slice(0, 4)),
    nearBand:   withFallback(nearBand, safeFar.slice(-2), edge.slice(0, 2)),
    edge:       withFallback(edge,     nearBand.slice(-2), safeFar.slice(-2)),
    all,
  }
}

// ── Frequency discrimination ───────────────────────────────────────────────

/**
 * Generate one frequency discrimination trial.
 *
 * Tones progress toward the tinnitus notch edge as difficulty increases:
 *   level 1   → safeFar (comfortable warm-up)
 *   level 2   → nearBand (approaching tinnitus region)
 *   level 3   → nearBand/edge mix
 *   levels 4–5→ edge (right at the notch boundary — maximum therapeutic value)
 *
 * At levels 4–5 the anchor is placed at the tinnitus notch edge (T ± 5–18%),
 * forcing the user to discriminate pitches right where their hearing is most
 * affected. This is the core mechanism of notch-based auditory training.
 *
 * @param {object} pool       — result of buildPersonalizedTonePool()
 * @param {number} level      — current game difficulty level (1–5)
 * @param {number} freqDelta  — Hz gap between the two tones (from difficulty config)
 * @returns {{ freqA, freqB, correctAnswer: 'first'|'second' }}
 */
export function getDiscriminationTrial(pool, level, freqDelta) {
  const zoneName = level <= 1 ? 'safeFar' : level <= 3 ? 'nearBand' : 'edge'
  const tones    = pool[zoneName].length >= 1 ? pool[zoneName] : pool.all

  const anchor    = tones[Math.floor(Math.random() * tones.length)]
  const higher    = clampHz(anchor + freqDelta)
  const aIsHigher = Math.random() < 0.5

  return {
    freqA:         aIsHigher ? higher : anchor,
    freqB:         aIsHigher ? anchor : higher,
    correctAnswer: aIsHigher ? 'first' : 'second',
  }
}

// ── Reaction time / Target Detection ──────────────────────────────────────

/**
 * Pick a target frequency for the reaction time game.
 *
 * The target is drawn from the *nearBand* zone (therapeutically relevant —
 * close to but not inside the tinnitus band). This forces the user to
 * practice listening in the frequency region that matters most.
 *
 * @param {object} pool  — result of buildPersonalizedTonePool()
 * @param {number} level — starting difficulty level (unused, target is fixed per session)
 * @returns {number} target frequency in Hz
 */
export function getReactionTarget(pool, _level) {
  // Prefer nearBand for therapeutic relevance; fall back to edge then safeFar
  const tones = pool.nearBand.length >= 1
    ? pool.nearBand
    : pool.edge.length >= 1 ? pool.edge : pool.safeFar
  return tones[Math.floor(Math.random() * tones.length)]
}

/**
 * Generate a distractor frequency for the reaction time game.
 * At higher difficulty, distractors converge toward the target — forcing
 * finer discrimination right in the tinnitus-adjacent frequency range.
 *
 * @param {number} targetFreq — the current session's target frequency
 * @param {number} level      — current difficulty level
 * @returns {number} distractor frequency in Hz
 */
export function getReactionDistractor(targetFreq, level) {
  // Level 1: distractors 30–50% away (easy). Level 5: only 4–7% away (hard).
  const spreadFracs = [0.40, 0.28, 0.18, 0.10, 0.05]
  const frac  = spreadFracs[Math.max(0, level - 1)] ?? 0.10
  const delta = Math.round(targetFreq * frac * (0.5 + Math.random() * 0.5))
  const sign  = Math.random() < 0.5 ? 1 : -1
  return clampHz(targetFreq + sign * delta)
}

// ── Tone Memory ────────────────────────────────────────────────────────────

const MEMORY_STYLES = [
  { bg: 'bg-indigo-500',  bgDim: 'bg-indigo-900/40',  ring: 'ring-indigo-400',  text: 'text-indigo-100'  },
  { bg: 'bg-violet-500',  bgDim: 'bg-violet-900/40',  ring: 'ring-violet-400',  text: 'text-violet-100'  },
  { bg: 'bg-cyan-500',    bgDim: 'bg-cyan-900/40',    ring: 'ring-cyan-400',    text: 'text-cyan-100'    },
  { bg: 'bg-emerald-500', bgDim: 'bg-emerald-900/40', ring: 'ring-emerald-400', text: 'text-emerald-100' },
]

/**
 * Derive 4 personalised memory-game tones from the tone pool.
 *
 * Uses a mix of safeFar (2 tones) and nearBand (2 tones) so the user
 * practises recall with frequencies approaching their tinnitus band.
 * This makes the memory game therapeutically relevant rather than purely
 * a cognitive exercise.
 *
 * @param {object} pool — result of buildPersonalizedTonePool()
 * @returns {Array<{ id, freq, label, bg, bgDim, ring, text }>}
 */
export function getPersonalizedMemoryTones(pool) {
  // Pick 2 from safeFar (comfortable) + 2 from nearBand (therapeutic)
  const safe = pool.safeFar.length >= 2 ? pool.safeFar : pool.all
  const near = pool.nearBand.length >= 2 ? pool.nearBand : pool.edge.length >= 2 ? pool.edge : safe

  const freqs = [
    safe[0],
    safe[Math.min(Math.floor(safe.length / 2), safe.length - 1)],
    near[0],
    near[Math.min(Math.floor(near.length / 2), near.length - 1)],
  ]
  // Deduplicate — if zones overlap, pull extras from the full pool
  const unique = [...new Set(freqs)]
  while (unique.length < 4 && pool.all.length > 0) {
    const next = pool.all.find(f => !unique.includes(f))
    if (next) unique.push(next)
    else break
  }
  unique.sort((a, b) => a - b)

  return unique.slice(0, 4).map((freq, idx) => ({
    id:    idx,
    freq,
    label: ['A', 'B', 'C', 'D'][idx],
    ...MEMORY_STYLES[idx],
  }))
}
