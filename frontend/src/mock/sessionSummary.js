// Mock session summary — replace with GET /api/session/:sessionId response shape (ended session)
// blockedBandHz is overridden at runtime by SessionSummary.jsx using profile data
export const mockSessionSummary = {
  sessionId: 'sess_028',
  userId: 'usr_001',
  mode: 'passive',
  startedAt: '2026-03-25T20:10:00Z',
  endedAt: '2026-03-25T20:32:00Z',
  durationMinutes: 22,
  blockedBandHz: null, // filled from profile.tinnitusFrequencyHz at render time
  stressReductionPercent: 18,
  avgGsrStart: 0.55,
  avgGsrEnd: 0.38,
  mood: 'calm',
  bpm: 65,
  instrument: 'piano',
  reliefScore: 0.68,
  notes: 'Session ended normally. Stress spike detected at minute 8 — adaptation applied.',
}

// Mock weekly summary for history chart
export const mockWeeklySummary = [
  { day: 'Mon', stressReduction: 12, minutes: 15 },
  { day: 'Tue', stressReduction: 0,  minutes: 0 },
  { day: 'Wed', stressReduction: 24, minutes: 30 },
  { day: 'Thu', stressReduction: 18, minutes: 22 },
  { day: 'Fri', stressReduction: 31, minutes: 18 },
  { day: 'Sat', stressReduction: 9,  minutes: 10 },
  { day: 'Sun', stressReduction: 0,  minutes: 0 },
]
