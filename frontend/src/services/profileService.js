/**
 * profileService — wraps POST /api/profile, GET /api/profile/:userId, PUT /api/profile/:userId
 *
 * TODO: Replace mock returns with real fetch/axios calls to the backend.
 *       Response shapes are intentionally kept identical to the planned API contract.
 */

import { mockUserProfile } from '../mock/userProfile.js'

// GET /api/profile/:userId
export async function getProfile(userId) {
  // TODO: return fetch(`/api/profile/${userId}`).then(r => r.json())
  return { ...mockUserProfile, userId }
}

// POST /api/profile
export async function createProfile(data) {
  // TODO: return fetch('/api/profile', { method: 'POST', body: JSON.stringify(data) }).then(r => r.json())
  return { ...mockUserProfile, ...data, userId: 'usr_new' }
}

// PUT /api/profile/:userId
export async function updateProfile(userId, data) {
  // TODO: return fetch(`/api/profile/${userId}`, { method: 'PUT', body: JSON.stringify(data) }).then(r => r.json())
  return { ...mockUserProfile, ...data, userId, updatedAt: new Date().toISOString() }
}
