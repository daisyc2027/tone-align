# ToneAlign — Frontend ↔ Backend Integration Guide

## Running both services locally

```bash
# Terminal 1 — backend (port 8000)
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal 2 — frontend (port 5173)
cd frontend
npm run dev

# Optional: seed demo data into the DB
cd backend && python seed.py
```

Interactive API docs (Swagger): http://localhost:8000/docs

---

## Base URL & shared fetch helper

Add this file as **`frontend/src/lib/api.js`** and import it from every service.

```js
// frontend/src/lib/api.js

export const API_BASE = 'http://localhost:8000'

/**
 * Thin fetch wrapper.
 * - Automatically sets Content-Type: application/json
 * - Throws a descriptive Error on non-2xx responses
 * - Returns the parsed JSON body on success
 */
export async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })

  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new Error(detail?.detail ?? `API error ${res.status} on ${path}`)
  }

  // 204 No Content has no body
  if (res.status === 204) return null
  return res.json()
}
```

---

## ⚠️ Field-name mapping (camelCase ↔ snake_case)

The existing mock data uses camelCase; the backend uses snake_case.
When you replace mock calls with real ones you must translate field names.

| Mock / frontend key         | Backend API key               |
|-----------------------------|-------------------------------|
| `userId`                    | `user_id`                     |
| `name` / `displayName`      | `display_name`                |
| `ageGroup`                  | `age_group`                   |
| `tinnitusFrequencyHz`       | `tinnitus_frequency_hz`       |
| `nearestSupportedBand`      | `nearest_supported_band`      |
| `preferredMode`             | `preferred_mode`              |
| `calmingStyle`              | `calming_style`               |
| `notchDepthDb`              | `notch_depth_db`              |
| `sessionId`                 | `session_id`                  |
| `startedAt`                 | `start_time`                  |
| `endedAt`                   | `end_time`                    |
| `durationSeconds`           | `duration_seconds`            |
| `blockedBandHz` (array)     | `blocked_band_low_hz` + `blocked_band_high_hz` (two floats) |
| `predictedReliefScore`      | `predicted_relief_score`      |
| `averageGsr`                | `average_gsr`                 |
| `createdAt`                 | `created_at`                  |
| `updatedAt`                 | `updated_at`                  |
| `averageReactionTimeMs`     | `average_reaction_time_ms`    |
| `difficultyReached`         | `difficulty_reached`          |
| `roundsCompleted`           | `rounds_completed`            |

---

## Profile endpoints

### `POST /api/profile` — create profile

**Request body**
```json
{
  "user_id":                "usr_demo",
  "display_name":           "Alex Rivera",
  "age_group":              "18-24",
  "tinnitus_frequency_hz":  8000,
  "nearest_supported_band": "7.5–8.5 kHz",
  "preferred_mode":         "passive",
  "calming_style":          "nature-ambient",
  "notch_depth_db":         20
}
```

**Response (201)**
```json
{
  "id":                     1,
  "user_id":                "usr_demo",
  "display_name":           "Alex Rivera",
  "age_group":              "18-24",
  "tinnitus_frequency_hz":  8000.0,
  "nearest_supported_band": "7.5–8.5 kHz",
  "preferred_mode":         "passive",
  "calming_style":          "nature-ambient",
  "notch_depth_db":         20.0,
  "created_at":             "2026-03-26T10:00:00Z",
  "updated_at":             "2026-03-26T10:00:00Z"
}
```

Returns `409 Conflict` if `user_id` already exists.

**Fetch example**
```js
import { apiFetch } from '../lib/api.js'

export async function createProfile(data) {
  return apiFetch('/api/profile', {
    method: 'POST',
    body: JSON.stringify({
      user_id:                data.userId,
      display_name:           data.name,
      age_group:              data.ageGroup,
      tinnitus_frequency_hz:  data.tinnitusFrequencyHz,
      nearest_supported_band: data.nearestSupportedBand,
      preferred_mode:         data.preferredMode,
      calming_style:          data.calmingStyle,
      notch_depth_db:         data.notchDepthDb,
    }),
  })
}
```

---

### `GET /api/profile/{user_id}` — fetch profile

No request body.

**Response (200)**
Same shape as the create response above.
Returns `404` if not found.

**Fetch example**
```js
export async function getProfile(userId) {
  return apiFetch(`/api/profile/${userId}`)
}
```

---

### `PUT /api/profile/{user_id}` — update profile

Only include the fields you want to change (all fields are optional).

**Request body**
```json
{
  "tinnitus_frequency_hz": 7500,
  "preferred_mode":        "training"
}
```

**Response (200)** — full updated profile object (same shape as GET).
Returns `404` if not found.

**Fetch example**
```js
export async function updateProfile(userId, changes) {
  // Map only the keys the caller supplied (exclude nulls)
  const keyMap = {
    tinnitusFrequencyHz:  'tinnitus_frequency_hz',
    preferredMode:        'preferred_mode',
    calmingStyle:         'calming_style',
    notchDepthDb:         'notch_depth_db',
    nearestSupportedBand: 'nearest_supported_band',
    displayName:          'display_name',
    ageGroup:             'age_group',
  }
  const body = {}
  for (const [front, back] of Object.entries(keyMap)) {
    if (changes[front] !== undefined) body[back] = changes[front]
  }
  return apiFetch(`/api/profile/${userId}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
}
```

---

## Session endpoints

### `POST /api/session/start` — start a session

**Request body**
```json
{
  "user_id":              "usr_demo",
  "mode":                 "passive",
  "blocked_band_low_hz":  7500,
  "blocked_band_high_hz": 8500
}
```

`mode` must be `"passive"` or `"training"`.
`blocked_band_*` are optional — omit for training sessions.

**Response (201)**
```json
{
  "id":                     6,
  "session_id":             "sess_a3f9b2c10d4e",
  "user_id":                "usr_demo",
  "mode":                   "passive",
  "status":                 "active",
  "start_time":             "2026-03-26T10:15:00Z",
  "end_time":               null,
  "duration_seconds":       null,
  "blocked_band_low_hz":    7500.0,
  "blocked_band_high_hz":   8500.0,
  "predicted_relief_score": null,
  "average_gsr":            null,
  "notes":                  null
}
```

Store the returned `session_id` — you'll need it for `/session/end` and training results.

**Fetch example**
```js
export async function startSession({ userId, mode, blockedBandHz }) {
  return apiFetch('/api/session/start', {
    method: 'POST',
    body: JSON.stringify({
      user_id:               userId,
      mode,
      blocked_band_low_hz:   blockedBandHz?.[0] ?? null,
      blocked_band_high_hz:  blockedBandHz?.[1] ?? null,
    }),
  })
}
```

---

### `POST /api/session/end` — end a session

**Request body**
```json
{
  "session_id":             "sess_a3f9b2c10d4e",
  "average_gsr":            0.42,
  "predicted_relief_score": 0.71,
  "notes":                  "User reported mild relief."
}
```

All fields except `session_id` are optional.

**Response (200)** — full session object with `status: "completed"` and `duration_seconds` filled in.
Returns `404` if `session_id` not found.

**Fetch example**
```js
export async function endSession(sessionId, { averageGsr, predictedReliefScore, notes } = {}) {
  return apiFetch('/api/session/end', {
    method: 'POST',
    body: JSON.stringify({
      session_id:             sessionId,
      average_gsr:            averageGsr            ?? null,
      predicted_relief_score: predictedReliefScore  ?? null,
      notes:                  notes                 ?? null,
    }),
  })
}
```

---

### `GET /api/session/{session_id}` — fetch one session

No body. Returns `404` if not found.

```js
export async function getSession(sessionId) {
  return apiFetch(`/api/session/${sessionId}`)
}
```

---

### `GET /api/session/history/{user_id}` — session history

Returns an array sorted newest-first. Empty array `[]` if no sessions exist yet.

```js
export async function getSessionHistory(userId) {
  return apiFetch(`/api/session/history/${userId}`)
}
```

---

## Training endpoints

### `POST /api/training/result` — save a completed game

Call this when the player reaches the summary screen.

**Request body**
```json
{
  "session_id":               "sess_a3f9b2c10d4e",
  "user_id":                  "usr_demo",
  "game_type":                "frequency_discrimination",
  "score":                    420,
  "streak":                   5,
  "accuracy":                 80.0,
  "average_reaction_time_ms": 920.5,
  "difficulty_reached":       3,
  "rounds_completed":         15
}
```

`session_id` is optional — omit if you didn't call `/session/start` first.
`accuracy` is a percentage (0–100), not a fraction.

**Response (201)**
```json
{
  "id":                       4,
  "session_id":               "sess_a3f9b2c10d4e",
  "user_id":                  "usr_demo",
  "game_type":                "frequency_discrimination",
  "score":                    420,
  "streak":                   5,
  "accuracy":                 80.0,
  "average_reaction_time_ms": 920.5,
  "difficulty_reached":       3,
  "rounds_completed":         15,
  "created_at":               "2026-03-26T10:27:00Z"
}
```

**Fetch example**
```js
export async function saveTrainingResult(sessionId, userId, gameStats) {
  // gameStats is the stats object returned by useTrainingGame at session end
  return apiFetch('/api/training/result', {
    method: 'POST',
    body: JSON.stringify({
      session_id:               sessionId ?? null,
      user_id:                  userId,
      game_type:                'frequency_discrimination',
      score:                    gameStats.score,
      streak:                   gameStats.bestStreak,
      accuracy:                 gameStats.accuracy ?? 0,
      average_reaction_time_ms: gameStats.avgResponseTime ?? null,
      difficulty_reached:       gameStats.difficultyLevel,
      rounds_completed:         gameStats.roundsCompleted,
    }),
  })
}
```

---

### `GET /api/training/history/{user_id}` — training history

Returns an array sorted newest-first.

```js
export async function getTrainingHistory(userId) {
  return apiFetch(`/api/training/history/${userId}`)
}
```

---

## How to swap the mock services for real calls

Each service file in `frontend/src/services/` has `TODO` comments marking exactly where to drop in the real fetch. The pattern is always the same:

```js
// Before (mock)
export async function getProfile(userId) {
  // TODO: return fetch(`/api/profile/${userId}`).then(r => r.json())
  return { ...mockUserProfile, userId }
}

// After (real)
import { apiFetch } from '../lib/api.js'

export async function getProfile(userId) {
  return apiFetch(`/api/profile/${userId}`)
}
```

Page components never call `fetch` directly — they only call service functions —
so swapping mock → real never touches any page or component code.

---

## Error handling

`apiFetch` throws on non-2xx responses. Wrap calls in `try/catch` where you want
to show UI errors:

```js
try {
  const profile = await getProfile(userId)
  setProfile(profile)
} catch (err) {
  // err.message is the `detail` string from the backend (e.g. "Profile not found.")
  setError(err.message)
}
```

Common status codes:

| Code | When |
|------|------|
| 201  | Resource created successfully |
| 404  | Profile / session / result not found |
| 409  | Tried to create a profile with a `user_id` that already exists |
| 422  | Validation error — check the request body fields (wrong type, missing required field, value out of range) |

For a 422 the response body has the shape:
```json
{ "detail": [{ "loc": ["body", "mode"], "msg": "...", "type": "..." }] }
```

---

## Quick smoke-test (browser console)

With both services running, open http://localhost:5173 and paste this into the
browser console to verify connectivity end-to-end:

```js
const BASE = 'http://localhost:8000'
const h = { 'Content-Type': 'application/json' }

// Health
const ping = await fetch(`${BASE}/health`).then(r => r.json())
console.log('health:', ping)

// Fetch the seeded demo profile
const profile = await fetch(`${BASE}/api/profile/usr_demo`).then(r => r.json())
console.log('profile:', profile.display_name, profile.tinnitus_frequency_hz, 'Hz')

// Session history
const history = await fetch(`${BASE}/api/session/history/usr_demo`).then(r => r.json())
console.log('sessions:', history.length, 'rows, latest status:', history[0]?.status)

// Training history
const training = await fetch(`${BASE}/api/training/history/usr_demo`).then(r => r.json())
console.log('training results:', training.length, 'rows, top score:', training[0]?.score)
```
