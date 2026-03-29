import { Play, Pause, Volume2, Loader, SkipForward } from 'lucide-react'
import { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react'

const CROSSFADE_S   = 3   // seconds of crossfade between tracks
const DISPLAY_DURATION = 120 // show "2:00" as total track length

/**
 * AudioPlayer — continuous playback with crossfading and queue.
 *
 * Uses Web Audio API: two <audio> elements (A/B) with GainNodes for smooth crossfade.
 * Parent controls the queue via ref:
 *   playerRef.current.enqueue(blobUrl)     — add a track to the queue
 *   playerRef.current.crossfadeTo(blobUrl) — interrupt with a new track (GSR spike)
 *   playerRef.current.stop()               — stop all playback
 */
const AudioPlayer = forwardRef(function AudioPlayer(
  { mood = 'calm', bpm = 65, instrument = 'piano', loading = false, onTrackEnding },
  ref,
) {
  const ctxRef      = useRef(null)    // AudioContext
  const sourceARef  = useRef(null)    // MediaElementAudioSourceNode A
  const sourceBRef  = useRef(null)    // MediaElementAudioSourceNode B
  const gainARef    = useRef(null)    // GainNode A
  const gainBRef    = useRef(null)    // GainNode B
  const audioARef   = useRef(null)    // <audio> A
  const audioBRef   = useRef(null)    // <audio> B
  const activeRef   = useRef('A')     // which source is currently playing
  const queueRef    = useRef([])      // queued blob URLs
  const timerRef    = useRef(null)    // pre-fetch timer

  const [playing, setPlaying]       = useState(false)
  const [volume, setVolume]         = useState(70)
  const [progress, setProgress]     = useState(0)   // 0–1 over DISPLAY_DURATION
  const [elapsedSec, setElapsedSec] = useState(0)
  const [queueLen, setQueueLen]     = useState(0)
  const [trackLabel, setTrackLabel] = useState(null)
  const tickRef = useRef(null)

  // ── Init AudioContext lazily (must be after user gesture) ──────────
  const ensureCtx = useCallback(() => {
    if (ctxRef.current) return
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    ctxRef.current = ctx

    const gainA = ctx.createGain()
    const gainB = ctx.createGain()
    gainA.connect(ctx.destination)
    gainB.connect(ctx.destination)
    gainARef.current = gainA
    gainBRef.current = gainB

    const srcA = ctx.createMediaElementSource(audioARef.current)
    const srcB = ctx.createMediaElementSource(audioBRef.current)
    srcA.connect(gainA)
    srcB.connect(gainB)
    sourceARef.current = srcA
    sourceBRef.current = srcB

    gainA.gain.value = 1
    gainB.gain.value = 0
  }, [])

  // ── Continuous display timer (fake 2:00 progress) ──────────────────
  useEffect(() => {
    if (playing) {
      tickRef.current = setInterval(() => {
        setElapsedSec(s => {
          const next = s + 0.25
          if (next >= DISPLAY_DURATION) {
            // Loop: reset to 0 for next "track"
            setProgress(0)
            return 0
          }
          setProgress(next / DISPLAY_DURATION)
          return next
        })
      }, 250)
    } else {
      clearInterval(tickRef.current)
    }
    return () => clearInterval(tickRef.current)
  }, [playing])

  // ── Volume sync ───────────────────────────────────────────────────
  useEffect(() => {
    const v = volume / 100
    if (audioARef.current) audioARef.current.volume = v
    if (audioBRef.current) audioBRef.current.volume = v
  }, [volume])

  // ── Core: crossfade from active source to the other ───────────────
  const crossfade = useCallback((url, label = null) => {
    ensureCtx()
    const ctx     = ctxRef.current
    if (ctx.state === 'suspended') ctx.resume()
    const isA     = activeRef.current === 'A'
    const fadeOut  = isA ? gainARef.current : gainBRef.current
    const fadeIn   = isA ? gainBRef.current : gainARef.current
    const incoming = isA ? audioBRef.current : audioARef.current
    const outgoing = isA ? audioARef.current : audioBRef.current

    // Load new track into the inactive source
    incoming.src = url
    incoming.load()

    const now = ctx.currentTime
    // Fade out current
    fadeOut.gain.cancelScheduledValues(now)
    fadeOut.gain.setValueAtTime(fadeOut.gain.value, now)
    fadeOut.gain.linearRampToValueAtTime(0, now + CROSSFADE_S)
    // Fade in new
    fadeIn.gain.cancelScheduledValues(now)
    fadeIn.gain.setValueAtTime(0, now)
    fadeIn.gain.linearRampToValueAtTime(1, now + CROSSFADE_S)

    incoming.play().catch(() => {})
    setTimeout(() => { outgoing.pause(); outgoing.currentTime = 0 }, CROSSFADE_S * 1000)

    activeRef.current = isA ? 'B' : 'A'
    setPlaying(true)
    setTrackLabel(label)
  }, [ensureCtx])

  // ── Enqueue a track ───────────────────────────────────────────────
  const enqueue = useCallback((url) => {
    queueRef.current.push(url)
    setQueueLen(queueRef.current.length)
  }, [])

  // ── Play next from queue ──────────────────────────────────────────
  const playNext = useCallback(() => {
    if (queueRef.current.length === 0) return
    const url = queueRef.current.shift()
    setQueueLen(queueRef.current.length)
    crossfade(url)
  }, [crossfade])

  // ── Start first track (no crossfade) ──────────────────────────────
  const startTrack = useCallback((url) => {
    ensureCtx()
    if (ctxRef.current.state === 'suspended') ctxRef.current.resume()
    const el = audioARef.current
    el.src = url
    el.load()
    gainARef.current.gain.value = 1
    gainBRef.current.gain.value = 0
    activeRef.current = 'A'
    setElapsedSec(0)
    setProgress(0)
    el.play().then(() => setPlaying(true)).catch(() => {})
    setTrackLabel(null)
  }, [ensureCtx])

  // ── Stop ──────────────────────────────────────────────────────────
  const stop = useCallback(() => {
    audioARef.current?.pause()
    audioBRef.current?.pause()
    setPlaying(false)
    setProgress(0)
    clearTimeout(timerRef.current)
  }, [])

  // ── Expose API to parent via ref ──────────────────────────────────
  useImperativeHandle(ref, () => ({
    enqueue,
    crossfadeTo: (url, label) => crossfade(url, label),
    startTrack,
    playNext,
    stop,
    isPlaying: () => playing,
  }), [enqueue, crossfade, startTrack, playNext, playing])

  // ── Trigger pre-fetch when real audio track nears end ─────────────
  function handleTimeUpdate(e) {
    const el = e.target
    if (!el.duration) return
    const remaining = el.duration - el.currentTime
    if (remaining < 8 && remaining > 7.5) {
      onTrackEnding?.()
    }
  }

  function handleEnded() {
    if (queueRef.current.length > 0) {
      playNext()
    } else {
      // No more tracks queued — request more
      onTrackEnding?.()
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60)
    const s = Math.floor(sec % 60)
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  function togglePlay() {
    ensureCtx()
    const el = activeRef.current === 'A' ? audioARef.current : audioBRef.current
    if (!el.src) return
    if (playing) { el.pause(); setPlaying(false) }
    else         { el.play().then(() => setPlaying(true)).catch(() => {}) }
  }

  const barCount = 40
  return (
    <div className="card flex flex-col gap-4">
      {/* Two audio elements for crossfade (hidden). preload=auto avoids
          buffering stutter when playback starts. crossOrigin needed for
          AudioContext routing of static files. */}
      <audio ref={audioARef} preload="auto" onTimeUpdate={handleTimeUpdate} onEnded={handleEnded} />
      <audio ref={audioBRef} preload="auto" onTimeUpdate={handleTimeUpdate} onEnded={handleEnded} />

      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-300">
          Now Playing
          {trackLabel === 'calming' && (
            <span className="ml-2 text-xs text-emerald-400 font-normal">Calming mode</span>
          )}
        </p>
        <div className="flex items-center gap-2">
          {queueLen > 0 && (
            <span className="text-[10px] text-gray-600">{queueLen} queued</span>
          )}
          <span className="badge bg-brand-500/20 text-brand-300 capitalize">{mood}</span>
        </div>
      </div>

      {/* Waveform / progress bar */}
      <div className="h-12 bg-surface-700 rounded-xl flex items-center justify-around px-4 gap-0.5 relative overflow-hidden">
        {Array.from({ length: barCount }).map((_, i) => {
          const h      = 20 + Math.sin(i * 0.8) * 14 + ((i * 37) % 10)
          const filled = i / barCount < progress
          return (
            <div
              key={i}
              className="w-1 rounded-full transition-colors duration-150"
              style={{
                height:          `${h}%`,
                backgroundColor: loading   ? '#2f3a50'
                               : filled    ? (trackLabel === 'calming' ? '#34d399' : '#608bfa')
                               : playing   ? '#3d5296'
                               :             '#2f3a50',
              }}
            />
          )
        })}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-700/80 rounded-xl">
            <Loader className="w-5 h-5 text-brand-400 animate-spin" />
            <span className="ml-2 text-xs text-brand-400">Generating…</span>
          </div>
        )}
      </div>

      {/* Time display */}
      {playing && (
        <div className="flex items-center justify-between text-[11px] text-gray-500 px-1 -mt-1">
          <span>{formatTime(elapsedSec)}</span>
          <span>{formatTime(DISPLAY_DURATION)}</span>
        </div>
      )}

      <div className="flex items-center gap-4">
        <button
          onClick={togglePlay}
          disabled={loading}
          className="w-10 h-10 rounded-full bg-brand-500 hover:bg-brand-600 disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
        >
          {playing
            ? <Pause className="w-4 h-4 text-white" />
            : <Play  className="w-4 h-4 text-white ml-0.5" />}
        </button>

        {queueLen > 0 && (
          <button
            onClick={playNext}
            className="w-8 h-8 rounded-full bg-surface-600 hover:bg-surface-500 flex items-center justify-center transition-colors shrink-0"
            title="Skip to next"
          >
            <SkipForward className="w-3.5 h-3.5 text-gray-400" />
          </button>
        )}

        <div className="flex-1">
          <p className="text-xs text-gray-400 capitalize">{mood} · {instrument}</p>
          {false && (
            <p className="text-xs text-gray-600">unused</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Volume2 className="w-3.5 h-3.5 text-gray-500" />
          <input
            type="range" min={0} max={100}
            value={volume}
            onChange={e => setVolume(Number(e.target.value))}
            className="w-20 accent-brand-400"
          />
        </div>
      </div>
    </div>
  )
})

export default AudioPlayer
