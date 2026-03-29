/**
 * sessionService — wraps POST /api/session/start|end, GET /api/session/:id, GET /api/session/history/:userId
 *
 * TODO: Replace mock returns with real fetch/axios calls.
 */

import { mockSessionHistory } from '../mock/sessionState.js'
import { mockSessionSummary, buildWeeklySummary } from '../mock/sessionSummary.js'

// POST /api/session/start
export async function startSession(payload) {
  // TODO: return fetch('/api/session/start', { method: 'POST', body: JSON.stringify(payload) }).then(r => r.json())
  const freq = payload?.tinnitusFrequencyHz ?? 8000
  return {
    sessionId: `sess_${Date.now()}`,
    userId: payload?.userId,
    status: 'active',
    startedAt: new Date().toISOString(),
    mode: payload?.mode ?? 'passive',
    blockedBandHz: [freq - 500, freq + 500],
  }
}

// POST /api/session/end
export async function endSession(sessionId) {
  // TODO: return fetch('/api/session/end', { method: 'POST', body: JSON.stringify({ sessionId }) }).then(r => r.json())
  return { ...mockSessionSummary, sessionId, endedAt: new Date().toISOString() }
}

// GET /api/session/:sessionId
export async function getSession(sessionId) {
  // TODO: return fetch(`/api/session/${sessionId}`).then(r => r.json())
  return { ...mockSessionSummary, sessionId }
}

// GET /api/session/history/:userId
export async function getSessionHistory(userId) {
  // TODO: return fetch(`/api/session/history/${userId}`).then(r => r.json())
  return mockSessionHistory
}

// Convenience: weekly summary for charts (aggregated by backend in future)
export async function getWeeklySummary(userId) {
  // TODO: return fetch(`/api/session/weekly/${userId}`).then(r => r.json())
  return buildWeeklySummary()
}
