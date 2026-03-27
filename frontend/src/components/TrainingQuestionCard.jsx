import { Volume2 } from 'lucide-react'
import { useState } from 'react'
import clsx from 'clsx'

/**
 * TrainingQuestionCard — displays the current auditory discrimination challenge.
 * TODO: Connect onPlayTone to Web Audio API tone generation (oscillator + ramp).
 *       The real playTone(freq, duration) will use AudioContext.createOscillator().
 *
 * Props: challenge { question, toneA, toneB, options }, onAnswer(option)
 */
export default function TrainingQuestionCard({ challenge, onAnswer }) {
  const [playingTone, setPlayingTone] = useState(null)
  const [selected, setSelected] = useState(null)

  function handlePlayTone(toneKey) {
    // TODO: play real tone via Web Audio API
    // const ctx = new AudioContext()
    // const osc = ctx.createOscillator()
    // osc.frequency.value = challenge[toneKey].frequencyHz
    // osc.connect(ctx.destination)
    // osc.start(); osc.stop(ctx.currentTime + challenge[toneKey].durationMs / 1000)
    setPlayingTone(toneKey)
    setTimeout(() => setPlayingTone(null), challenge?.[toneKey]?.durationMs ?? 400)
  }

  function handleAnswer(option) {
    setSelected(option)
    onAnswer?.(option)
  }

  if (!challenge) return null

  return (
    <div className="card flex flex-col gap-5">
      <p className="text-base font-semibold text-white">{challenge.question}</p>

      {/* Tone playback buttons */}
      <div className="flex gap-3">
        {['toneA', 'toneB'].map(key => (
          <button
            key={key}
            onClick={() => handlePlayTone(key)}
            className={clsx(
              'flex-1 flex flex-col items-center gap-2 py-5 rounded-xl border font-medium transition-colors',
              playingTone === key
                ? 'bg-brand-500/20 border-brand-400 text-brand-300'
                : 'bg-surface-700 border-surface-500 text-gray-300 hover:border-brand-500 hover:text-white',
            )}
          >
            <Volume2 className={clsx('w-6 h-6', playingTone === key ? 'text-brand-400' : 'text-gray-500')} />
            <span className="text-sm">{key === 'toneA' ? 'Tone A' : 'Tone B'}</span>
            <span className="text-xs text-gray-500">
              {challenge[key]?.frequencyHz} Hz · {challenge[key]?.durationMs} ms
            </span>
          </button>
        ))}
      </div>

      {/* Answer buttons */}
      <div className="flex gap-3">
        {challenge.options.map(option => (
          <button
            key={option}
            onClick={() => handleAnswer(option)}
            className={clsx(
              'flex-1 py-3 rounded-xl text-sm font-semibold border transition-colors',
              selected === option
                ? 'bg-brand-500 border-brand-400 text-white'
                : 'bg-surface-700 border-surface-500 text-gray-300 hover:border-brand-400 hover:text-white',
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  )
}
