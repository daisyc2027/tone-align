// Mock passive relief mode state — replace with POST /api/generation/generate + /api/adaptation/update response shapes
export const mockPassiveModeState = {
  generationId: 'gen_0182',
  mood: 'calm',
  bpm: 65,
  instrument: 'piano',
  notchApplied: true,
  blockedBandHz: [7500, 8500],
  adaptiveState: {
    stressLevel: 'moderate',   // 'low' | 'moderate' | 'high'
    baselineGsr: 0.38,
    currentGsr: 0.44,
    predictedReliefScore: 0.71,  // 0–1
    lastAdaptedAt: '2026-03-26T09:18:00Z',
  },
  availableMoods: ['calm', 'focused', 'energized', 'dreamy'],
  availableInstruments: ['piano', 'strings', 'ambient-pad', 'guitar', 'bells'],
  bpmRange: { min: 50, max: 90 },
}
