"""Check the engine's parameter estimators against the generator's ground truth (plan 2B.1).

  duty         est_duty            vs pulse_measured_duty      (pulse frames)
  jammer width est_jam_bw_frac     vs jam_bw_hz / fs           (all jammed frames; new, jammer only)
               est_occupied_bw_frac (old, counts our signal too, shown for comparison)
  sweep period est_sweep_period_s  vs sweep_period_s           (sweep frames; error relative to truth)

All 3000 frames are used: nothing here is fitted. Writes results/est_jam_bw.csv (the new
parameter for the engine), results/estimators.md and results/estimators.png.
Run: python validate_estimators.py
"""
import sys
from pathlib import Path
import numpy as np, pandas as pd, matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "svm"))
from features import est_jam_bw_frac, FS

DATA = ROOT / "data/jamming_v1"
RES = ROOT / "results"
BINS = [0, 10, 20, 30, 70]   # JNR, dB

L = pd.read_csv(DATA / "labels.csv")
X = np.load(DATA / "spectrograms.npy", mmap_mode="r")
F = pd.concat([pd.read_csv(RES / f"features_{s}.csv") for s in ("train", "val", "test")])
L["est_jam_bw_frac"] = [est_jam_bw_frac(X[i], fc, bw) for i, fc, bw in zip(L.idx, L.sig_fc_hz, L.sig_bw_hz)]
L[["idx", "est_jam_bw_frac"]].to_csv(RES / "est_jam_bw.csv", index=False, float_format="%.4f")
D = L.merge(F, on="idx")
D["true_bw"] = D.jam_bw_hz / FS

checks = {  # name: (frames, estimate, truth, relative error?)
    "duty": (D.class_name == "pulse", "est_duty", "pulse_measured_duty", False),
    "jammer width (new)": (D.label > 0, "est_jam_bw_frac", "true_bw", False),
    "jammer width (old, total)": (D.label > 0, "est_occupied_bw_frac", "true_bw", False),
    "sweep period (rel.)": (D.class_name == "sweep", "est_sweep_period_s", "sweep_period_s", True),
}
rows = []
for name, (sel, est, true, rel) in checks.items():
    d = D[sel]
    err = d[est] / d[true] - 1 if rel else d[est] - d[true]
    for lab, g in [("all", err)] + list(err.groupby(pd.cut(d.jnr_db, BINS), observed=True)):
        rows.append({"estimator": name, "JNR dB": str(lab), "n": len(g),
                     "bias": g.mean(), "RMSE": np.sqrt((g ** 2).mean())})
T = pd.DataFrame(rows)
byclass = (D[D.label > 0].assign(err=lambda d: d.est_jam_bw_frac - d.true_bw)
           .groupby(["class_name", "footprint"]).err.agg(bias="mean", RMSE=lambda e: np.sqrt((e ** 2).mean())))
txt = (T.to_string(index=False, float_format="%.3f") + "\n\njammer width (new) per class\n"
       + byclass.to_string(float_format="%.3f"))
(RES / "estimators.md").write_text("# Parameter estimators vs ground truth\n\nWidths are fractions of fs "
                                   "(20 MHz); sweep period error is relative (0.1 = 10 %).\n\n```\n" + txt + "\n```\n")
print(txt)

fig, ax = plt.subplots(1, 3, figsize=(14, 4.2))
for a, (name, unit) in zip(ax, [("duty", ""), ("jammer width (new)", " / fs"), ("sweep period (rel.)", " (s)")]):
    sel, est, true, _ = checks[name]
    d = D[sel]
    sc = a.scatter(d[true], d[est], c=d.jnr_db, s=8, cmap="viridis", vmin=0, vmax=50)
    lim = [0, max(d[true].max(), d[est].max()) * 1.05]
    a.plot(lim, lim, "k--", lw=1)
    a.set(xlabel="true" + unit, ylabel="estimated" + unit, title=name.replace(" (rel.)", ""))
fig.colorbar(sc, ax=ax, label="JNR (dB)")
fig.savefig(RES / "estimators.png", dpi=120, bbox_inches="tight")
