import { Radio } from 'lucide-react'

/**
 * FrequencyBandCard — displays the tinnitus frequency + notch band info.
 * Props: frequencyHz, bandLabel, notchDepthDb
 */
export default function FrequencyBandCard({ frequencyHz = 8000, bandLabel = '7.5–8.5 kHz', notchDepthDb = 20 }) {
  const allBands = [1, 2, 4, 8, 12, 16]
  const activeIndex = allBands.findIndex(f => frequencyHz / 1000 <= f)

  return (
    <div className="card flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Radio className="w-4 h-4 text-brand-400" />
        <p className="text-sm font-semibold text-gray-300">Tinnitus Band</p>
      </div>

      <div className="flex items-center gap-1.5">
        {allBands.map((f, i) => (
          <div key={f} className="flex-1 flex flex-col items-center gap-1">
            <div
              className="w-full h-6 rounded-sm transition-colors"
              style={{
                backgroundColor:
                  i === activeIndex
                    ? '#ef4444'
                    : i === activeIndex - 1 || i === activeIndex + 1
                    ? '#f97316'
                    : '#1e2535',
                opacity: i === activeIndex ? 1 : i === activeIndex - 1 || i === activeIndex + 1 ? 0.5 : 0.3,
              }}
            />
            <span className="text-[9px] text-gray-600">{f}k</span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-sm">
        <div>
          <p className="text-gray-400 text-xs">Center frequency</p>
          <p className="font-bold text-red-400">{(frequencyHz / 1000).toFixed(1)} kHz</p>
        </div>
        <div className="text-right">
          <p className="text-gray-400 text-xs">Notch band</p>
          <p className="font-bold text-orange-400">{bandLabel}</p>
        </div>
        <div className="text-right">
          <p className="text-gray-400 text-xs">Notch depth</p>
          <p className="font-bold text-brand-400">−{notchDepthDb} dB</p>
        </div>
      </div>
    </div>
  )
}
