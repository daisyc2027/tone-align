/**
 * trainingService — training results stored in localStorage.
 *
 * All game results are persisted locally. The training dashboard reads
 * from this store to build real progress data — no mock data.
 *
 * TODO: replace localStorage with real backend calls:
 *   POST /api/training/result
 *   GET  /api/training/history/{userId}
 */

const STORAGE_KEY = 'tonealign_training_results'

function loadResults() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
  } catch { return [] }
}

function persistResults(results) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(results)) } catch {}
}

// ── Save a completed game ──────────────────────────────────────────────

export async function saveTrainingResult(sessionId, userId, gameType, gameStats, stressStateSummary = null) {
  const result = {
    id:                       Date.now(),
    session_id:               sessionId,
    user_id:                  userId,
    game_type:                gameType,
    score:                    gameStats.score,
    streak:                   gameStats.bestStreak,
    accuracy:                 gameStats.accuracy ?? 0,
    average_reaction_time_ms: gameStats.avgHitRT ?? gameStats.avgResponseTime ?? null,
    difficulty_reached:       gameStats.difficultyReached,
    rounds_completed:         gameStats.roundsCompleted,
    stress_state_summary:     stressStateSummary,
    created_at:               new Date().toISOString(),
  }

  const results = loadResults()
  results.push(result)
  persistResults(results)

  return result
}

// ── Fetch training history ─────────────────────────────────────────────

export async function getTrainingHistory(userId) {
  return loadResults()
    .filter(r => !userId || r.user_id === userId)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
}

// ── Training progress (built from real results) ────────────────────────

export async function getTrainingProgress(userId, profile = null) {
  const all = loadResults().filter(r => !userId || r.user_id === userId)

  // Per-mode stats
  function modeStats(type) {
    const games = all.filter(r => r.game_type === type)
    if (games.length === 0) return { currentLevel: null, bestLevel: null, lastScore: null, lastPlayedAt: null, totalPlays: 0 }
    const latest = games[games.length - 1]
    const bestLevel = Math.max(...games.map(g => g.difficulty_reached ?? 1))
    return {
      currentLevel:  latest.difficulty_reached ?? 1,
      bestLevel,
      lastScore:     latest.score,
      lastPlayedAt:  latest.created_at,
      totalPlays:    games.length,
    }
  }

  // Streak calculation
  const dates = [...new Set(all.map(r => r.created_at.slice(0, 10)))].sort()
  let dailyStreak = 0
  let bestStreak = 0
  if (dates.length > 0) {
    let streak = 1
    for (let i = dates.length - 1; i > 0; i--) {
      const diff = (new Date(dates[i]) - new Date(dates[i - 1])) / 86400000
      if (diff === 1) streak++
      else break
    }
    dailyStreak = streak
    // Best streak
    let s = 1
    for (let i = 1; i < dates.length; i++) {
      const diff = (new Date(dates[i]) - new Date(dates[i - 1])) / 86400000
      if (diff === 1) s++
      else s = 1
      if (s > bestStreak) bestStreak = s
    }
    if (dailyStreak > bestStreak) bestStreak = dailyStreak
  }

  // Weekly activity (last 7 days)
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const weeklyActivity = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const dateStr = d.toISOString().slice(0, 10)
    const dayGames = all.filter(r => r.created_at.slice(0, 10) === dateStr)
    weeklyActivity.push({
      day: dayNames[d.getDay()],
      sessions: dayGames.length,
      totalScore: dayGames.reduce((sum, g) => sum + (g.score ?? 0), 0),
    })
  }

  // Accuracy trend (last 7 games)
  const last7 = all.slice(-7)
  const accuracyTrend = last7.map((g, i) => ({
    session: i + 1,
    accuracy: g.accuracy ?? 0,
  }))

  // Reaction time trend (last 7 reaction games)
  const reactionGames = all.filter(r => r.game_type === 'reaction_time').slice(-7)
  const reactionTimeTrend = reactionGames.map((g, i) => ({
    session: i + 1,
    rtMs: g.average_reaction_time_ms ?? 0,
  }))

  // Badges (earned based on real data)
  const freq = profile?.tinnitusFrequencyHz ?? 8000
  const maxLevel = Math.max(0, ...all.map(g => g.difficulty_reached ?? 0))
  const maxAccuracy = Math.max(0, ...all.map(g => g.accuracy ?? 0))

  const badges = [
    { id: 'first_session', label: 'First Steps', description: 'Completed your first training session', icon: '🎯',
      earned: all.length >= 1, earnedAt: all[0]?.created_at?.slice(0, 10) },
    { id: 'streak_3', label: '3-Day Streak', description: 'Trained 3 days in a row', icon: '🔥',
      earned: bestStreak >= 3 },
    { id: 'streak_7', label: 'Week Warrior', description: 'Trained 7 days in a row', icon: '⚡',
      earned: bestStreak >= 7 },
    { id: 'level_3', label: 'Level 3 Reached', description: `Reached level 3 training near ${(freq/1000).toFixed(0)} kHz`, icon: '🏆',
      earned: maxLevel >= 3 },
    { id: 'accuracy_90', label: 'Sharp Ears', description: '90%+ accuracy in a single session', icon: '👂',
      earned: maxAccuracy >= 90 },
    { id: 'sessions_10', label: 'Dedicated', description: 'Completed 10 training sessions', icon: '💪',
      earned: all.length >= 10 },
    { id: 'sessions_25', label: 'Committed', description: 'Completed 25 training sessions', icon: '🌟',
      earned: all.length >= 25 },
    { id: 'personal_best', label: 'Personal Best', description: 'Beat your own high score', icon: '🎖️',
      earned: all.length >= 2 && all[all.length - 1]?.score > Math.max(...all.slice(0, -1).map(g => g.score ?? 0)) },
  ]

  return {
    userId,
    dailyStreak,
    bestStreak,
    totalSessionsCompleted: all.length,
    lastPlayedAt: all.length > 0 ? all[all.length - 1].created_at : null,
    modes: {
      frequency: modeStats('frequency_discrimination'),
      reaction:  modeStats('reaction_time'),
      memory:    modeStats('tone_memory'),
    },
    badges,
    weeklyActivity,
    accuracyTrend,
    reactionTimeTrend,
  }
}

// ── Legacy ──────────────────────────────────────────────────────────────

export async function startTraining(userId) {
  return { trainingSessionId: `train_${Date.now()}`, status: 'active', userId }
}

export async function submitAnswer(trainingSessionId, answer) {
  const isCorrect = Math.random() > 0.35
  return { trainingSessionId, answer, correct: isCorrect, xpDelta: isCorrect ? 30 : 0 }
}

export async function getTrainingSession(trainingSessionId) {
  return { trainingSessionId, status: 'active' }
}
