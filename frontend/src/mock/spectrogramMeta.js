// Mock spectrogram metadata — replace with live audio analysis stream from MusicGen engine
// The real implementation will push FFT bin data via WebSocket or SSE
export const mockSpectrogramMeta = {
  sampleRateHz: 44100,
  fftSize: 2048,
  binCount: 1024,
  frequencyResolutionHz: 21.5,
  timeWindowMs: 50,
  notchBand: { lowHz: 7500, highHz: 8500 },
  // Simulated frequency bands for placeholder visualization
  bands: [
    { label: '20–200 Hz',   centerHz: 110,   relativeEnergy: 0.72, isNotched: false },
    { label: '200–800 Hz',  centerHz: 500,   relativeEnergy: 0.88, isNotched: false },
    { label: '800–3k Hz',   centerHz: 1800,  relativeEnergy: 0.65, isNotched: false },
    { label: '3k–7.5k Hz',  centerHz: 5000,  relativeEnergy: 0.51, isNotched: false },
    { label: '7.5k–8.5k Hz', centerHz: 8000, relativeEnergy: 0.04, isNotched: true  },
    { label: '8.5k–16k Hz', centerHz: 12000, relativeEnergy: 0.30, isNotched: false },
    { label: '16k–22k Hz',  centerHz: 19000, relativeEnergy: 0.12, isNotched: false },
  ],
}
