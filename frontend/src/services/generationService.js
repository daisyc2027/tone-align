/**
 * generationService — calls the ToneAlign FastAPI backend.
 *
 * POST /generate/full  →  { before_b64, after_b64, preset, notch_band_hz, duration_s, sample_rate }
 * Both WAV payloads are base64-encoded; we decode them into blob URLs for <audio>.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'

// Maps UI mood/instrument/BPM → a MusicGen text prompt
function buildPrompt(mood, instrument, bpm) {
  const moodDesc = {
    calm:      'calm and peaceful',
    focused:   'light and meditative',
    energized: 'gentle and uplifting',
    dreamy:    'soft and dreamy',
  }[mood] ?? 'calm and peaceful'

  const tempoDesc = bpm < 60 ? 'very slow tempo' : bpm < 75 ? 'slow tempo' : 'moderate tempo'

  const instrMap = {
    piano:         'piano melody',
    strings:       'gentle strings melody',
    'ambient-pad': 'warm ambient pad',
    guitar:        'acoustic guitar melody',
    bells:         'soft bell melody',
  }
  const instrDesc = instrMap[instrument] ?? 'piano melody'

  return `${moodDesc} ${instrDesc} with soft background, ${tempoDesc}, tinnitus relief music`
}

function base64ToBlob(b64, mimeType = 'audio/wav') {
  const binary = atob(b64)
  const bytes  = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mimeType })
}

// POST /generate/full — returns { beforeUrl, afterUrl, preset, notchBandHz, durationS }
export async function generateAudio({ mood, instrument, bpm, tinnitusHz, durationS = 20, lam }) {
  const prompt = buildPrompt(mood, instrument, bpm)

  const res = await fetch(`${API_BASE}/generate/full`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      tinnitus_hz: tinnitusHz,
      duration_s:  durationS,
      ...(lam !== undefined && { lam }),
    }),
  })

  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new Error(detail?.detail ?? `Generation failed (${res.status})`)
  }

  const data = await res.json()

  const beforeUrl = URL.createObjectURL(base64ToBlob(data.before_b64))
  const afterUrl  = URL.createObjectURL(base64ToBlob(data.after_b64))

  return {
    beforeUrl,
    afterUrl,
    preset:      data.preset,
    notchBandHz: data.notch_band_hz,
    durationS:   data.duration_s,
    sampleRate:  data.sample_rate,
    prompt,
  }
}

// POST /generate/track — fast single-track for queue playback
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

// POST /generate/calming — stress-relief track for GSR spikes
export async function generateCalmingTrack({ tinnitusHz, durationS = 30 }) {
  const res = await fetch(`${API_BASE}/generate/calming`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: '',  // backend ignores this and uses curated calming prompts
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

/**
 * Build initial passive mode state from the user's profile.
 * Falls back to sensible defaults if calibration hasn't been run.
 */
export function buildPassiveModeState(profile) {
  const freq = profile.tinnitusFrequencyHz ?? 8000
  return {
    generationId: null,
    mood: 'calm',
    bpm: 65,
    instrument: profile.calmingStyle === 'lo-fi' ? 'ambient-pad'
              : profile.calmingStyle === 'classical' ? 'strings'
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
    availableMoods: ['calm', 'focused', 'energized', 'dreamy'],
    availableInstruments: ['piano', 'strings', 'ambient-pad', 'guitar', 'bells'],
    bpmRange: { min: 50, max: 90 },
  }
}

export async function getPassiveModeState() {
  // Legacy — used only if called without a profile
  const { mockPassiveModeState } = await import('../mock/passiveModeState.js')
  return mockPassiveModeState
}
