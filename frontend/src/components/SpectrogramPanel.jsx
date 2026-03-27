import { mockSpectrogramMeta } from '../mock/spectrogramMeta.js'

/**
 * SpectrogramPanel — placeholder spectrogram visualization.
 * TODO: Replace with a real canvas/WebGL spectrogram driven by FFT data from the MusicGen stream.
 *       Hook: useSpectrogram(streamUrl) → { bins, notchBand }
 *
 * Props: spectrogramMeta (optional, defaults to mock)
 */
export default function SpectrogramPanel({ spectrogramMeta = mockSpectrogramMeta }) {
  const { bands, notchBand } = spectrogramMeta

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-gray-300">Live Spectrogram</p>
        <span className="badge bg-surface-700 text-gray-400 text-xs">
          {/* TODO: swap 'Simulated' with 'Live' when stream connected */}
          Simulated
        </span>
      </div>

      {/* Frequency band bars */}
      <div className="flex items-end gap-1.5 h-24">
        {bands.map(band => (
          <div key={band.label} className="flex-1 flex flex-col items-center gap-1">
            <div
              className="w-full rounded-t-sm transition-all duration-500"
              style={{
                height: `${band.relativeEnergy * 80}px`,
                backgroundColor: band.isNotched ? '#ef4444' : '#3b63f6',
                opacity: band.isNotched ? 0.5 : 0.85,
              }}
            />
            {band.isNotched && (
              <span className="text-[9px] text-red-400 leading-none">notch</span>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-4 text-xs text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-brand-500 inline-block" />
          Active bands
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-red-500 opacity-60 inline-block" />
          Notch applied ({notchBand.lowHz / 1000}–{notchBand.highHz / 1000} kHz)
        </span>
      </div>
    </div>
  )
}
