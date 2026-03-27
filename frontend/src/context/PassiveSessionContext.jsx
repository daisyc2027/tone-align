/**
 * PassiveSessionContext — global audio session state that persists across
 * route changes.
 *
 * The audio <audio> elements and session timer live here, not inside the
 * PassiveRelief page. This means:
 *   - Audio keeps playing when the user navigates to Training, Profile, etc.
 *   - The session timer keeps counting
 *   - A mini "Now Playing" bar shows on every page while a session is active
 *   - The session only ends when the user explicitly clicks Stop
 *
 * PassiveRelief.jsx reads from this context and renders the full controls.
 * AppLayout.jsx renders the persistent AudioPlayer + mini bar.
 */

import { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react'
import { buildPassiveModeState, generateTrack, generateCalmingTrack } from '../services/generationService.js'
import { startSession, endSession } from '../services/sessionService.js'
import { updateAdaptation } from '../services/adaptationService.js'

const Ctx = createContext(null)

export function PassiveSessionProvider({ children }) {
  const [sessionStatus, setSessionStatus] = useState('idle')
  const [passiveState, setPassiveState]   = useState(null)
  const [elapsedSec, setElapsedSec]       = useState(0)
  const [generating, setGenerating]       = useState(false)
  const [genError, setGenError]           = useState(null)

  const playerRef   = useRef(null)
  const fetchingRef = useRef(false)
  const profileRef  = useRef(null)

  // ── Session timer (runs globally, not tied to page mount) ───────────
  useEffect(() => {
    if (sessionStatus !== 'active') return
    const id = setInterval(() => setElapsedSec(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [sessionStatus])

  // ── Track generation ────────────────────────────────────────────────
  const makeTrack = useCallback(async () => {
    const state   = passiveState
    const profile = profileRef.current
    if (!state || !profile) return null
    return generateTrack({
      mood:       state.mood,
      instrument: state.instrument,
      bpm:        state.bpm,
      tinnitusHz: profile.tinnitusFrequencyHz,
      durationS:  30,
    })
  }, [passiveState])

  const prefetchNext = useCallback(async () => {
    if (fetchingRef.current || sessionStatus !== 'active') return
    fetchingRef.current = true
    try {
      const track = await makeTrack()
      if (track) playerRef.current?.enqueue(track.url)
    } catch (e) {
      console.warn('Pre-fetch failed:', e.message)
    } finally {
      fetchingRef.current = false
    }
  }, [makeTrack, sessionStatus])

  // ── Session controls ────────────────────────────────────────────────
  const handleStart = useCallback(async (profile) => {
    profileRef.current = profile
    const state = buildPassiveModeState(profile)
    setPassiveState(state)
    await startSession({
      mode: 'passive',
      userId: profile.userId,
      tinnitusFrequencyHz: profile.tinnitusFrequencyHz,
    })
    setSessionStatus('active')
    setElapsedSec(0)
    setGenError(null)
    setGenerating(true)
    try {
      const track = await generateTrack({
        mood: state.mood, instrument: state.instrument,
        bpm: state.bpm, tinnitusHz: profile.tinnitusFrequencyHz, durationS: 30,
      })
      if (track) playerRef.current?.startTrack(track.url)
      // Start pre-fetching the next track immediately
      fetchingRef.current = false
    } catch (err) {
      setGenError(err.message)
    } finally {
      setGenerating(false)
    }
  }, [])

  const handleEnd = useCallback(async () => {
    playerRef.current?.stop()
    await endSession('sess_active')
    setSessionStatus('idle')
    setElapsedSec(0)
  }, [])

  const handlePause = useCallback(() => {
    setSessionStatus('paused')
  }, [])

  const handleStressSpike = useCallback(async () => {
    const profile = profileRef.current
    if (!profile) return
    const result = await updateAdaptation('sess_active', { currentGsr: 0.72 }, profile)
    setPassiveState(p => p ? { ...p, adaptiveState: result.newAdaptiveState } : p)
    setGenerating(true)
    try {
      const track = await generateCalmingTrack({
        tinnitusHz: profile.tinnitusFrequencyHz,
        durationS: 30,
      })
      playerRef.current?.crossfadeTo(track.url, 'calming')
    } catch (e) {
      console.warn('Calming generation failed:', e.message)
    } finally {
      setGenerating(false)
    }
  }, [])

  const handleTrackEnding = useCallback(() => {
    prefetchNext()
  }, [prefetchNext])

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
    handleTrackEnding, prefetchNext, initState,
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePassiveSession() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('usePassiveSession must be inside <PassiveSessionProvider>')
  return ctx
}
