"""
ToneAlign Notch Analysis
Plots spectrograms + band energy comparison for before/after audio.
"""

import sys
import numpy as np
import soundfile as sf
import matplotlib.pyplot as plt
import matplotlib.gridspec as gridspec
from matplotlib.patches import Rectangle

N_FFT     = 2048
HOP       = 512
SR_EXPECT = 32000


def stft_db(audio, n_fft=N_FFT, hop=HOP):
    window = np.hanning(n_fft)
    n_frames = 1 + (len(audio) - n_fft) // hop
    frames = np.array([
        audio[i * hop : i * hop + n_fft] * window
        for i in range(n_frames)
    ])
    spec = np.fft.rfft(frames, n=n_fft, axis=1)
    mag = np.abs(spec).T          # [freq_bins, time_frames]
    db  = 20 * np.log10(mag + 1e-8)
    freqs = np.fft.rfftfreq(n_fft, 1.0 / SR_EXPECT)
    return db, freqs


def band_energy_profile(db, freqs, low, high):
    """Mean dB in the notch band across time."""
    mask = (freqs >= low) & (freqs <= high)
    return db[mask, :].mean(axis=0)


def plot(before_path, after_path,
         notch_low=3900, notch_high=4100,
         out_path="notch_analysis.png"):

    before, sr_b = sf.read(before_path, dtype="float32")
    after,  sr_a = sf.read(after_path,  dtype="float32")

    db_b, freqs = stft_db(before)
    db_a, _     = stft_db(after)

    times_b = np.arange(db_b.shape[1]) * HOP / SR_EXPECT
    times_a = np.arange(db_a.shape[1]) * HOP / SR_EXPECT

    vmin = min(db_b.min(), db_a.min())
    vmax = max(db_b.max(), db_a.max())
    # Clamp for readability
    vmin = max(vmin, -80)

    fig = plt.figure(figsize=(16, 12))
    fig.suptitle(
        f"ToneAlign Notch Analysis  |  target band: {notch_low}–{notch_high} Hz",
        fontsize=14, fontweight="bold"
    )

    gs = gridspec.GridSpec(3, 2, figure=fig, hspace=0.45, wspace=0.3)

    # ── Row 0: full spectrograms ──────────────────────────────────────────────
    for col, (db, times, title) in enumerate([
        (db_b, times_b, "Before  (base MusicGen)"),
        (db_a, times_a, "After   (token-steered + IIR notch)"),
    ]):
        ax = fig.add_subplot(gs[0, col])
        im = ax.pcolormesh(times, freqs / 1000, db,
                           vmin=vmin, vmax=vmax, cmap="magma", shading="auto")
        # Highlight notch band
        ax.axhline(notch_low / 1000,  color="cyan", linewidth=1, linestyle="--", alpha=0.8)
        ax.axhline(notch_high / 1000, color="cyan", linewidth=1, linestyle="--", alpha=0.8)
        ax.add_patch(Rectangle(
            (0, notch_low / 1000),
            times[-1], (notch_high - notch_low) / 1000,
            linewidth=0, facecolor="cyan", alpha=0.12
        ))
        ax.set_ylim(0, 8)    # 0–8 kHz (most audible range)
        ax.set_xlabel("Time (s)")
        ax.set_ylabel("Frequency (kHz)")
        ax.set_title(title)
        fig.colorbar(im, ax=ax, label="dB")

    # ── Row 1: zoomed into notch region ──────────────────────────────────────
    zoom_low  = max(0, (notch_low  - 1000)) / 1000
    zoom_high = min(freqs[-1], (notch_high + 1000)) / 1000

    for col, (db, times, title) in enumerate([
        (db_b, times_b, "Before — zoomed"),
        (db_a, times_a, "After  — zoomed"),
    ]):
        ax = fig.add_subplot(gs[1, col])
        im = ax.pcolormesh(times, freqs / 1000, db,
                           vmin=vmin, vmax=vmax, cmap="magma", shading="auto")
        ax.axhline(notch_low / 1000,  color="cyan", linewidth=1.5, linestyle="--")
        ax.axhline(notch_high / 1000, color="cyan", linewidth=1.5, linestyle="--")
        ax.add_patch(Rectangle(
            (0, notch_low / 1000),
            times[-1], (notch_high - notch_low) / 1000,
            linewidth=0, facecolor="cyan", alpha=0.18
        ))
        ax.set_ylim(zoom_low, zoom_high)
        ax.set_xlabel("Time (s)")
        ax.set_ylabel("Frequency (kHz)")
        ax.set_title(title)
        fig.colorbar(im, ax=ax, label="dB")

    # ── Row 2: mean spectrum + band energy over time ──────────────────────────
    ax_spec = fig.add_subplot(gs[2, 0])
    mean_b = db_b.mean(axis=1)
    mean_a = db_a.mean(axis=1)
    ax_spec.plot(freqs / 1000, mean_b, label="Before", color="steelblue",  linewidth=1.2)
    ax_spec.plot(freqs / 1000, mean_a, label="After",  color="orangered", linewidth=1.2)
    ax_spec.axvspan(notch_low / 1000, notch_high / 1000, alpha=0.15, color="cyan", label="Notch band")
    ax_spec.set_xlim(0, 8)
    ax_spec.set_xlabel("Frequency (kHz)")
    ax_spec.set_ylabel("Mean power (dB)")
    ax_spec.set_title("Mean spectrum — before vs after")
    ax_spec.legend()
    ax_spec.grid(alpha=0.3)

    # Compute band energy reduction
    mask = (freqs >= notch_low) & (freqs <= notch_high)
    e_before = mean_b[mask].mean()
    e_after  = mean_a[mask].mean()
    reduction = e_before - e_after
    ax_spec.annotate(
        f"Band energy reduction: {reduction:+.1f} dB",
        xy=(notch_high / 1000, (e_before + e_after) / 2),
        xytext=((notch_high + 500) / 1000, (e_before + e_after) / 2 + 5),
        fontsize=9, color="orangered",
        arrowprops=dict(arrowstyle="->", color="orangered"),
    )

    ax_band = fig.add_subplot(gs[2, 1])
    band_b = band_energy_profile(db_b, freqs, notch_low, notch_high)
    band_a = band_energy_profile(db_a, freqs, notch_low, notch_high)
    ax_band.plot(times_b, band_b, label="Before", color="steelblue",  linewidth=1.2)
    ax_band.plot(times_a, band_a, label="After",  color="orangered", linewidth=1.2)
    ax_band.fill_between(times_b, band_b, band_a,
                         where=(band_b > band_a), alpha=0.2, color="green",
                         label="Reduction")
    ax_band.fill_between(times_b, band_b, band_a,
                         where=(band_b <= band_a), alpha=0.2, color="red",
                         label="Increase")
    ax_band.set_xlabel("Time (s)")
    ax_band.set_ylabel("Mean band power (dB)")
    ax_band.set_title(f"Notch band energy over time ({notch_low}–{notch_high} Hz)")
    ax_band.legend()
    ax_band.grid(alpha=0.3)

    plt.savefig(out_path, dpi=150, bbox_inches="tight")
    plt.close()
    print(f"Saved: {out_path}")
    print(f"\nBand energy in {notch_low}–{notch_high} Hz:")
    print(f"  Before: {e_before:.1f} dB")
    print(f"  After:  {e_after:.1f} dB")
    print(f"  Reduction: {reduction:+.1f} dB")


if __name__ == "__main__":
    before = sys.argv[1] if len(sys.argv) > 1 else "test_sample_before.wav"
    after  = sys.argv[2] if len(sys.argv) > 2 else "test_sample_after.wav"
    plot(before, after)
