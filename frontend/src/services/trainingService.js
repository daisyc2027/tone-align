/**
 * trainingService — training results, history, progress, and badges.
 *
 * All functions are async and return mock data for now.
 * TODO comments show the real backend call to drop in for each function.
 *
 * Backend endpoints (from FRONTEND_INTEGRATION.md):
 *   POST /api/training/result           — save one completed game
 *   GET  /api/training/history/{userId} — fetch all results for a user
 *
 * The progress / streak / badge aggregations and stress_state_summary do not
 * yet have dedicated backend endpoints; they will be derived or added later.
 */

import { mockTrainingProgress } from '../mock/trainingProgress.js'

// ── Save a completed game ──────────────────────────────────────────────────

/**
 * saveTrainingResult — persist the result of one completed game session.
 *
 * @param {string|null} sessionId        — session_id from startSession(), or null
 * @param {string}      userId           — user_id of the player
 * @param {string}      gameType         — 'frequency_discrimination' | 'reaction_time' | 'tone_memory'
 * @param {object}      gameStats        — stats from the game hook at summary phase
 * @param {object|null} stressStateSummary — { predominant, rounds } from the hook (optional)
 *
 * TODO: replace mock return with:
 *   import { apiFetch } from '../lib/api.js'
 *   return apiFetch('/api/training/result', {
 *     method: 'POST',
 *     body: JSON.stringify({
 *       session_id:               sessionId ?? null,
 *       user_id:                  userId,
 *       game_type:                gameType,
 *       score:                    gameStats.score,
 *       streak:                   gameStats.bestStreak,
 *       accuracy:                 gameStats.accuracy   ?? 0,
 *       average_reaction_time_ms: gameStats.avgHitRT   ?? gameStats.avgResponseTime ?? null,
 *       difficulty_reached:       gameStats.difficultyReached,
 *       rounds_completed:         gameStats.roundsCompleted,
 *       // stress_state_summary to be added as a backend field in a future sprint
 *     }),
 *   })
 */
export async function saveTrainingResult(sessionId, userId, gameType, gameStats, stressStateSummary = null) {
  // TODO: POST /api/training/result
  // TODO: include stress_state_summary once backend field is added
  return {
    id:                       Math.floor(Math.random() * 9000) + 1000,
    session_id:               sessionId,
    user_id:                  userId,
    game_type:                gameType,
    score:                    gameStats.score,
    streak:                   gameStats.bestStreak,
    accuracy:                 gameStats.accuracy   ?? 0,
    average_reaction_time_ms: gameStats.avgHitRT   ?? gameStats.avgResponseTime ?? null,
    difficulty_reached:       gameStats.difficultyReached,
    rounds_completed:         gameStats.roundsCompleted,
    stress_state_summary:     stressStateSummary,  // TODO: persist to backend when field exists
    created_at:               new Date().toISOString(),
  }
}

// ── Fetch training history ─────────────────────────────────────────────────

/**
 * getTrainingHistory — all saved results for a user, newest-first.
 *
 * TODO: replace with:
 *   import { apiFetch } from '../lib/api.js'
 *   return apiFetch(`/api/training/history/${userId}`)
 */
export async function getTrainingHistory(userId) {
  // TODO: GET /api/training/history/{userId}
  return []
}

// ── Training progress (streak, per-mode stats, badges) ────────────────────

/**
 * getTrainingProgress — aggregated training progress for the dashboard.
 *
 * TODO: once the backend exposes a progress/streak endpoint, call it here.
 *   import { apiFetch } from '../lib/api.js'
 *   return apiFetch(`/api/training/progress/${userId}`)
 */
export async function getTrainingProgress(userId) {
  // TODO: GET /api/training/progress/{userId} (endpoint not yet implemented)
  return { ...mockTrainingProgress, userId }
}

// ── Legacy mock methods (kept for backwards compatibility) ─────────────────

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
