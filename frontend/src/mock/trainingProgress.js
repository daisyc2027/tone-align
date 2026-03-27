/**
 * trainingProgress.js — mock training progress for the dashboard.
 *
 * TODO: replace with real data from:
 *   GET /api/training/history/{user_id}  — raw results
 *   Streak / badge state to be added as a dedicated backend endpoint
 *   when the reward system is implemented server-side.
 */

export const mockTrainingProgress = {
  userId: 'usr_001',

  // ── Streak & totals ────────────────────────────────────────────────────────
  dailyStreak:            5,
  bestStreak:            12,
  totalSessionsCompleted: 23,
  lastPlayedAt:          '2026-03-26T20:00:00Z',

  // ── Per-mode progress ──────────────────────────────────────────────────────
  // TODO: derive these from GET /api/training/history/{user_id} grouped by game_type
  modes: {
    frequency: {
      currentLevel:  3,
      bestLevel:     3,
      lastScore:   320,
      lastPlayedAt: '2026-03-26T20:00:00Z',
      totalPlays:   10,
    },
    reaction: {
      currentLevel:  2,
      bestLevel:     2,
      lastScore:   180,
      lastPlayedAt: '2026-03-25T18:30:00Z',
      totalPlays:    7,
    },
    memory: {
      currentLevel:  2,
      bestLevel:     2,
      lastScore:   140,
      lastPlayedAt: '2026-03-24T17:00:00Z',
      totalPlays:    6,
    },
  },

  // ── Badges ─────────────────────────────────────────────────────────────────
  // TODO: fetch from GET /api/badges/{user_id} once reward system is built
  badges: [
    {
      id: 'first_session',
      label: 'First Steps',
      description: 'Completed your first training session',
      icon: '🎯',
      earned: true,
      earnedAt: '2026-03-20',
    },
    {
      id: 'streak_3',
      label: '3-Day Streak',
      description: 'Trained 3 days in a row',
      icon: '🔥',
      earned: true,
      earnedAt: '2026-03-22',
    },
    {
      id: 'streak_7',
      label: 'Week Warrior',
      description: 'Trained 7 days in a row',
      icon: '⚡',
      earned: false,
    },
    {
      id: 'level_3',
      label: 'Level 3 Reached',
      description: 'Reached level 3 in any game mode',
      icon: '🏆',
      earned: true,
      earnedAt: '2026-03-25',
    },
    {
      id: 'accuracy_90',
      label: 'Sharp Ears',
      description: '90 %+ accuracy in a single session',
      icon: '👂',
      earned: false,
    },
    {
      id: 'sessions_10',
      label: 'Dedicated',
      description: 'Completed 10 training sessions',
      icon: '💪',
      earned: true,
      earnedAt: '2026-03-26',
    },
    {
      id: 'sessions_25',
      label: 'Committed',
      description: 'Completed 25 training sessions',
      icon: '🌟',
      earned: false,
    },
    {
      id: 'personal_best',
      label: 'Personal Best',
      description: 'Beat your own high score',
      icon: '🎖️',
      earned: false,
    },
  ],

  // ── 7-day activity (for bar chart) ─────────────────────────────────────────
  // TODO: derive from GET /api/session/history/{user_id} filtered to last 7 days
  weeklyActivity: [
    { day: 'Mon', sessions: 1, totalScore:  220 },
    { day: 'Tue', sessions: 2, totalScore:  480 },
    { day: 'Wed', sessions: 1, totalScore:  280 },
    { day: 'Thu', sessions: 0, totalScore:    0 },
    { day: 'Fri', sessions: 2, totalScore:  560 },
    { day: 'Sat', sessions: 1, totalScore:  320 },
    { day: 'Sun', sessions: 1, totalScore:  350 },
  ],

  // ── Accuracy trend — last 7 sessions (line chart) ─────────────────────────
  // TODO: derive from GET /api/training/history/{user_id}, last 7 results
  accuracyTrend: [
    { session: 1, accuracy: 65 },
    { session: 2, accuracy: 70 },
    { session: 3, accuracy: 68 },
    { session: 4, accuracy: 72 },
    { session: 5, accuracy: 75 },
    { session: 6, accuracy: 78 },
    { session: 7, accuracy: 80 },
  ],

  // ── Reaction time trend — last 7 sessions (line chart) ────────────────────
  // TODO: derive from GET /api/training/history/{user_id}, average_reaction_time_ms
  reactionTimeTrend: [
    { session: 1, rtMs: 1240 },
    { session: 2, rtMs: 1180 },
    { session: 3, rtMs: 1150 },
    { session: 4, rtMs: 1090 },
    { session: 5, rtMs: 1020 },
    { session: 6, rtMs:  980 },
    { session: 7, rtMs:  940 },
  ],
}
