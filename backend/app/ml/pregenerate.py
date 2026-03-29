"""
pregenerate.py — Pre-generate all mood × instrument tracks + calming tracks.

Generates 15 tracks total:
  - 12 normal:  4 moods × 3 instruments (piano, ambient-pad, guitar)
  - 3 calming:  curated stress-relief tracks

These are stored as WAV files in an output directory. Copy them to
frontend/public/audio/ so the web app can serve them instantly on
session start — no waiting for inference.

Usage (run on GPU server):
  cd /ssd/daisy/ddsp-new
  source /ssd/daisy/ddsp-venv/bin/activate
  python pregenerate.py --tinnitus_hz 4000 --output_dir ./pregenerated

  # Then copy to your frontend:
  scp -r ./pregenerated/ your-laptop:~/Desktop/tone-align/frontend/public/audio/

The script also generates a manifest.json that the frontend reads to
know which files are available.
"""

import argparse
import json
import os
import time

from inference import ToneAlignPipeline, PRESET_BANDS, SAMPLE_RATE

# ── Track definitions ──────────────────────────────────────────────────

MOODS = ["calm", "focused", "energized", "dreamy"]
INSTRUMENTS = ["piano", "ambient-pad", "guitar"]

MOOD_DESC = {
    "calm":      "calm and peaceful",
    "focused":   "light and meditative",
    "energized": "gentle and uplifting",
    "dreamy":    "soft and dreamy",
}

INSTRUMENT_DESC = {
    "piano":       "piano melody",
    "ambient-pad": "warm ambient pad",
    "guitar":      "acoustic guitar melody",
}

CALMING_PROMPTS = [
    "very gentle and slow piano, soft reverb, minimal notes, deep breathing pace, calm and soothing",
    "warm ambient pad with slow strings, extremely calm and peaceful, spa music",
    "soft rainfall with gentle piano chords, very slow tempo, deeply relaxing",
]

DURATION_S = 30  # each track is 30 seconds


def build_prompt(mood, instrument):
    m = MOOD_DESC[mood]
    i = INSTRUMENT_DESC[instrument]
    return f"{m} {i} with soft background, slow tempo, tinnitus relief music"


def main():
    parser = argparse.ArgumentParser(description="Pre-generate ToneAlign audio tracks")
    parser.add_argument("--tinnitus_hz", type=float, default=4000.0,
                        help="Tinnitus frequency for notch steering (default: 4000)")
    parser.add_argument("--duration_s", type=float, default=DURATION_S,
                        help="Duration per track in seconds (default: 30)")
    parser.add_argument("--output_dir", type=str, default="./pregenerated",
                        help="Output directory for WAV files + manifest")
    parser.add_argument("--table_dir", type=str, default=".",
                        help="Directory containing notch_table_*.npy files")
    parser.add_argument("--lam", type=float, default=3.0,
                        help="Steering strength (default: 3.0)")
    args = parser.parse_args()

    # Create output directories
    tracks_dir  = os.path.join(args.output_dir, "tracks")
    calming_dir = os.path.join(args.output_dir, "calming")
    os.makedirs(tracks_dir, exist_ok=True)
    os.makedirs(calming_dir, exist_ok=True)

    # Load the pipeline
    print("Loading ToneAlign pipeline...")
    pipeline = ToneAlignPipeline(table_dir=args.table_dir)
    print("Pipeline ready.\n")

    manifest = {"tracks": {}, "calming": [], "tinnitus_hz": args.tinnitus_hz}
    total = len(MOODS) * len(INSTRUMENTS) + len(CALMING_PROMPTS)
    done = 0

    # ── Generate normal tracks (mood × instrument) ─────────────────────
    for mood in MOODS:
        for instrument in INSTRUMENTS:
            key = f"{mood}_{instrument}"
            filename = f"{key}.wav"
            filepath = os.path.join(tracks_dir, filename)

            prompt = build_prompt(mood, instrument)
            done += 1
            print(f"[{done}/{total}] Generating: {mood} × {instrument}")
            print(f"  Prompt: {prompt}")

            t0 = time.time()
            result = pipeline.generate(
                prompt,
                tinnitus_hz=args.tinnitus_hz,
                duration_s=args.duration_s,
                lam=args.lam,
            )
            elapsed = time.time() - t0

            pipeline.save_audio(result["after"], filepath)
            print(f"  Saved: {filepath} ({elapsed:.1f}s)\n")

            manifest["tracks"][key] = {
                "file": f"tracks/{filename}",
                "mood": mood,
                "instrument": instrument,
                "duration_s": round(result["after"].shape[-1] / SAMPLE_RATE, 2),
                "preset": result["preset"],
            }

    # ── Generate calming tracks ────────────────────────────────────────
    for i, prompt in enumerate(CALMING_PROMPTS):
        filename = f"calming_{i + 1}.wav"
        filepath = os.path.join(calming_dir, filename)

        done += 1
        print(f"[{done}/{total}] Generating: calming track {i + 1}")
        print(f"  Prompt: {prompt}")

        t0 = time.time()
        result = pipeline.generate(
            prompt,
            tinnitus_hz=args.tinnitus_hz,
            duration_s=args.duration_s,
            lam=args.lam,
        )
        elapsed = time.time() - t0

        pipeline.save_audio(result["after"], filepath)
        print(f"  Saved: {filepath} ({elapsed:.1f}s)\n")

        manifest["calming"].append({
            "file": f"calming/{filename}",
            "duration_s": round(result["after"].shape[-1] / SAMPLE_RATE, 2),
            "preset": result["preset"],
        })

    # ── Write manifest ─────────────────────────────────────────────────
    manifest_path = os.path.join(args.output_dir, "manifest.json")
    with open(manifest_path, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"Manifest written: {manifest_path}")
    print(f"\nDone! {total} tracks generated in {args.output_dir}/")
    print(f"Copy to frontend: cp -r {args.output_dir}/ <project>/frontend/public/audio/")


if __name__ == "__main__":
    main()
