"""
ToneAlign Pitch Demo — Analysis & Visualization
================================================
Loads demo_A_base.wav, demo_B_brickwall.wav, demo_C_tonealign.wav and produces
a single publication-quality figure:

  Row 1  — Full spectrograms (0-8 kHz) for A, B, C
  Row 2  — Zoomed spectrograms (2.5-5.5 kHz) for A, B, C
  Row 3  — Overlaid mean spectrum  +  quantitative metrics table

Run locally after pulling the three WAV files from the server:
    python demo_analyze.py
    python demo_analyze.py --notch_low 4900 --notch_high 5100   # for 5kHz preset
"""

import argparse
import numpy as np
import soundfile as sf
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.gridspec as gridspec
from matplotlib.patches import Rectangle, FancyBboxPatch
import scipy.signal

# ── Config ─────────────────────────────────────────────────────────────────
SR     = 32000
N_FFT  = 4096
HOP    = 512

BG      = "#0f172a"   # slide-dark background
SURFACE = "#1e293b"
BORDER  = "#334155"
WHITE   = "#f1f5f9"
GRAY    = "#64748b"

CONDITIONS = [
    ("A", "demo_A_base.wav",      "Base MusicGen\n(no notch)",          "#60a5fa"),  # blue
    ("B", "demo_B_brickwall.wav", "Naive Bandstop Filter\n(muffled)",   "#fb923c"),  # orange
    ("C", "demo_C_tonealign.wav", "ToneAlign\n(token steering + IIR)",  "#34d399"),  # green
]


# ── DSP helpers ────────────────────────────────────────────────────────────

def stft_db(audio, n_fft=N_FFT, hop=HOP):
    win    = np.hanning(n_fft)
    n      = 1 + (len(audio) - n_fft) // hop
    frames = np.array([audio[i*hop : i*hop+n_fft] * win for i in range(n)])
    mag    = np.abs(np.fft.rfft(frames, axis=1)).T        # [freq, time]
    db     = 20 * np.log10(mag + 1e-8)
    freqs  = np.fft.rfftfreq(n_fft, 1.0 / SR)
    times  = np.arange(n) * hop / SR
    return db, freqs, times


def band_energy(mean_db, freqs, low, high):
    mask = (freqs >= low) & (freqs <= high)
    return float(mean_db[mask].mean()) if mask.sum() > 0 else float("nan")


def spectral_flatness(audio):
    """Wiener entropy: ratio of geometric to arithmetic mean of the power spectrum.
    1.0 = perfectly flat (noise-like); near 0 = highly tonal / muffled.
    Lower value after notching means the tonal character was damaged."""
    freqs_sg, _, Sxx = scipy.signal.spectrogram(audio, fs=SR, nperseg=1024)
    power = Sxx.mean(axis=1) + 1e-12
    return float(np.exp(np.log(power).mean()) / power.mean())


def spectral_centroid(mean_db, freqs):
    power = 10 ** (mean_db / 10.0)
    return float(np.dot(freqs, power) / power.sum())


def rms_db(audio):
    return float(20 * np.log10(np.sqrt(np.mean(audio ** 2)) + 1e-8))


def collateral_damage(mean_db, freqs, notch_low, notch_high, margin=400):
    """Mean energy in the ±margin Hz bands adjacent to the notch.
    If these drop significantly, the approach is damaging surrounding frequencies."""
    lo_mask = (freqs >= notch_low  - margin) & (freqs < notch_low)
    hi_mask = (freqs >  notch_high)           & (freqs <= notch_high + margin)
    mask    = lo_mask | hi_mask
    return float(mean_db[mask].mean()) if mask.sum() > 0 else float("nan")


# ── Axis style helper ──────────────────────────────────────────────────────

def style_ax(ax, xlabel=None, ylabel=None):
    ax.set_facecolor(SURFACE)
    ax.tick_params(colors=GRAY, labelsize=8)
    for spine in ax.spines.values():
        spine.set_edgecolor(BORDER)
    if xlabel: ax.set_xlabel(xlabel, color=GRAY, fontsize=9)
    if ylabel: ax.set_ylabel(ylabel, color=GRAY, fontsize=9)


def add_notch_band(ax, times_or_freqs, notch_low, notch_high,
                   horizontal=True, xmax=None):
    """Draw cyan dashed lines + shaded band onto a spectrogram or spectrum axes."""
    if horizontal:
        ax.axhline(notch_low  / 1000, color="cyan", lw=1.0, ls="--", alpha=0.75)
        ax.axhline(notch_high / 1000, color="cyan", lw=1.0, ls="--", alpha=0.75)
        ax.add_patch(Rectangle(
            (0, notch_low / 1000), xmax, (notch_high - notch_low) / 1000,
            facecolor="cyan", alpha=0.10, linewidth=0,
        ))
    else:
        ax.axvspan(notch_low / 1000, notch_high / 1000,
                   alpha=0.12, color="cyan", label="Notch band")
        ax.axvline(notch_low  / 1000, color="cyan", lw=1.0, ls="--", alpha=0.75)
        ax.axvline(notch_high / 1000, color="cyan", lw=1.0, ls="--", alpha=0.75)


# ── Main ───────────────────────────────────────────────────────────────────

def main(notch_low, notch_high):

    # Load and compute
    records = []
    for key, fname, label, color in CONDITIONS:
        audio, _ = sf.read(fname, dtype="float32")
        db, freqs, times = stft_db(audio)
        mean_db = db.mean(axis=1)
        records.append({
            "key": key, "label": label, "color": color,
            "audio": audio, "db": db, "mean_db": mean_db,
            "freqs": freqs, "times": times,
            "notch_e":    band_energy(mean_db, freqs, notch_low, notch_high),
            "centroid":   spectral_centroid(mean_db, freqs),
            "flatness":   spectral_flatness(audio),
            "rms":        rms_db(audio),
            "collateral": collateral_damage(mean_db, freqs, notch_low, notch_high),
        })

    ref_notch = records[0]["notch_e"]   # condition A is the reference

    # ── Layout ────────────────────────────────────────────────────────────
    fig = plt.figure(figsize=(20, 15), facecolor=BG)
    fig.suptitle(
        "ToneAlign  —  Tinnitus-Safe Music Generation  |  Pitch Evaluation",
        fontsize=16, fontweight="bold", color=WHITE, y=0.985,
    )

    # Sub-title line
    band_str = f"{notch_low}–{notch_high} Hz"
    fig.text(
        0.5, 0.965,
        f'Prompt: "gentle piano melody with soft strings, slow tempo, calming lullaby"  '
        f'|  Target notch: {band_str}  |  seed=42',
        ha="center", fontsize=9, color=GRAY,
    )

    gs = gridspec.GridSpec(
        3, 3, figure=fig,
        hspace=0.52, wspace=0.32,
        top=0.945, bottom=0.06, left=0.06, right=0.97,
    )

    vmin = max(min(r["db"].min() for r in records), -80)
    vmax = max(r["db"].max() for r in records)

    # ── Row 0: full spectrograms (0–8 kHz) ───────────────────────────────
    for i, r in enumerate(records):
        ax = fig.add_subplot(gs[0, i])
        im = ax.pcolormesh(r["times"], r["freqs"] / 1000, r["db"],
                           vmin=vmin, vmax=vmax, cmap="magma", shading="auto")
        add_notch_band(ax, r["times"], notch_low, notch_high,
                       xmax=r["times"][-1])
        ax.set_ylim(0, 8)
        style_ax(ax, xlabel="Time (s)", ylabel="Frequency (kHz)")
        ax.set_title(f"{r['key']}.  {r['label']}",
                     color=r["color"], fontsize=11, fontweight="bold",
                     loc="left", pad=7)
        cb = fig.colorbar(im, ax=ax, pad=0.02)
        cb.ax.tick_params(colors=GRAY, labelsize=7)
        cb.set_label("dB", color=GRAY, fontsize=8)

    # ── Row 1: zoomed 2.5–5.5 kHz ────────────────────────────────────────
    zoom_lo, zoom_hi = 2.5, 5.5
    for i, r in enumerate(records):
        ax = fig.add_subplot(gs[1, i])
        im = ax.pcolormesh(r["times"], r["freqs"] / 1000, r["db"],
                           vmin=vmin, vmax=vmax, cmap="magma", shading="auto")
        add_notch_band(ax, r["times"], notch_low, notch_high,
                       xmax=r["times"][-1])
        ax.set_ylim(zoom_lo, zoom_hi)
        style_ax(ax, xlabel="Time (s)", ylabel="Frequency (kHz)")
        suppression = ref_notch - r["notch_e"]
        ax.set_title(
            f"Zoomed {zoom_lo}–{zoom_hi} kHz"
            + (f"  —  {suppression:+.1f} dB suppression" if suppression != 0 else ""),
            color=GRAY, fontsize=9, pad=5,
        )
        cb = fig.colorbar(im, ax=ax, pad=0.02)
        cb.ax.tick_params(colors=GRAY, labelsize=7)
        cb.set_label("dB", color=GRAY, fontsize=8)

    # ── Row 2 left: mean spectrum overlay ────────────────────────────────
    ax_spec = fig.add_subplot(gs[2, :2])
    style_ax(ax_spec, xlabel="Frequency (kHz)", ylabel="Mean power (dB)")
    for r in records:
        ax_spec.plot(r["freqs"] / 1000, r["mean_db"],
                     color=r["color"], lw=2.0, alpha=0.9,
                     label=r["label"].replace("\n", "  "))
    add_notch_band(ax_spec, None, notch_low, notch_high, horizontal=False)
    ax_spec.set_xlim(0, 8)
    ax_spec.set_ylim(bottom=vmin)
    ax_spec.set_title("Mean Frequency Spectrum — All Conditions Overlaid",
                      color=WHITE, fontsize=11, pad=7)
    leg = ax_spec.legend(facecolor=SURFACE, edgecolor=BORDER,
                         labelcolor=WHITE, fontsize=9, loc="upper right")
    ax_spec.grid(alpha=0.12, color=GRAY)

    # ── Row 2 right: metrics table ────────────────────────────────────────
    ax_t = fig.add_subplot(gs[2, 2])
    ax_t.set_facecolor(SURFACE)
    ax_t.axis("off")
    ax_t.set_title("Quantitative Metrics", color=WHITE, fontsize=11, pad=10)

    col_headers = ["Metric", "A\n(Base)", "B\n(FFT)", "C\n(ToneAlign)", "Ideal direction"]
    rows_data = [
        (
            "Notch-band energy (dB)",
            f"{records[0]['notch_e']:.1f}",
            f"{records[1]['notch_e']:.1f}",
            f"{records[2]['notch_e']:.1f}",
            "↓  lower = more suppressed",
        ),
        (
            "Suppression vs A (dB)",
            "0.0",
            f"{ref_notch - records[1]['notch_e']:+.1f}",
            f"{ref_notch - records[2]['notch_e']:+.1f}",
            "↑  higher = more reduction",
        ),
        (
            "Adjacent-band energy (dB)",
            f"{records[0]['collateral']:.1f}",
            f"{records[1]['collateral']:.1f}",
            f"{records[2]['collateral']:.1f}",
            "≈A  no collateral damage",
        ),
        (
            "Spectral flatness",
            f"{records[0]['flatness']:.4f}",
            f"{records[1]['flatness']:.4f}",
            f"{records[2]['flatness']:.4f}",
            "≈A  preserve tonal quality",
        ),
        (
            "Spectral centroid (Hz)",
            f"{records[0]['centroid']:.0f}",
            f"{records[1]['centroid']:.0f}",
            f"{records[2]['centroid']:.0f}",
            "≈A  no tonal shift",
        ),
        (
            "RMS energy (dB)",
            f"{records[0]['rms']:.1f}",
            f"{records[1]['rms']:.1f}",
            f"{records[2]['rms']:.1f}",
            "≈A  preserve loudness",
        ),
    ]

    table = ax_t.table(
        cellText=rows_data,
        colLabels=col_headers,
        cellLoc="center",
        loc="center",
        bbox=[0, 0, 1, 1],
    )
    table.auto_set_font_size(False)
    table.set_fontsize(7.8)
    table.auto_set_column_width([0, 1, 2, 3, 4])

    col_colors = {1: records[0]["color"], 2: records[1]["color"], 3: records[2]["color"]}
    for (row, col), cell in table.get_celld().items():
        cell.set_facecolor(SURFACE if row > 0 else "#1e3a5f")
        cell.set_edgecolor(BORDER)
        if row == 0:
            cell.set_text_props(color=col_colors.get(col, WHITE), fontweight="bold")
        else:
            cell.set_text_props(color=col_colors.get(col, GRAY))
        if col == 0:
            cell.set_text_props(color=WHITE if row > 0 else GRAY, ha="left")
        if col == 4:
            cell.set_text_props(color="#94a3b8", fontsize=7)

    plt.savefig("demo_comparison.png", dpi=160, bbox_inches="tight", facecolor=BG)
    plt.close()
    print("Saved: demo_comparison.png\n")

    # Print summary
    print("─" * 62)
    print(f"{'Metric':<30} {'A':>8} {'B':>8} {'C':>8}")
    print("─" * 62)
    for label, key in [
        ("Notch energy (dB)",       "notch_e"),
        ("Spectral flatness",        "flatness"),
        ("Spectral centroid (Hz)",   "centroid"),
        ("RMS (dB)",                 "rms"),
        ("Adjacent-band (dB)",       "collateral"),
    ]:
        vals = [r[key] for r in records]
        print(f"{label:<30} {vals[0]:>8.2f} {vals[1]:>8.2f} {vals[2]:>8.2f}")
    print("─" * 62)
    print(f"{'Suppression vs A (dB)':<30} {'—':>8} "
          f"{ref_notch - records[1]['notch_e']:>8.1f} "
          f"{ref_notch - records[2]['notch_e']:>8.1f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--notch_low",  type=float, default=3900)
    parser.add_argument("--notch_high", type=float, default=4100)
    args = parser.parse_args()
    main(args.notch_low, args.notch_high)
