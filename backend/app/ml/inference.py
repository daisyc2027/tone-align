"""
ToneAlign Inference
====================
Generate tinnitus-safe ambient music using inference-time token steering.

Instead of filtering the audio after generation (which causes muffle), a
NotchLogitsProcessor steers MusicGen's token sampling DURING generation —
biasing it away from EnCodec tokens that contribute energy in the tinnitus
band.  A lightweight IIR notch is applied afterwards as a safety net.

Usage:
    from inference import ToneAlignPipeline

    pipeline = ToneAlignPipeline()
    result = pipeline.generate("calm piano music for sleeping", tinnitus_hz=4000)
    # result = {"before": np.array, "after": np.array, "preset": "4kHz",
    #           "sample_rate": int}

CLI:
    python inference.py "calm piano music for sleeping" --tinnitus_hz 4000
    python inference.py "calm piano music" --tinnitus_hz 4000 --lam 2.0 --duration_s 30
"""

import argparse
import os

import numpy as np
import soundfile as sf
import torch
import torchaudio.functional as TAF
from transformers import (
    AutoProcessor,
    LogitsProcessor,
    LogitsProcessorList,
    MusicgenForConditionalGeneration,
)

# ---- Config ----

MODEL_ID    = "facebook/musicgen-stereo-large"
SAMPLE_RATE = 32000

PRESET_BANDS = {
    "2kHz": (1800, 2200),
    "3kHz": (2900, 3100),
    "4kHz": (3900, 4100),
    "5kHz": (4900, 5100),
    "6kHz": (5900, 6100),
}

N_CODEBOOKS = 4   # EnCodec has 4 codebooks; stereo interleaves them as 8 rows per step
DEFAULT_MAX_TOKENS = 1500   # ~30s
DEFAULT_LAMBDA     = 3.0    # notch steering strength; tune up for stronger effect


def nearest_preset(tinnitus_hz: float) -> str:
    """Return the preset band name whose centre is closest to tinnitus_hz."""
    best, best_dist = "4kHz", float("inf")
    for name, (low, high) in PRESET_BANDS.items():
        d = abs(tinnitus_hz - (low + high) / 2)
        if d < best_dist:
            best, best_dist = name, d
    return best



# ---- Notch LogitsProcessor ----

class NotchLogitsProcessor(LogitsProcessor):
    """
    Steers MusicGen's token sampling away from EnCodec tokens that contribute
    energy in the tinnitus band.

    At each generation step MusicGen produces logits shaped
    [batch * n_codebooks, vocab_size].  We subtract λ × notch_energy[cb][token]
    so high-notch-energy tokens become less likely to be sampled.

    The table is pre-computed by build_notch_table.py and normalised per
    codebook to [0, 1], so λ is directly interpretable:
        λ=0   → no steering (identical to base model)
        λ=1   → moderate steering
        λ=3+  → strong steering (may affect music quality)
    """

    def __init__(self, table: np.ndarray, lam: float = DEFAULT_LAMBDA):
        """
        Args:
            table: float32 array [N_CODEBOOKS, vocab_size] from build_notch_table.py
            lam:   steering strength
        """
        self.table = torch.from_numpy(table).float()   # [4, 2048]
        self.lam   = lam

    def __call__(
        self,
        input_ids: torch.LongTensor,   # [batch * n_cb, seq_len]
        scores:    torch.FloatTensor,  # [batch * n_cb, vocab_size]
    ) -> torch.FloatTensor:
        table = self.table.to(scores.device)
        n_rows = scores.shape[0]
        # Row i corresponds to codebook (i % n_codebooks).
        # This holds whether or not CFG has already doubled/halved the batch.
        cb_indices = torch.arange(n_rows, device=scores.device) % N_CODEBOOKS
        penalty = table[cb_indices]   # [n_rows, vocab_size]
        return scores - self.lam * penalty


# ---- Pipeline ----

class ToneAlignPipeline:
    """
    End-to-end inference pipeline using inference-time token steering.

    Generates two outputs:
      • before — base MusicGen, full spectrum, no notch
      • after  — same model steered by NotchLogitsProcessor to avoid the
                 tinnitus band, with a soft IIR notch as a safety net

    No fine-tuning required.  Pre-built notch tables (.npy files from
    build_notch_table.py) are loaded on startup.
    """

    def __init__(
        self,
        table_dir: str = ".",
        device: str | None = None,
    ):
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        print(f"ToneAlignPipeline: device={self.device}")

        self.processor = AutoProcessor.from_pretrained(MODEL_ID)

        print(f"  Loading {MODEL_ID} ...")
        self.model = MusicgenForConditionalGeneration.from_pretrained(
            MODEL_ID, torch_dtype=torch.float32
        ).to(self.device)
        self.model.eval()

        # Load pre-built notch energy tables (one per preset)
        self._tables: dict[str, np.ndarray] = {}
        for preset in PRESET_BANDS:
            path = os.path.join(table_dir, f"notch_table_{preset}.npy")
            if os.path.exists(path):
                self._tables[preset] = np.load(path)
                print(f"  Loaded notch table: {path}")
            else:
                print(f"  WARNING: notch table not found: {path} "
                      f"(run build_notch_table.py --all first)")

    def generate(
        self,
        prompt: str,
        tinnitus_hz: float = 4000.0,
        duration_s:  float = 10.0,
        lam:         float = DEFAULT_LAMBDA,
        seed:        int | None = None,
    ) -> dict:
        """
        Generate tinnitus-safe audio.

        Args:
            prompt:       Text description of desired music.
            tinnitus_hz:  User's tinnitus frequency in Hz.
            duration_s:   Desired output duration in seconds.
            lam:          Token steering strength (0 = off, 1.5 = default).
            seed:         Optional random seed for reproducibility.

        Returns:
            {
              "before":      np.array  — unsteered base MusicGen output
              "after":       np.array  — steered + soft-notched output
              "preset":      str       — nearest preset (e.g. "4kHz")
              "sample_rate": int
            }
        """
        if seed is not None:
            torch.manual_seed(seed)

        preset     = nearest_preset(tinnitus_hz)
        max_tokens = int(duration_s * 50)

        # Before: unsteered, full spectrum
        before = self._generate_with(prompt, max_tokens)

        # After: token-steered to avoid the notch band
        processors = []
        if preset in self._tables and lam > 0:
            processors.append(NotchLogitsProcessor(self._tables[preset], lam=lam))
        else:
            if preset not in self._tables:
                print(f"  WARNING: no table for {preset} — 'after' = unsteered + IIR only")

        after_raw = self._generate_with(prompt, max_tokens, extra_processors=processors)

        # IIR soft notch as a safety net (much less muffle than brick-wall FFT)
        low, high = PRESET_BANDS[preset]
        after = self._apply_iir_notch(after_raw, low, high)

        return {
            "before":      before,
            "after":       after,
            "preset":      preset,
            "sample_rate": SAMPLE_RATE,
        }

    def _generate_with(
        self,
        prompt: str,
        max_new_tokens: int,
        extra_processors: list | None = None,
    ) -> np.ndarray:
        inputs = self.processor(
            text=[prompt], return_tensors="pt", padding=True
        ).to(self.device)
        lp = LogitsProcessorList(extra_processors or [])
        with torch.no_grad():
            audio_values = self.model.generate(
                **inputs,
                max_new_tokens=max_new_tokens,
                do_sample=True,
                guidance_scale=3.0,
                logits_processor=lp,
            )
        # stereo-large: [batch, 2, samples] → [2, samples]; mono: [batch, 1, samples] → [samples]
        out = audio_values[0].cpu().numpy()
        return out if out.shape[0] == 2 else out[0]

    def _apply_iir_notch(
        self, audio: np.ndarray, low: float, high: float
    ) -> np.ndarray:
        """
        2nd-order IIR band-reject filter via torchaudio.functional.bandreject_biquad.
        Smooth roll-off — far less muffle than a brick-wall FFT cut.
        Handles both mono [samples] and stereo [2, samples].
        """
        center_hz = (low + high) / 2.0
        Q = center_hz / (high - low)
        stereo = audio.ndim == 2   # [2, samples]
        t = torch.from_numpy(audio.copy()).float()
        if not stereo:
            t = t.unsqueeze(0)     # [1, samples]
        out = TAF.bandreject_biquad(t, SAMPLE_RATE, center_hz, Q)
        return out.numpy() if stereo else out.squeeze(0).numpy()

    def save_audio(self, audio: np.ndarray, path: str):
        # soundfile expects [samples] for mono or [samples, channels] for stereo
        data = audio.T if audio.ndim == 2 else audio
        duration = audio.shape[-1] / SAMPLE_RATE
        sf.write(path, data, SAMPLE_RATE)
        print(f"Saved: {path} ({duration:.1f}s)")


# ---- CLI ----

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="ToneAlign inference")
    parser.add_argument("prompt",         type=str)
    parser.add_argument("--tinnitus_hz",  type=float, default=4000.0)
    parser.add_argument("--duration_s",   type=float, default=10.0)
    parser.add_argument("--lam",          type=float, default=DEFAULT_LAMBDA,
                        help="Token steering strength (0=off, 1.5=default, 3=strong)")
    parser.add_argument("--table_dir",    type=str,   default=".",
                        help="Directory containing notch_table_*.npy files")
    parser.add_argument("--output",       type=str,   default="output")
    parser.add_argument("--seed",         type=int,   default=None)
    args = parser.parse_args()

    pipeline = ToneAlignPipeline(table_dir=args.table_dir)
    result   = pipeline.generate(
        args.prompt,
        tinnitus_hz=args.tinnitus_hz,
        duration_s=args.duration_s,
        lam=args.lam,
        seed=args.seed,
    )

    prefix = args.output.removesuffix(".wav")
    pipeline.save_audio(result["before"], f"{prefix}_before.wav")
    pipeline.save_audio(result["after"],  f"{prefix}_after.wav")

    low, high = PRESET_BANDS[result["preset"]]
    print(f"\nPreset: {result['preset']} ({low}–{high} Hz)")
    print(f"Before: {prefix}_before.wav")
    print(f"After:  {prefix}_after.wav")
