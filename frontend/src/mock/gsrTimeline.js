// Mock GSR timeline for the stress chart — replace with live streaming data from /api/device/telemetry
// Each point represents one sample taken every 5 seconds during the session
function generateGsrTimeline() {
  const timeline = []
  let gsr = 0.38
  let t = 0
  for (let i = 0; i < 60; i++) {
    // Simulate a stress spike around minute 8 (index 24–28)
    if (i >= 24 && i <= 28) {
      gsr = Math.min(0.80, gsr + 0.08 + Math.random() * 0.04)
    } else if (i > 28) {
      gsr = Math.max(0.30, gsr - 0.015 + (Math.random() - 0.5) * 0.03)
    } else {
      gsr += (Math.random() - 0.5) * 0.03
      gsr = Math.max(0.28, Math.min(0.55, gsr))
    }
    timeline.push({ t, gsr: parseFloat(gsr.toFixed(3)) })
    t += 5
  }
  return timeline
}

export const mockGsrTimeline = generateGsrTimeline()
