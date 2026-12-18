"""
check_dataset.py
================

Quick sanity check of a built dataset:
  1. counts per class and per split (must be balanced),
  2. shortcut checks: average frame power and SNR must look the same for
     every class, otherwise the network could cheat,
  3. a figure with one example spectrogram per class (top row) and its
     time-averaged spectrum (bottom row), saved as a PNG.

Usage:
    python check_dataset.py                          # reads data/jamming_v1
    python check_dataset.py --data data/jamming_v1 --out check_examples.png
"""

import argparse
import csv
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")                     # write a file, no window needed
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap

# Single-hue sequential map (light = weak, dark blue = strong).
POWER_CMAP = LinearSegmentedColormap.from_list(
    "power_blue",
    ["#ffffff", "#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"],
)
HERE = Path(__file__).resolve().parent      # default paths work from any working directory

LINE_COLOR = "#257de0"
BAND_COLOR = "#cccccc"
TEXT_SECONDARY = "#666666"


def load(data_dir):
    data_dir = Path(data_dir)
    X = np.load(data_dir / "spectrograms.npy", mmap_mode="r")
    with open(data_dir / "labels.csv", newline="") as f:
        rows = list(csv.DictReader(f))
    with open(data_dir / "config.json") as f:
        cfg = json.load(f)
    return X, rows, cfg


def num(row, key):
    v = row.get(key, "")
    return float(v) if v not in ("", None) else np.nan


def print_summary(X, rows, classes):
    labels = np.array([int(r["label"]) for r in rows])
    splits = np.array([r["split"] for r in rows])

    print(f"{len(rows)} examples, spectrogram shape {X.shape[1:]} (freq, time)\n")
    print(f"{'class':<9}{'train':>7}{'val':>6}{'test':>6}"
          f"{'mean pwr dB':>13}{'SNR mean':>10}{'JSR range dB':>16}{'JNR min dB':>12}")
    for c, name in enumerate(classes):
        sel = np.flatnonzero(labels == c)
        counts = [np.sum(splits[sel] == s) for s in ("train", "val", "test")]
        # average power of each frame, computed back from the dB map
        sub = sel[:200]
        pwr = np.mean(10 ** (np.asarray(X[sub], dtype=np.float32) / 10), axis=(1, 2))
        snr = np.array([num(rows[i], "snr_db") for i in sel])
        jsr = np.array([num(rows[i], "jsr_db") for i in sel])
        jnr = np.array([num(rows[i], "jnr_db") for i in sel])
        jsr_txt = "-" if np.all(np.isnan(jsr)) else f"{np.nanmin(jsr):5.1f}..{np.nanmax(jsr):5.1f}"
        jnr_txt = "-" if np.all(np.isnan(jnr)) else f"{np.nanmin(jnr):6.1f}"
        print(f"{name:<9}{counts[0]:>7}{counts[1]:>6}{counts[2]:>6}"
              f"{10 * np.log10(pwr.mean()):>13.2f}{snr.mean():>10.1f}{jsr_txt:>16}{jnr_txt:>12}")
    print("\nExpected: equal counts; mean power ~0 dB for every class (power"
          " normalisation works); similar SNR means (no SNR shortcut).")


def pick_examples(rows, classes, snr_target=15.0, jsr_target=10.0):
    """One readable example per class: SNR near 15 dB and JSR near 10 dB."""
    picks = []
    for c in range(len(classes)):
        best, best_score = None, np.inf
        for i, r in enumerate(rows):
            if int(r["label"]) != c:
                continue
            score = abs(num(r, "snr_db") - snr_target)
            jsr = num(r, "jsr_db")
            if not np.isnan(jsr):
                score += abs(jsr - jsr_target)
            if score < best_score:
                best, best_score = i, score
        picks.append(best)
    return picks


def describe(r):
    """Short subtitle with the parameters that matter for each class."""
    name = r["class_name"]
    txt = f"SNR {num(r, 'snr_db'):.0f} dB"
    if name != "none":
        txt += f", JSR {num(r, 'jsr_db'):.0f} dB"
    if name == "spot":
        txt += f"\nBW {num(r, 'jam_bw_hz') / 1e6:.2f} MHz"
    elif name == "sweep":
        txt += f"\nT {num(r, 'sweep_period_s') * 1e3:.2f} ms, span {num(r, 'jam_bw_hz') / 1e6:.1f} MHz"
    elif name == "pulse":
        txt += f"\nduty {num(r, 'pulse_duty'):.2f}, {r['footprint']}"
    elif name == "barrage":
        txt += f"\nBW {num(r, 'jam_bw_hz') / 1e6:.1f} MHz"
    else:
        txt += f"\n{r['sig_type'].upper()} only"
    return txt


def plot_examples(X, rows, cfg, out_png):
    classes = cfg["classes"]
    f_mhz = np.array(cfg["freq_axis_hz"]) / 1e6
    t_ms = np.array(cfg["time_axis_s"]) * 1e3
    picks = pick_examples(rows, classes)

    specs = [np.asarray(X[i], dtype=np.float32) for i in picks]
    # One shared colour scale so the panels can be compared directly.
    allv = np.concatenate([s.ravel() for s in specs])
    vmin, vmax = np.percentile(allv, 5), np.percentile(allv, 99.8)

    fig, axes = plt.subplots(2, len(classes), figsize=(4.0 * len(classes), 7.4),
                             gridspec_kw=dict(height_ratios=[3, 1.4]))
    for k, (i, S) in enumerate(zip(picks, specs)):
        r = rows[i]
        ax = axes[0, k]
        im = ax.imshow(S, origin="lower", aspect="auto", cmap=POWER_CMAP,
                       vmin=vmin, vmax=vmax,
                       extent=[t_ms[0], t_ms[-1], f_mhz[0], f_mhz[-1]])
        ax.set_title(f"{r['class_name'].upper()}  (#{r['idx']})\n{describe(r)}", fontsize=10)
        ax.set_xlabel("time (ms)")
        if k == 0:
            ax.set_ylabel("frequency offset (MHz)")

        # Time-averaged spectrum (average the LINEAR power, then dB).
        ax2 = axes[1, k]
        psd = 10 * np.log10(np.mean(10 ** (S / 10), axis=1))
        lo = (num(r, "sig_fc_hz") - num(r, "sig_bw_hz") / 2) / 1e6
        hi = (num(r, "sig_fc_hz") + num(r, "sig_bw_hz") / 2) / 1e6
        ax2.axvspan(lo, hi, color=BAND_COLOR, alpha=0.5, lw=0)
        ax2.plot(f_mhz, psd, color=LINE_COLOR, lw=2)
        ax2.set_xlim(f_mhz[0], f_mhz[-1])
        ax2.set_xlabel("frequency offset (MHz)")
        ax2.grid(True, color="#e6e6e6", lw=0.8)
        ax2.set_axisbelow(True)
        for side in ("top", "right"):
            ax2.spines[side].set_visible(False)
        if k == 0:
            ax2.set_ylabel("mean PSD (dB)")

    cbar = fig.colorbar(im, ax=axes[0, :].tolist(), fraction=0.015, pad=0.01)
    cbar.set_label("power per bin (dB rel. frame power)")
    fig.text(0.01, 0.005,
             "Top: STFT spectrogram (Hann, 128-pt FFT, 50 % overlap). Bottom: the same frame averaged "
             "over time; grey band = our own signal. Synthetic data from rf_jamming_generator.py.",
             fontsize=9, color=TEXT_SECONDARY)
    fig.savefig(out_png, dpi=130, bbox_inches="tight")
    print(f"\nFigure saved -> {Path(out_png).resolve()}")
    print("Examples shown (idx): " + ", ".join(f"{classes[c]}={i}" for c, i in enumerate(picks)))


def main():
    ap = argparse.ArgumentParser(description="Sanity-check the jamming dataset.")
    ap.add_argument("--data", default=str(HERE.parents[1] / "data" / "jamming_v1"))
    ap.add_argument("--out", default=str(HERE / "check_examples.png"))
    args = ap.parse_args()

    X, rows, cfg = load(args.data)
    print_summary(X, rows, cfg["classes"])
    plot_examples(X, rows, cfg, args.out)


if __name__ == "__main__":
    main()
