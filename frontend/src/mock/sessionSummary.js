/**
 * Session summary data — derives from the user's profile when possible.
 * buildSessionSummary() creates a realistic summary using the user's
 * actual tinnitus frequency, baseline GSR, and heart rate from calibration.
 */

export function buildSessionSummary(profile) {
  const freq = profile?.tinnitusFrequencyHz ?? 8000
  const baseGsr = profile?.baselineGsr ?? 0.38
  return {
    sessionId: 'sess_028',
    userId: profile?.userId ?? 'usr_001',
    mode: 'passive',
    startedAt: '2026-03-28T20:10:00Z',
    endedAt: '2026-03-28T20:32:00Z',
    durationMinutes: 22,
    blockedBandHz: [freq - 500, freq + 500],
    stressReductionPercent: 18,
    avgGsrStart: parseFloat((baseGsr + 0.17).toFixed(2)),
    avgGsrEnd: parseFloat(baseGsr.toFixed(2)),
    mood: profile?.calmingStyle === 'jazz' ? 'focused' : 'calm',
    bpm: 65,
    instrument: profile?.calmingStyle === 'jazz' ? 'guitar' : 'piano',
    reliefScore: 0.68,
    notes: 'Session ended normally. Stress spike detected at minute 8 — adaptation applied. GSR returned to baseline by minute 15.',
  }
}

// Legacy export for backwards compat
export const mockSessionSummary = {
  sessionId: 'sess_028',
  userId: 'usr_001',
  mode: 'passive',
  startedAt: '2026-03-28T20:10:00Z',
  endedAt: '2026-03-28T20:32:00Z',
  durationMinutes: 22,
  blockedBandHz: null,
  stressReductionPercent: 18,
  avgGsrStart: 0.55,
  avgGsrEnd: 0.38,
  mood: 'calm',
  bpm: 65,
  instrument: 'piano',
  reliefScore: 0.68,
  notes: 'Session ended normally. Stress spike detected at minute 8 — adaptation applied.',
}

export function buildWeeklySummary() {
  return [
    { day: 'Mon', stressReduction: 12, minutes: 15 },
    { day: 'Tue', stressReduction: 22, minutes: 25 },
    { day: 'Wed', stressReduction: 24, minutes: 30 },
    { day: 'Thu', stressReduction: 18, minutes: 22 },
    { day: 'Fri', stressReduction: 31, minutes: 18 },
    { day: 'Sat', stressReduction: 15, minutes: 20 },
    { day: 'Sun', stressReduction: 0,  minutes: 0 },
  ]
}
