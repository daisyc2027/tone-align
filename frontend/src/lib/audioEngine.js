/**
 * audioEngine.js — Web Audio API tone generation utilities
 *
 * Uses a module-level AudioContext so it is created once and reused across rounds.
 * All tones have a short fade-in and fade-out to prevent audible clicks/pops.
 *
 * TODO: When MusicGen AI integration lands, extend this module to decode and play
 *       the streamed audio buffer alongside (or instead of) synthesised tones.
 */

/** @type {AudioContext | null} */
let _ctx = null

function getCtx() {
  if (!_ctx || _ctx.state === 'closed') {
    _ctx = new (window.AudioContext || window.webkitAudioContext)()
  }
  return _ctx
}

/**
 * Resume the AudioContext if the browser has auto-suspended it.
 * Must be called from a user-gesture handler before the first tone.
 */
export async function resumeAudio() {
  const ctx = getCtx()
  if (ctx.state === 'suspended') await ctx.resume()
}

/**
 * Play a pure tone.
 *
 * @param {number} frequencyHz   - Oscillator frequency in Hz
 * @param {number} durationMs    - Total playback duration (includes fades)
 * @param {object} [opts]
 * @param {number} [opts.fadeMs=25]      - Fade-in AND fade-out in ms
 * @param {string} [opts.type='sine']    - Oscillator waveform type
 * @param {number} [opts.volume=0.45]    - Peak gain (0–1)
 *
 * @returns {{ startTime: number, stop: () => void }}
 *   startTime — performance.now() timestamp at scheduled playback start (use for RT measurement)
 *   stop      — call to immediately fade out and stop the tone
 */
export function playTone(frequencyHz, durationMs, { fadeMs = 25, type = 'sine', volume = 0.45 } = {}) {
  const ctx = getCtx()
  // Browsers may suspend the context after inactivity — resume silently
  if (ctx.state === 'suspended') ctx.resume()

  const osc  = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.type            = type
  osc.frequency.value = frequencyHz

  const now     = ctx.currentTime
  const fadeSec = fadeMs / 1000
  const durSec  = durationMs / 1000

  // Fade in
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(volume, now + fadeSec)

  // Hold
  gain.gain.setValueAtTime(volume, Math.max(now + fadeSec, now + durSec - fadeSec))

  // Fade out
  gain.gain.linearRampToValueAtTime(0, now + durSec)

  osc.start(now)
  osc.stop(now + durSec)

  // Record wall-clock start time for reaction-time measurement
  const startTime = performance.now()

  function stop() {
    try {
      const t = ctx.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setValueAtTime(gain.gain.value, t)
      gain.gain.linearRampToValueAtTime(0, t + fadeSec)
      osc.stop(t + fadeSec)
    } catch {
      // Oscillator already stopped — safe to ignore
    }
  }

  return { startTime, stop }
}
