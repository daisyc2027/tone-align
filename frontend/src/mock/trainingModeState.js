// Mock training mode state — replace with POST /api/training/start + POST /api/training/answer response shapes
export const mockTrainingModeState = {
  trainingSessionId: 'train_044',
  userId: 'usr_001',
  status: 'active', // 'idle' | 'active' | 'completed'
  currentTrialIndex: 7,
  totalTrials: 20,
  correctAnswers: 5,
  incorrectAnswers: 2,
  difficultyLevel: 3,  // 1–5
  maxDifficulty: 5,
  xpEarned: 210,
  streakCount: 3,
  currentChallenge: {
    challengeId: 'ch_7',
    toneA: { frequencyHz: 7800, durationMs: 400 },
    toneB: { frequencyHz: 8200, durationMs: 400 },
    question: 'Which tone sounded higher in pitch?',
    options: ['Tone A', 'Tone B'],
  },
  badges: ['Starter', '3-Streak'],
  progressToNextLevel: 0.6, // 0–1
}
