// Mock active session state — replace with GET /api/session/:sessionId response shape
export const mockSessionState = {
  sessionId: 'sess_029',
  userId: 'usr_001',
  mode: 'passive',
  status: 'active', // 'idle' | 'active' | 'paused' | 'ended'
  startedAt: '2026-03-26T09:15:00Z',
  durationSeconds: 840,
  blockedBandHz: [7500, 8500],
  currentMood: 'calm',
  bpm: 65,
  instrument: 'piano',
}

// Mock session history list
export const mockSessionHistory = [
  {
    sessionId: 'sess_028',
    date: '2026-03-25',
    mode: 'passive',
    durationMinutes: 22,
    stressReductionPercent: 18,
  },
  {
    sessionId: 'sess_027',
    date: '2026-03-24',
    mode: 'training',
    durationMinutes: 10,
    accuracyPercent: 74,
  },
  {
    sessionId: 'sess_026',
    date: '2026-03-23',
    mode: 'passive',
    durationMinutes: 30,
    stressReductionPercent: 31,
  },
  {
    sessionId: 'sess_025',
    date: '2026-03-22',
    mode: 'training',
    durationMinutes: 12,
    accuracyPercent: 68,
  },
  {
    sessionId: 'sess_024',
    date: '2026-03-21',
    mode: 'passive',
    durationMinutes: 18,
    stressReductionPercent: 22,
  },
]
