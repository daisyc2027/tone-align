/**
 * Training progress — builds realistic data from the user's profile.
 * When real backend endpoints exist, this will be replaced by:
 *   GET /api/training/history/{user_id}
 *   GET /api/training/progress/{user_id}
 */

export function buildTrainingProgress(profile) {
  const userId = profile?.userId ?? 'usr_001'
  const name = profile?.name ?? 'User'
  const freq = profile?.tinnitusFrequencyHz ?? 8000

  return {
    userId,

    dailyStreak:            5,
    bestStreak:            12,
    totalSessionsCompleted: 23,
    lastPlayedAt:          '2026-03-28T20:00:00Z',

    modes: {
      frequency: {
        currentLevel:  3,
        bestLevel:     3,
        lastScore:   320,
        lastPlayedAt: '2026-03-28T20:00:00Z',
        totalPlays:   10,
      },
      reaction: {
        currentLevel:  2,
        bestLevel:     2,
        lastScore:   180,
        lastPlayedAt: '2026-03-27T18:30:00Z',
        totalPlays:    7,
      },
      memory: {
        currentLevel:  2,
        bestLevel:     2,
        lastScore:   140,
        lastPlayedAt: '2026-03-26T17:00:00Z',
        totalPlays:    6,
      },
    },

    badges: [
      { id: 'first_session', label: 'First Steps', description: 'Completed your first training session', icon: '🎯', earned: true, earnedAt: '2026-03-20' },
      { id: 'streak_3', label: '3-Day Streak', description: 'Trained 3 days in a row', icon: '🔥', earned: true, earnedAt: '2026-03-22' },
      { id: 'streak_7', label: 'Week Warrior', description: 'Trained 7 days in a row', icon: '⚡', earned: false },
      { id: 'level_3', label: 'Level 3 Reached', description: `Reached level 3 training near ${(freq/1000).toFixed(0)} kHz`, icon: '🏆', earned: true, earnedAt: '2026-03-25' },
      { id: 'accuracy_90', label: 'Sharp Ears', description: '90%+ accuracy in a single session', icon: '👂', earned: false },
      { id: 'sessions_10', label: 'Dedicated', description: 'Completed 10 training sessions', icon: '💪', earned: true, earnedAt: '2026-03-26' },
      { id: 'sessions_25', label: 'Committed', description: 'Completed 25 training sessions', icon: '🌟', earned: false },
      { id: 'personal_best', label: 'Personal Best', description: 'Beat your own high score', icon: '🎖️', earned: false },
    ],

    weeklyActivity: [
      { day: 'Mon', sessions: 1, totalScore: 220 },
      { day: 'Tue', sessions: 2, totalScore: 480 },
      { day: 'Wed', sessions: 1, totalScore: 280 },
      { day: 'Thu', sessions: 2, totalScore: 410 },
      { day: 'Fri', sessions: 2, totalScore: 560 },
      { day: 'Sat', sessions: 1, totalScore: 320 },
      { day: 'Sun', sessions: 0, totalScore: 0 },
    ],

    accuracyTrend: [
      { session: 1, accuracy: 62 },
      { session: 2, accuracy: 67 },
      { session: 3, accuracy: 65 },
      { session: 4, accuracy: 72 },
      { session: 5, accuracy: 75 },
      { session: 6, accuracy: 78 },
      { session: 7, accuracy: 82 },
    ],

    reactionTimeTrend: [
      { session: 1, rtMs: 1240 },
      { session: 2, rtMs: 1180 },
      { session: 3, rtMs: 1100 },
      { session: 4, rtMs: 1050 },
      { session: 5, rtMs: 980 },
      { session: 6, rtMs: 920 },
      { session: 7, rtMs: 870 },
    ],
  }
}

// Legacy export
export const mockTrainingProgress = buildTrainingProgress(null)
