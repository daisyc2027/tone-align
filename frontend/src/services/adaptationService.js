/**
 * adaptationService — wraps POST /api/adaptation/update
 *
 * TODO: Replace mock returns with real fetch/axios calls.
 *       The real endpoint takes live GSR + EEG data and returns updated generation params.
 */

// POST /api/adaptation/update
export async function updateAdaptation(sessionId, telemetry, profile = {}) {
  // TODO:
  // return fetch('/api/adaptation/update', {
  //   method: 'POST',
  //   body: JSON.stringify({ sessionId, telemetry }),
  // }).then(r => r.json())
  const { currentGsr } = telemetry ?? {}
  const baseline = profile.baselineGsr ?? 0.38
  const delta = currentGsr != null ? currentGsr - baseline : 0.06
  return {
    sessionId,
    newAdaptiveState: {
      baselineGsr: baseline,
      currentGsr: currentGsr ?? baseline + delta,
      stressLevel: delta > 0.15 ? 'high' : delta > 0.05 ? 'moderate' : 'low',
      predictedReliefScore: Math.max(0.2, 0.85 - delta),
      lastAdaptedAt: new Date().toISOString(),
    },
    suggestedBpmDelta: delta > 0.1 ? -5 : 0,
    suggestedMoodShift: delta > 0.2 ? 'calm' : null,
  }
}
