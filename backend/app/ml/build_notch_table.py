"""
ToneAlign — Notch Energy Lookup Table Builder
===============================================
Pre-computes, for every EnCodec codebook token, how much spectral energy that
token contributes in each tinnitus preset band.  Saved as .npy files and used
by the NotchLogitsProcessor in inference.py to steer MusicGen away from tokens
that introduce energy in the notch band.

Run once per preset (or --all to build all four):

    python build_notch_table.py --preset 4kHz
    python build_notch_table.py --all
    python build_notch_table.py --all --out_dir notch_tables/

Each output file: notch_table_<preset>.npy  shape [4, 2048]  float32
"""

import argparse
import os

import numpy as np
import torch
from transformers import MusicgenForConditionalGeneration

SAMPLE_RATE = 32000
N_CODEBOOKS = 4
VOCAB_SIZE   = 2048

PRESET_BANDS = {
    "3kHz": (2900, 3100),
    "4kHz": (3900, 4100),
    "5kHz": (4900, 5100),
    "6kHz": (5900, 6100),
}

MODEL_ID = "facebook/musicgen-stereo-large"


def build_table(low: float, high: float, device: str) -> np.ndarray:
    """
    Returns float32 array of shape [N_CODEBOOKS, VOCAB_SIZE].
    Entry [cb, t] = total spectral energy in (low, high) Hz when token t from
    codebook cb is decoded in isolation through the EnCodec decoder.

    All 2048 tokens per codebook are batched into a single decoder forward pass,
    so the whole thing runs in seconds even on CPU.
    """
    print(f"  Loading {MODEL_ID} to extract EnCodec encoder ...")
    model = MusicgenForConditionalGeneration.from_pretrained(
        MODEL_ID, torch_dtype=torch.float32
    )
    audio_encoder = model.audio_encoder.to(device).eval()
    del model   # free the rest of the model — we only need the encoder

    table = np.zeros((N_CODEBOOKS, VOCAB_SIZE), dtype=np.float32)

    for cb_idx in range(N_CODEBOOKS):
        print(f"  Codebook {cb_idx + 1}/{N_CODEBOOKS} ...", flush=True)
        layer  = audio_encoder.quantizer.layers[cb_idx]
        embeds = layer.codebook.embed.to(device)   # [2048, 128]

        # Decoder expects [batch, hidden_dim, time]
        x = embeds.unsqueeze(-1)   # [2048, 128, 1]

        with torch.no_grad():
            wav = audio_encoder.decoder(x)   # [2048, 1, ~640]

        wav_np = wav[:, 0, :].cpu().float().numpy()   # [2048, samples]

        # STFT-based band energy for each token
        n_fft  = wav_np.shape[-1]
        freqs  = np.fft.rfftfreq(n_fft, 1.0 / SAMPLE_RATE)
        spectra = np.abs(np.fft.rfft(wav_np, axis=1))   # [2048, freq_bins]
        mask   = (freqs >= low) & (freqs <= high)

        if mask.sum() == 0:
            print(f"    WARNING: no FFT bins in ({low}, {high}) Hz for n_fft={n_fft}")
            continue

        band_energy = spectra[:, mask].sum(axis=1)   # [2048]

        # Normalise per-codebook so λ is interpretable across codebooks
        max_e = band_energy.max()
        if max_e > 0:
            band_energy = band_energy / max_e

        table[cb_idx] = band_energy

    return table


def main():
    parser = argparse.ArgumentParser(description="Build notch energy lookup tables")
    parser.add_argument("--preset",  type=str, default=None,
                        choices=list(PRESET_BANDS.keys()),
                        help="Single preset to build (e.g. 4kHz)")
    parser.add_argument("--all",     action="store_true",
                        help="Build tables for all presets")
    parser.add_argument("--out_dir", type=str, default=".",
                        help="Directory to save .npy files (default: current dir)")
    args = parser.parse_args()

    if not args.preset and not args.all:
        parser.error("Specify --preset <name> or --all")

    presets = list(PRESET_BANDS.keys()) if args.all else [args.preset]
    os.makedirs(args.out_dir, exist_ok=True)

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Device: {device}")

    for preset in presets:
        low, high = PRESET_BANDS[preset]
        print(f"\nBuilding table for {preset} ({low}–{high} Hz) ...")
        table = build_table(low, high, device)
        out_path = os.path.join(args.out_dir, f"notch_table_{preset}.npy")
        np.save(out_path, table)
        print(f"  Saved: {out_path}  shape={table.shape}  "
              f"max={table.max():.4f}  mean={table.mean():.4f}")

    print("\nDone. Tables ready for inference.")


if __name__ == "__main__":
    main()
