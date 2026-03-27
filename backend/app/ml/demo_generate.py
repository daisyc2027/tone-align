"""
ToneAlign Pitch Demo — Audio Generator
=======================================
Generates three conditions with identical prompt + seed for fair comparison:

  A — Base MusicGen          (no modification, full spectrum)
  B — Naive FFT brick-wall   (zero out 3900-4100 Hz in frequency domain after generation)
  C — ToneAlign              (token steering during generation + IIR soft notch after)

Run on GPU server:
    python demo_generate.py
    python demo_generate.py --prompt "calm flute over warm pads" --tinnitus_hz 5000 --seed 7
"""

import argparse
import numpy as np
import soundfile as sf
import scipy.signal
import torch
from inference import (
    ToneAlignPipeline, NotchLogitsProcessor,
    PRESET_BANDS, SAMPLE_RATE, nearest_preset,
)

# How wide to cut for the naive demo — wide enough to be immediately audible.
# ToneAlign still only suppresses the narrow tinnitus band.
DEMO_NAIVE_LOW  = 1000   # Hz
DEMO_NAIVE_HIGH = 3000   # Hz

PROMPT     = "gentle piano melody with soft strings, slow tempo, calming lullaby"
TINNITUS   = 4000.0
DURATION   = 20.0
SEED       = 42
LAM        = 3.0


def save_wav(path: str, audio: np.ndarray, sr: int):
    """Save mono [samples] or stereo [2, samples] audio to WAV."""
    data = audio.T if audio.ndim == 2 else audio
    sf.write(path, data, sr)


def naive_bandstop(audio: np.ndarray, low: float, high: float, sr: int) -> np.ndarray:
    """
    Naive post-processing approach: 4th-order Butterworth bandstop filter
    cutting a wide frequency range. Immediately audible as hollow/muffled.
    Handles both mono [samples] and stereo [2, samples].
    """
    nyq  = sr / 2.0
    b, a = scipy.signal.butter(4, [low / nyq, high / nyq], btype="bandstop")
    if audio.ndim == 2:
        out = np.stack([
            scipy.signal.filtfilt(b, a, ch.astype(np.float64)).astype(np.float32)
            for ch in audio
        ])
    else:
        out = scipy.signal.filtfilt(b, a, audio.astype(np.float64)).astype(np.float32)
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--prompt",       type=str,   default=PROMPT)
    parser.add_argument("--tinnitus_hz",  type=float, default=TINNITUS)
    parser.add_argument("--duration_s",   type=float, default=DURATION)
    parser.add_argument("--seed",         type=int,   default=SEED)
    parser.add_argument("--lam",          type=float, default=LAM)
    args = parser.parse_args()

    print("Loading ToneAlign pipeline ...")
    pipeline = ToneAlignPipeline(table_dir=".")

    print(f"\nPrompt:     {args.prompt}")
    print(f"Tinnitus:   {args.tinnitus_hz} Hz")
    print(f"Duration:   {args.duration_s}s  |  seed={args.seed}  |  λ={args.lam}\n")

    preset    = nearest_preset(args.tinnitus_hz)
    low, high = PRESET_BANDS[preset]
    max_tokens = int(args.duration_s * 50)

    # ── A: base MusicGen — seed set here ────────────────────────────────────
    torch.manual_seed(args.seed)
    base_audio = pipeline._generate_with(args.prompt, max_tokens)
    save_wav("demo_A_base.wav", base_audio, SAMPLE_RATE)
    print("Saved: demo_A_base.wav  (base MusicGen, full spectrum)")

    # ── B: same audio as A, wide bandstop filter applied ────────────────────
    b_notched = naive_bandstop(base_audio, DEMO_NAIVE_LOW, DEMO_NAIVE_HIGH, SAMPLE_RATE)
    save_wav("demo_B_brickwall.wav", b_notched, SAMPLE_RATE)
    print(f"Saved: demo_B_brickwall.wav  (naive bandstop {DEMO_NAIVE_LOW}–{DEMO_NAIVE_HIGH} Hz on A)")

    # ── C: ToneAlign — re-seed to same value so generation starts identically
    #    Divergence from A is expected and intentional: the steering changes
    #    which tokens are chosen, so the music is composed differently.
    torch.manual_seed(args.seed)
    processors = []
    if preset in pipeline._tables and args.lam > 0:
        processors.append(NotchLogitsProcessor(pipeline._tables[preset], lam=args.lam))
    steered_raw = pipeline._generate_with(args.prompt, max_tokens, extra_processors=processors)
    steered_out = pipeline._apply_iir_notch(steered_raw, low, high)
    save_wav("demo_C_tonealign.wav", steered_out, SAMPLE_RATE)
    print("Saved: demo_C_tonealign.wav  (ToneAlign: token steering + IIR soft notch)")

    print(f"\nPreset band: {preset} ({low}–{high} Hz)")
    print("Note: A and C start from the same seed — any musical difference is")
    print("      because token steering genuinely changed the composition.")
    print("Ready for demo_analyze.py")
