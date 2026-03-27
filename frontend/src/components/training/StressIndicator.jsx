/**
 * StressIndicator — compact badge showing the current stress level derived
 * from mock biometric readings (GSR + heart rate).
 *
 * Displayed in the game UI so the player can see how their stress state is
 * affecting difficulty modifiers in real time.
 *
 * TODO: once the BLE headband is connected and real hardware data streams,
 *       the stressLevel prop here will reflect actual physiological state.
 */

import clsx from 'clsx'

const CONFIGS = {
  calm:     { dot: 'bg-emerald-400', text: 'text-emerald-400', label: 'Calm'     },
  moderate: { dot: 'bg-yellow-400',  text: 'text-yellow-400',  label: 'Moderate' },
  high:     { dot: 'bg-red-400',     text: 'text-red-400',     label: 'Stressed' },
}

/**
 * @param {string} stressLevel — 'calm' | 'moderate' | 'high'
 * @param {boolean} showLabel  — whether to show the text label (default true)
 */
export default function StressIndicator({ stressLevel, showLabel = true }) {
  const cfg = CONFIGS[stressLevel] ?? CONFIGS.calm

  return (
    <div
      className="flex items-center gap-1.5"
      title={`Stress: ${cfg.label}. High stress widens tone gaps and slows playback automatically.`}
    >
      <div className={clsx('w-2 h-2 rounded-full shrink-0', cfg.dot)} />
      {showLabel && (
        <span className={clsx('text-xs font-medium', cfg.text)}>{cfg.label}</span>
      )}
    </div>
  )
}
