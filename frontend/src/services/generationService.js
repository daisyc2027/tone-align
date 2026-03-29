/**
 * generationService — audio generation with pre-generated track fallback.
 *
 * Architecture:
 *   1. Pre-generated tracks live in /audio/ (served statically by Vite).
 *      These are generated offline by pregenerate.py on the GPU server
 *      and copied to frontend/public/audio/.
 *
 *   2. When the user starts a session, we IMMEDIATELY play a pre-generated
 *      track matching their mood + instrument selection. Zero wait time.
 *
 *   3. While that track plays, we call the live MusicGen API in the
 *      background to generate a fresh personalized track. When it's ready,
 *      it gets enqueued for seamless crossfade.
 *
 *   4. On stress spike, we immediately crossfade to a pre-generated calming
 *      track, then generate a fresh calming track in the background.
 *
 * This eliminates the ~60s inference wait on session start and stress spikes.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'

// ── Instruments & moods (reduced set — strings and bells removed) ─────
export const MOODS       = ['calm', 'focused', 'energized', 'dreamy']
export const INSTRUMENTS = ['piano', 'ambient-pad', 'guitar']

// ── Pre-generated track manifest ──────────────────────────────────────

let _manifest = null
let _manifestLoading = null

/**
 * Load the manifest of pre-generated tracks.
 * Cached after first load. Returns null if no pre-generated tracks exist.
 */
async function loadManifest() {
  if (_manifest) return _manifest
  if (_manifestLoading) return _manifestLoading

  _manifestLoading = fetch('/audio/manifest.json')
    .then(r => r.ok ? r.json() : null)
    .catch(() => null)
    .then(data => { _manifest = data; return data })

  return _manifestLoading
}

/**
 * Get a pre-generated track URL for a given mood + instrument combo.
 * Returns null if the track doesn't exist (not yet generated).
 */
export async function getPreGeneratedTrack(mood, instrument) {
  const manifest = await loadManifest()
  if (!manifest) return null

  const key = `${mood}_${instrument}`
  const entry = manifest.tracks?.[key]
  if (!entry) return null

  // Verify the file actually exists before returning
  const url = `/audio/${entry.file}`
  try {
    const head = await fetch(url, { method: 'HEAD' })
    if (!head.ok) return null
  } catch {
    return null
  }

  return { url, durationS: entry.duration_s, preset: entry.preset ?? null }
}

/**
 * Get a random pre-generated calming track for stress spike response.
 * Returns null if no calming tracks exist.
 */
export async function getPreGeneratedCalmingTrack() {
  const manifest = await loadManifest()
  if (!manifest?.calming?.length) return null

  const entry = manifest.calming[Math.floor(Math.random() * manifest.calming.length)]
  const url = `/audio/${entry.file}`

  try {
    const head = await fetch(url, { method: 'HEAD' })
    if (!head.ok) return null
  } catch {
    return null
  }

  return { url, durationS: entry.duration_s, preset: entry.preset ?? null }
}

// ── Live generation (calls GPU server API) ────────────────────────────

function base64ToBlob(b64, mimeType = 'audio/wav') {
  const binary = atob(b64)
  const bytes  = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mimeType })
}

/**
 * Generate a fresh track via the live MusicGen API.
 * This takes ~60s on the GPU server — use for background generation only.
 */
export async function generateTrack({ mood, instrument, tinnitusHz, durationS = 30, lam }) {
  const res = await fetch(`${API_BASE}/generate/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mood,
      instrument,
      tinnitus_hz: tinnitusHz,
      duration_s:  durationS,
      ...(lam !== undefined && { lam }),
    }),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new Error(detail?.detail ?? `Track generation failed (${res.status})`)
  }
  const data = await res.json()
  return {
    url:       URL.createObjectURL(base64ToBlob(data.audio_b64)),
    durationS: data.duration_s,
    preset:    data.preset,
  }
}

/**
 * Generate a fresh calming track via the live API.
 * Use for background generation after the pre-generated one starts playing.
 */
export async function generateCalmingTrack({ tinnitusHz, durationS = 30 }) {
  const res = await fetch(`${API_BASE}/generate/calming`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: '',
      tinnitus_hz: tinnitusHz,
      duration_s:  durationS,
    }),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new Error(detail?.detail ?? `Calming generation failed (${res.status})`)
  }
  const data = await res.json()
  return {
    url:       URL.createObjectURL(base64ToBlob(data.audio_b64)),
    durationS: data.duration_s,
    preset:    data.preset,
  }
}

// POST /generate/full — returns { beforeUrl, afterUrl, preset, notchBandHz, durationS }
export async function generateAudio({ mood, instrument, bpm, tinnitusHz, durationS = 20, lam }) {
  const moodDesc = {
    calm: 'calm and peaceful', focused: 'light and meditative',
    energized: 'gentle and uplifting', dreamy: 'soft and dreamy',
  }[mood] ?? 'calm and peaceful'
  const instrDesc = { piano: 'piano melody', 'ambient-pad': 'warm ambient pad', guitar: 'acoustic guitar melody' }[instrument] ?? 'piano melody'
  const tempoDesc = bpm < 60 ? 'very slow tempo' : bpm < 75 ? 'slow tempo' : 'moderate tempo'
  const prompt = `${moodDesc} ${instrDesc} with soft background, ${tempoDesc}, tinnitus relief music`

  const res = await fetch(`${API_BASE}/generate/full`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, tinnitus_hz: tinnitusHz, duration_s: durationS, ...(lam !== undefined && { lam }) }),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new Error(detail?.detail ?? `Generation failed (${res.status})`)
  }
  const data = await res.json()
  return {
    beforeUrl: URL.createObjectURL(base64ToBlob(data.before_b64)),
    afterUrl:  URL.createObjectURL(base64ToBlob(data.after_b64)),
    preset: data.preset, notchBandHz: data.notch_band_hz,
    durationS: data.duration_s, sampleRate: data.sample_rate, prompt,
  }
}

/**
 * Build initial passive mode state from the user's profile.
 */
export function buildPassiveModeState(profile) {
  const freq = profile.tinnitusFrequencyHz ?? 8000
  return {
    generationId: null,
    mood: 'calm',
    bpm: 65,
    instrument: profile.calmingStyle === 'lo-fi' ? 'ambient-pad'
              : profile.calmingStyle === 'jazz' ? 'guitar'
              : 'piano',
    notchApplied: true,
    blockedBandHz: [freq - 500, freq + 500],
    adaptiveState: {
      stressLevel: 'low',
      baselineGsr: profile.baselineGsr ?? 0.38,
      currentGsr:  profile.baselineGsr ?? 0.38,
      predictedReliefScore: 0.80,
      lastAdaptedAt: null,
    },
    availableMoods: MOODS,
    availableInstruments: INSTRUMENTS,
    bpmRange: { min: 50, max: 90 },
  }
}
