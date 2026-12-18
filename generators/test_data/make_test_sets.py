"""
make_test_sets.py  (generators / test_data)
===========================================

Generate SEVERAL independent synthetic test sets, each deliberately DIFFERENT
from the others, to stress-test the 5-class jammer-type model trained on the
nominal training distribution (generators/training_data).

Why several different sets instead of one
-----------------------------------------
A single test set drawn from the training distribution only tells you the model
memorised that distribution. To get a real picture we vary the *conditions*
between sets (signal power, jammer power, waveform type, jammer geometry). If the
model stays accurate across all of them it is genuinely detecting the physics of
each jammer class; where it drops, we learn exactly which regime hurts it.

Every set still contains all 5 classes (none / spot / sweep / pulse / barrage),
so the task stays "classify the jammer TYPE", the same task as training.

The 5 scenarios
---------------
  S1_nominal        same ranges as training, new seed      -> in-distribution baseline
  S2_weak_jammers   low SNR + low JSR                       -> jammers barely above noise (hard)
  S3_strong_clean   high SNR + high JSR                     -> strong jammers, clean link (easy)
  S4_wideband_ofdm  OFDM-heavy, wide spots, fast sweeps     -> waveform / geometry shift
  S5_narrow_qpsk    QPSK-heavy, narrow spots, slow sweeps   -> opposite geometry shift

Only the own-signal / jammer / power RANGES change. fs, nfft, hop and n_time are
fixed, so every frame is still a 128x256 spectrogram and the trained model and
features.py apply unchanged.

What is saved per scenario (data/<scenario>/)
    iq.npy        complex64 (N, 16448)  -- the RAW baseband signal r=s+j+w
                  (unit-power normalised, exactly what the receiver samples)
    labels.csv    one row per frame: true class + physics parameters
    config.json   the scenario's SimConfig and overrides

The prediction step (part 7 of ../../svm/SVM model.ipynb) reads iq.npy,
PRE-PROCESSES it (STFT spectrogram -> 22 features) and predicts the class.

Run (from the "Mini projet" folder, with the venv python):
    .venv\\Scripts\\python.exe github\\generators\\test_data\\make_test_sets.py
    .venv\\Scripts\\python.exe github\\generators\\test_data\\make_test_sets.py --per-class 40
"""
import argparse
import csv
import json
import time
from dataclasses import replace
from pathlib import Path

import numpy as np

from rf_jamming_generator import CLASSES, SimConfig, make_example, stft_axes

HERE = Path(__file__).resolve().parent

COLUMNS = [
    "idx", "scenario", "label", "class_name",
    "snr_db", "jsr_db", "jsr_avg_db", "jnr_db", "rx_power_over_noise_db",
    "sig_type", "sig_fc_hz", "sig_bw_hz", "sig_detail",
    "footprint", "jam_fc_hz", "jam_bw_hz", "jam_inst_bw_hz",
    "sig_overlap_frac", "spot_targeted",
    "sweep_period_s", "sweep_rate_hz_per_s", "sweep_dir", "sweep_carrier",
    "pulse_duty", "pulse_measured_duty", "pulse_pri_s", "pulse_width_s",
]

# ---- the scenarios: (seed, description, SimConfig overrides) ---------------
SCENARIOS = {
    "S1_nominal": dict(
        seed=101,
        desc="Same ranges as training, fresh seed. In-distribution baseline.",
        overrides={},
    ),
    "S2_weak_jammers": dict(
        seed=202,
        desc="Low SNR and low JSR: weak link, jammers barely above the noise floor.",
        overrides=dict(snr_db=(0.0, 8.0), jsr_db=(-5.0, 6.0)),
    ),
    "S3_strong_clean": dict(
        seed=303,
        desc="High SNR and high JSR: clean link, strong easy-to-see jammers.",
        overrides=dict(snr_db=(18.0, 25.0), jsr_db=(15.0, 25.0)),
    ),
    "S4_wideband_ofdm": dict(
        seed=404,
        desc="OFDM-heavy wide signals, wide spots, fast sweeps, high-duty wide pulses.",
        overrides=dict(
            ofdm_prob=0.9, ofdm_bw_frac=(0.22, 0.375),
            spot_bw_frac=(0.03, 0.08), sweep_periods=(2.5, 6.0),
            sweep_bw_frac=(0.55, 0.95), pulse_duty=(0.20, 0.85),
            pulse_wide_prob=0.7, barrage_bw_frac=(0.85, 0.95),
        ),
    ),
    "S5_narrow_qpsk": dict(
        seed=505,
        desc="QPSK-heavy narrow signals, very narrow spots, slow swept-noise, low-duty narrow pulses.",
        overrides=dict(
            ofdm_prob=0.05, qpsk_sps=(8, 16),
            spot_bw_frac=(0.01, 0.03), sweep_periods=(1.2, 2.0),
            sweep_bw_frac=(0.40, 0.70), sweep_noise_prob=0.8,
            pulse_duty=(0.10, 0.40), pulse_wide_prob=0.2,
        ),
    ),
}


def fmt(v):
    if isinstance(v, (float, np.floating)):
        return f"{float(v):.6g}"
    if isinstance(v, (np.integer,)):
        return int(v)
    return v


def build_scenario(name, spec, per_class, out_dir):
    cfg = replace(SimConfig(), **spec["overrides"])
    n_cls = len(CLASSES)
    N = per_class * n_cls
    L = cfg.n_samples

    master = np.random.default_rng(spec["seed"])
    labels = master.permutation(np.repeat(np.arange(n_cls), per_class))

    out_dir.mkdir(parents=True, exist_ok=True)
    IQ = np.lib.format.open_memmap(out_dir / "iq.npy", mode="w+",
                                   dtype=np.complex64, shape=(N, L))

    t0 = time.time()
    with open(out_dir / "labels.csv", "w", newline="") as fcsv:
        writer = csv.DictWriter(fcsv, fieldnames=COLUMNS, extrasaction="ignore")
        writer.writeheader()
        for i in range(N):
            rng = np.random.default_rng([spec["seed"], i])
            iq, _spec, meta = make_example(rng, CLASSES[labels[i]], cfg)
            IQ[i] = iq
            meta.update(idx=i, scenario=name)
            writer.writerow({k: fmt(meta.get(k, "")) for k in COLUMNS})
    IQ.flush()

    f_hz, t_s = stft_axes(cfg)
    info = dict(scenario=name, description=spec["desc"], seed=spec["seed"],
                overrides=spec["overrides"], per_class=per_class, n_examples=N,
                classes=CLASSES, iq_shape=[N, L],
                spectrogram_shape=[cfg.nfft, cfg.n_time],
                sim_config=cfg.to_dict())
    (out_dir / "config.json").write_text(json.dumps(info, indent=2, default=float))
    dt = time.time() - t0
    print(f"  {name:18s} {N:4d} frames  ({dt:4.1f}s)  -> {out_dir.name}/")
    return N


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=60,
                    help="frames per class per scenario (default 60 -> 300/scenario)")
    ap.add_argument("--out", default=str(HERE / "data"))
    ap.add_argument("--only", default="", help="comma-separated scenario names to build (default all)")
    args = ap.parse_args()

    out_root = Path(args.out)
    pick = [s.strip() for s in args.only.split(",") if s.strip()] or list(SCENARIOS)
    iq_mb = args.per_class * len(CLASSES) * SimConfig().n_samples * 8 / 1e6
    print(f"Building {len(pick)} test sets, {args.per_class} frames/class "
          f"({args.per_class * len(CLASSES)} frames/scenario, ~{iq_mb:.0f} MB IQ each)")

    total = 0
    for name in pick:
        if name not in SCENARIOS:
            print(f"  ! unknown scenario {name}, skipping"); continue
        total += build_scenario(name, SCENARIOS[name], args.per_class, out_root / name)

    # a small manifest of all scenarios
    manifest = {n: {"seed": SCENARIOS[n]["seed"], "desc": SCENARIOS[n]["desc"],
                    "overrides": SCENARIOS[n]["overrides"]} for n in pick}
    (out_root / "scenarios.json").write_text(json.dumps(manifest, indent=2, default=float))
    print(f"\nDone: {total} frames across {len(pick)} scenarios -> {out_root}")


if __name__ == "__main__":
    main()
