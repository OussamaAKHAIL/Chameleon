"""
build_dataset.py
================

Builds the synthetic jamming dataset on disk.

Usage (from any folder; outputs default to this script's folder):
    python build_dataset.py                       # 600 frames per class, ~200 MB
    python build_dataset.py --per-class 200       # quick small version
    python build_dataset.py --per-class 1000 --save-iq --out data/jamming_big

Output folder (default data/jamming_v1):
    spectrograms.npy   float16, shape (N, 128, 256) = (example, freq, time),
                       values in dB relative to the frame's average power
    labels.csv         one row per example: class, split, SNR, JSR, JNR,
                       jammer centre/bandwidth, sweep period, pulse duty, ...
    config.json        every simulator parameter + the STFT axes in Hz and s
    iq.npy             (only with --save-iq) complex64, shape (N, 16448)

Every example i is generated from its own random stream seeded with
(seed, i), so the dataset is exactly reproducible, and any single example can
be regenerated later without rebuilding everything.

Load it later with:
    X = np.load("data/jamming_v1/spectrograms.npy", mmap_mode="r")
    labels = pandas.read_csv("data/jamming_v1/labels.csv")
"""

import argparse
import csv
import json
import time
from pathlib import Path

import numpy as np

from rf_jamming_generator import CLASSES, SimConfig, make_example, stft_axes

HERE = Path(__file__).resolve().parent      # default paths work from any working directory

# Column order of labels.csv. Fields that do not apply to a class stay empty.
COLUMNS = [
    "idx", "split", "label", "class_name",
    "snr_db", "jsr_db", "jsr_avg_db", "jnr_db", "rx_power_over_noise_db",
    "sig_type", "sig_fc_hz", "sig_bw_hz", "sig_detail",
    "footprint", "jam_fc_hz", "jam_bw_hz", "jam_inst_bw_hz",
    "sig_overlap_frac", "spot_targeted",
    "sweep_period_s", "sweep_rate_hz_per_s", "sweep_dir", "sweep_carrier",
    "pulse_duty", "pulse_measured_duty", "pulse_pri_s", "pulse_width_s",
]


def fmt(v):
    """Compact, CSV-friendly number formatting."""
    if isinstance(v, (float, np.floating)):
        return f"{float(v):.6g}"
    if isinstance(v, (np.integer,)):
        return int(v)
    return v


def stratified_splits(labels, rng, frac=(0.70, 0.15, 0.15)):
    """Assign train/val/test separately inside each class, so every split is
    balanced across the 5 classes."""
    split = np.empty(len(labels), dtype=object)
    for c in np.unique(labels):
        idx = rng.permutation(np.flatnonzero(labels == c))
        n_tr = int(round(frac[0] * len(idx)))
        n_va = int(round(frac[1] * len(idx)))
        split[idx[:n_tr]] = "train"
        split[idx[n_tr:n_tr + n_va]] = "val"
        split[idx[n_tr + n_va:]] = "test"
    return split


def main():
    ap = argparse.ArgumentParser(description="Build the synthetic RF jamming dataset.")
    ap.add_argument("--per-class", type=int, default=600, help="frames per class (default 600)")
    ap.add_argument("--out", type=str, default=str(HERE.parents[1] / "data" / "jamming_v1"),
                    help="output folder (default: data/jamming_v1 at the repository root)")
    ap.add_argument("--seed", type=int, default=2026, help="master random seed")
    ap.add_argument("--save-iq", action="store_true", help="also save raw I/Q (complex64, ~130 KB per frame)")
    args = ap.parse_args()

    cfg = SimConfig()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    n_cls = len(CLASSES)
    N = args.per_class * n_cls
    F, T, L = cfg.nfft, cfg.n_time, cfg.n_samples

    # Balanced labels, shuffled so classes are interleaved on disk.
    master = np.random.default_rng(args.seed)
    labels = master.permutation(np.repeat(np.arange(n_cls), args.per_class))
    splits = stratified_splits(labels, master)

    spec_mb = N * F * T * 2 / 1e6
    iq_mb = N * L * 8 / 1e6 if args.save_iq else 0.0
    print(f"Building {N} frames ({args.per_class} per class x {n_cls} classes)")
    print(f"  frame: {L} samples = {L / cfg.fs * 1e3:.3f} ms at fs = {cfg.fs / 1e6:.0f} MHz")
    print(f"  spectrogram: {F} freq bins x {T} time frames, "
          f"df = {cfg.fs / F / 1e3:.1f} kHz, dt = {cfg.hop / cfg.fs * 1e6:.1f} us")
    print(f"  disk: spectrograms {spec_mb:.0f} MB" + (f" + I/Q {iq_mb:.0f} MB" if args.save_iq else ""))

    # Write straight to disk (memory-mapped .npy) so RAM stays small.
    X = np.lib.format.open_memmap(out / "spectrograms.npy", mode="w+",
                                  dtype=np.float16, shape=(N, F, T))
    IQ = None
    if args.save_iq:
        IQ = np.lib.format.open_memmap(out / "iq.npy", mode="w+",
                                       dtype=np.complex64, shape=(N, L))

    t0 = time.time()
    with open(out / "labels.csv", "w", newline="") as fcsv:
        writer = csv.DictWriter(fcsv, fieldnames=COLUMNS, extrasaction="ignore")
        writer.writeheader()
        for i in range(N):
            rng = np.random.default_rng([args.seed, i])     # per-example stream
            iq, spec, meta = make_example(rng, CLASSES[labels[i]], cfg)
            X[i] = spec.astype(np.float16)
            if IQ is not None:
                IQ[i] = iq
            meta.update(idx=i, split=splits[i])
            writer.writerow({k: fmt(meta.get(k, "")) for k in COLUMNS})

            if (i + 1) % max(1, N // 10) == 0 or i + 1 == N:
                el = time.time() - t0
                print(f"  {i + 1:6d}/{N}  ({el:.1f} s, ~{el / (i + 1) * (N - i - 1):.0f} s left)")

    X.flush()
    if IQ is not None:
        IQ.flush()

    f_hz, t_s = stft_axes(cfg)
    info = dict(
        classes=CLASSES,
        per_class=args.per_class,
        n_examples=N,
        seed=args.seed,
        save_iq=args.save_iq,
        spectrogram_shape=[F, T],
        spectrogram_units="dB relative to the frame's average power (frame normalised to unit power)",
        window="periodic Hann",
        sim_config=cfg.to_dict(),
        freq_axis_hz=[float(v) for v in f_hz],
        time_axis_s=[float(v) for v in t_s],
    )
    with open(out / "config.json", "w") as fj:
        json.dump(info, fj, indent=2)

    print(f"Done in {time.time() - t0:.1f} s -> {out.resolve()}")


if __name__ == "__main__":
    main()
