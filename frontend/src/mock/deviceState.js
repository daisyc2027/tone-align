// Mock headband device state — replace with GET /api/device/:userId/status response shape
export const mockDeviceState = {
  deviceId: 'ta_headband_A3F2',
  connected: true,
  batteryPercent: 78,
  firmwareVersion: '1.4.2',
  streamIntervalMs: 100,
  signalQuality: 'good', // 'excellent' | 'good' | 'fair' | 'poor'
  lastPingAt: '2026-03-26T09:15:44Z',
  channels: ['EEG_Fp1', 'EEG_Fp2', 'GSR'],
  fallbackMode: false,
}

// Mock real-time telemetry preview (latest 5 samples)
export const mockTelemetryPreview = [
  { t: 0, gsr: 0.42, eegAlpha: 0.31 },
  { t: 100, gsr: 0.44, eegAlpha: 0.29 },
  { t: 200, gsr: 0.43, eegAlpha: 0.33 },
  { t: 300, gsr: 0.41, eegAlpha: 0.35 },
  { t: 400, gsr: 0.40, eegAlpha: 0.34 },
]
