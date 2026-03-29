/**
 * PassiveSessionContext — global audio session with instant-start playback.
 *
 * Playback pipeline:
 *
 *   User clicks Start
 *     │
 *     ├─ INSTANT: play pre-generated track from /audio/ (0ms delay)
 *     │
 *     └─ BACKGROUND: call GPU API to generate a fresh personalized track
 *          │          (~60s, runs while pre-gen track plays)
 *          │
 *          └─ When ready: enqueue for seamless crossfade
 *               │
 *               └─ Immediately start generating the NEXT track
 *                    (repeats — always one track generating ahead)
 *
 *   Stress spike detected
 *     │
 *     ├─ INSTANT: crossfade to pre-generated calming track (0ms delay)
 *     │
 *     └─ BACKGROUND: generate fresh calming track, enqueue when ready
 *
 * This eliminates the ~60s wait on session start and stress response.
 */

import { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react'
import {
  buildPassiveModeState,
  getPreGeneratedTrack,
  getPreGeneratedCalmingTrack,
  generateTrack,
  generateCalmingTrack,
} from '../services/generationService.js'
import { startSession, endSession } from '../services/sessionService.js'
import { updateAdaptation } from '../services/adaptationService.js'

const Ctx = createContext(null)

export function PassiveSessionProvider({ children }) {
  const [sessionStatus, setSessionStatus] = useState('idle')
  const [passiveState, setPassiveState]   = useState(null)
  const [elapsedSec, setElapsedSec]       = useState(0)
  const [generating, setGenerating]       = useState(false)
  const [genError, setGenError]           = useState(null)

  const playerRef    = useRef(null)
  const fetchingRef  = useRef(false)
  const profileRef   = useRef(null)
  const sessionRef   = useRef('idle')  // mirror of sessionStatus for callbacks

  // Keep sessionRef in sync so async callbacks see current value
  useEffect(() => { sessionRef.current = sessionStatus }, [sessionStatus])

  // ── Session timer ───────────────────────────────────────────────────
  useEffect(() => {
    if (sessionStatus !== 'active') return
    const id = setInterval(() => setElapsedSec(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [sessionStatus])

  // ── Background generation ──────────────────────────────────────────
  // Generates a fresh track via the GPU API and enqueues it.
  // Called while the current track is playing so the next one is ready
  // for seamless crossfade with zero gap.
  const generateInBackground = useCallback(async () => {
    if (fetchingRef.current || sessionRef.current !== 'active') return
    fetchingRef.current = true
    setGenerating(true)

    const profile = profileRef.current
    const state   = passiveState

    try {
      const track = await generateTrack({
        mood:       state?.mood ?? 'calm',
        instrument: state?.instrument ?? 'piano',
        tinnitusHz: profile?.tinnitusFrequencyHz ?? 4000,
        durationS:  30,
      })
      // Only enqueue if session is still active (user might have stopped)
      if (sessionRef.current === 'active' && track) {
        playerRef.current?.enqueue(track.url)
      }
    } catch (e) {
      console.warn('[BG Gen] Failed:', e.message)
    } finally {
      fetchingRef.current = false
      setGenerating(false)
    }
  }, [passiveState])

  // ── Called by AudioPlayer when current track is ~80% done ───────────
  // Triggers background generation for the next track.
  const handleTrackEnding = useCallback(() => {
    generateInBackground()
  }, [generateInBackground])

  // ── Start session ──────────────────────────────────────────────────
  const handleStart = useCallback(async (profile) => {
    profileRef.current = profile
    // Use the user's current mood/instrument selections if they've already
    // been set (via the UI selectors). Only build fresh defaults if this
    // is the very first time (passiveState is null).
    const state = passiveState ?? buildPassiveModeState(profile)
    if (!passiveState) setPassiveState(state)

    const { mood, instrument } = state

    await startSession({
      mode: 'passive',
      userId: profile.userId,
      tinnitusFrequencyHz: profile.tinnitusFrequencyHz,
    })
    setSessionStatus('active')
    setElapsedSec(0)
    setGenError(null)

    // 1. INSTANT: try to play a pre-generated track matching the user's selection
    const preGen = await getPreGeneratedTrack(mood, instrument)
    if (preGen) {
      playerRef.current?.startTrack(preGen.url)
    }

    // 2. BACKGROUND: generate a fresh personalized track while pre-gen plays.
    //    If no pre-gen was available, this becomes the first track (user sees
    //    the "Generating..." spinner until it's ready).
    if (!preGen) setGenerating(true)
    fetchingRef.current = false

    try {
      const fresh = await generateTrack({
        mood,
        instrument,
        tinnitusHz: profile.tinnitusFrequencyHz,
        durationS: 30,
      })
      if (sessionRef.current === 'active' && fresh) {
        if (preGen) {
          // Pre-gen is playing — enqueue the fresh track for crossfade
          playerRef.current?.enqueue(fresh.url)
        } else {
          // No pre-gen — this is the first track
          playerRef.current?.startTrack(fresh.url)
        }
      }
    } catch (err) {
      if (!preGen) setGenError(err.message)
      console.warn('[Start] Background generation failed:', err.message)
    } finally {
      setGenerating(false)
    }
  }, [passiveState])

  // ── Stop session ───────────────────────────────────────────────────
  const handleEnd = useCallback(async () => {
    playerRef.current?.stop()
    await endSession('sess_active')
    setSessionStatus('idle')
    setElapsedSec(0)
    fetchingRef.current = false
  }, [])

  // ── Pause session ──────────────────────────────────────────────────
  const handlePause = useCallback(() => {
    setSessionStatus('paused')
  }, [])

  // ── Stress spike response ──────────────────────────────────────────
  const handleStressSpike = useCallback(async () => {
    const profile = profileRef.current
    if (!profile) return

    const result = await updateAdaptation('sess_active', { currentGsr: 0.72 }, profile)
    setPassiveState(p => p ? { ...p, adaptiveState: result.newAdaptiveState } : p)

    // 1. INSTANT: crossfade to a pre-generated calming track
    const preCalm = await getPreGeneratedCalmingTrack()
    if (preCalm) {
      playerRef.current?.crossfadeTo(preCalm.url, 'calming')
    }

    // 2. BACKGROUND: generate a fresh calming track
    if (!preCalm) setGenerating(true)

    try {
      const fresh = await generateCalmingTrack({
        tinnitusHz: profile.tinnitusFrequencyHz,
        durationS: 30,
      })
      if (sessionRef.current === 'active' && fresh) {
        if (preCalm) {
          playerRef.current?.enqueue(fresh.url)
        } else {
          playerRef.current?.crossfadeTo(fresh.url, 'calming')
        }
      }
    } catch (e) {
      console.warn('[Stress] Calming generation failed:', e.message)
    } finally {
      setGenerating(false)
    }
  }, [])

  // ── Apply preference change (mood/instrument switch while paused) ──
  const applyPreferenceChange = useCallback(async (newMood, newInstrument, profile) => {
    profileRef.current = profile

    // Cancel any in-flight background generation
    fetchingRef.current = false

    // Immediately play pre-generated track for the new combo
    const preGen = await getPreGeneratedTrack(newMood, newInstrument)
    if (preGen) {
      playerRef.current?.startTrack(preGen.url)
    }

    // Resume session and start background generation for a fresh track
    setSessionStatus('active')
    setGenerating(true)
    fetchingRef.current = true
    try {
      const fresh = await generateTrack({
        mood: newMood,
        instrument: newInstrument,
        tinnitusHz: profile?.tinnitusFrequencyHz ?? 4000,
        durationS: 30,
      })
      if (sessionRef.current === 'active' && fresh) {
        playerRef.current?.enqueue(fresh.url)
      }
    } catch (e) {
      console.warn('[Pref Change] Background gen failed:', e.message)
    } finally {
      fetchingRef.current = false
      setGenerating(false)
    }
  }, [])

  // ── Init state from profile (called by PassiveRelief on mount) ─────
  const initState = useCallback((profile) => {
    profileRef.current = profile
    if (!passiveState) {
      setPassiveState(buildPassiveModeState(profile))
    }
  }, [passiveState])

  const value = {
    sessionStatus, passiveState, setPassiveState, elapsedSec,
    generating, genError, playerRef,
    handleStart, handleEnd, handlePause, handleStressSpike,
    handleTrackEnding, applyPreferenceChange, initState,
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePassiveSession() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('usePassiveSession must be inside <PassiveSessionProvider>')
  return ctx
}
