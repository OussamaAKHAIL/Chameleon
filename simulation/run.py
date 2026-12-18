"""End-to-end link simulation: classify -> decide -> transmit, goodput per strategy (plan section 7).

  python run.py [--seed 0] [--slots 300]

MVP model (stated, not a real radio):
  * our link hops over 8 channels of 2.5 MHz in the 20 MHz band, one packet per slot, SNR 20 dB per channel;
  * each slot replays one real frame of the jammer (val/test split): its saved SVM prediction and estimated
    params feed the engine (+ 3-of-5 Voter), its generator labels (JSR, band, duty) set the jammer physics;
  * a packet succeeds if SINR >= 10 dB (normal, rate 1) or >= -5 dB (robust/spread, rate 1/8).
Strategies: none (never react), robust (always spread), svm (our system), oracle (true label, same engine).
Writes results/sim/: table.csv, goodput_vs_jsr.png, timeline.png, dstar.csv
"""
import argparse, sys
from pathlib import Path
import numpy as np, pandas as pd, matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "decision"))
from engine import CLASSES, decide, Voter

RES, OUT = ROOT / "results", ROOT / "results/sim"
FS, NCH = 20e6, 8
CH = FS / NCH
CENTERS = -FS / 2 + CH * (np.arange(NCH) + 0.5)
NOISE = 10 ** (-20 / 10)                      # signal power 1, SNR 20 dB per channel
NORMAL, ROBUST, DRONE_GAIN = 10 ** (10 / 10), 10 ** (-5 / 10), 10 ** (-20 / 10)
MODE = {"NO_ACTION": "normal", "RETIRE_CHANNEL": "retire", "TREAT_AS_SPOT": "retire",
        "HOP_ADAPT_TO_SWEEP": "gaps", "TX_IN_GAPS": "gaps", "RELAY_VIA_DRONE": "drone",
        "SPREAD_LOW_RATE": "robust", "SAFE_ROBUST_MODE": "robust", "TREAT_AS_BARRAGE": "robust"}
STRATS = ["none", "robust", "svm", "oracle"]
JSR_BINS = np.arange(-2.5, 25, 5)             # centres of 5 dB bins


def jammer(r):
    """Per channel: (in-band jammer power while present, fraction of the slot it is present)."""
    if r["label"] == 0:
        return np.zeros(NCH), np.zeros(NCH)
    J = 10 ** (r["jsr_db"] / 10)              # JSR = total jammer / total signal power
    lo, hi = r["jam_fc_hz"] - r["jam_bw_hz"] / 2, r["jam_fc_hz"] + r["jam_bw_hz"] / 2
    ov = np.clip(np.minimum(hi, CENTERS + CH / 2) - np.maximum(lo, CENTERS - CH / 2), 0, None)
    if r["class_name"] == "sweep":            # narrow line: all its power, for the time it crosses the channel
        return J * (ov > 0), ov / r["jam_bw_hz"]
    duty = r["pulse_measured_duty"] if r["class_name"] == "pulse" else 1.0
    return J * ov / r["jam_bw_hz"], (ov > 0) * duty


def goodput(action, r, rng):
    """Delivered rate of one packet (0..1) under `action` against the jammer of frame r."""
    J, frac = jammer(r)
    mode = MODE[action]
    chans = np.arange(NCH)
    if mode == "retire" and (frac == 0).any():  # shortcut: retires the truly hit channels (spot width is +-0.02 accurate)
        chans = chans[frac == 0]
    c = rng.choice(chans)
    sinr = 1 / (NOISE + J[c] * (DRONE_GAIN if mode == "drone" else 1))
    if mode == "robust":
        return (sinr >= ROBUST) / 8
    if mode == "gaps":                        # send only while the jammer is off this channel
        return 1 - frac[c]
    return float(frac[c] == 0 or sinr >= NORMAL)


def run(frames, strat, rng, slots, voter=None, d_star=0.5):
    """Goodput and actions for `slots` packets, each against a random frame of `frames`."""
    g, acts = [], []
    for _ in range(slots):
        r = frames[rng.integers(len(frames))]
        if strat in ("none", "robust"):
            a = "NO_ACTION" if strat == "none" else "SPREAD_LOW_RATE"
        else:
            p = r["P"] if strat == "svm" else np.eye(5)[r["label"]]
            a = voter(decide(p, r, d_star=d_star)["action"])
        g.append(goodput(a, r, rng))
        acts.append(a)
    return np.array(g), acts


def load(split):
    labels = pd.read_csv(ROOT / "data/jamming_v1/labels.csv")
    df = (pd.read_csv(RES / f"preds_svm_{split}.csv").merge(labels, on="idx")
          .merge(pd.read_csv(RES / f"features_{split}.csv"), on="idx").merge(pd.read_csv(RES / "est_jam_bw.csv"), on="idx"))
    df["P"] = list(df[[f"p_{c}" for c in CLASSES]].to_numpy())
    return df


def curves(df, rng, slots, strats=STRATS, d_star=0.5):
    """Mean goodput per (class, JSR bin, strategy); every segment starts with a fresh Voter."""
    rows = []
    for c in CLASSES:
        d = df[df.class_name == c]
        for b in ([np.nan] if c == "none" else JSR_BINS):
            seg = d if c == "none" else d[(d.jsr_db - b).abs() <= 2.5]
            recs = seg.to_dict("records")
            for s in strats if recs else []:
                g, _ = run(recs, s, rng, slots, Voter(), d_star)
                rows.append({"class": c, "jsr": b, "strategy": s, "goodput": g.mean()})
    return pd.DataFrame(rows)


def timeline(df, rng, per=40):
    """One scripted scenario, all strategies on the same frames; voters persist across segments."""
    pick = [("none", lambda d: d.label == 0), ("spot", lambda d: d.class_name == "spot"),
            ("sweep", lambda d: d.class_name == "sweep"),
            ("pulse short (d<0.4)", lambda d: (d.class_name == "pulse") & (d.pulse_measured_duty < 0.4)),
            ("pulse long wide (d>0.6)", lambda d: (d.class_name == "pulse") & (d.pulse_measured_duty > 0.6) & (d.footprint == "wide")),
            ("barrage", lambda d: d.class_name == "barrage")]
    seq = [r for _, f in pick for r in [df[f(df)].to_dict("records")[i] for i in rng.integers(f(df).sum(), size=per)]]
    voters = {s: Voter() for s in STRATS}
    out = {"true": [r["label"] for r in seq], "pred": [int(np.argmax(r["P"])) for r in seq]}
    for s in STRATS:
        g, acts = [], []
        for r in seq:   # same frame for every strategy, own rng stream for channel choice
            gg, aa = run([r], s, rng, 1, voters[s])
            g.append(gg[0]); acts.append(aa[0])
        out[s], out[s + "_act"] = np.array(g), acts
    return out, [n for n, _ in pick], per


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--slots", type=int, default=300)
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    OUT.mkdir(parents=True, exist_ok=True)
    val, test = load("val"), load("test")

    # 1. tune the pulse duty fork d* on val only
    ds = pd.DataFrame([{"d_star": d, "pulse_goodput": curves(val[val.class_name == "pulse"], rng, a.slots, ["svm"], d)
                        .goodput.mean()} for d in np.arange(0.3, 0.81, 0.1).round(1)])
    ds.to_csv(OUT / "dstar.csv", index=False)
    d_star = float(ds.loc[ds.pulse_goodput.idxmax(), "d_star"])
    print(ds.to_string(index=False), f"\n-> d* = {d_star} (val)")

    # 2. results on test
    C = curves(test, rng, a.slots, d_star=d_star)
    T = C.pivot_table(index="class", columns="strategy", values="goodput").reindex(CLASSES)[STRATS]
    T.loc["overall"] = T.mean()
    T.to_csv(OUT / "table.csv", float_format="%.3f")
    print("\nmean goodput on test (1 = full rate, every packet delivered)\n", T.round(3).to_string())

    fig, ax = plt.subplots(1, 4, figsize=(17, 4), sharey=True)
    for x, c in zip(ax, CLASSES[1:]):
        for s in STRATS:
            d = C[(C["class"] == c) & (C.strategy == s)]
            x.plot(d.jsr, d.goodput, marker="o", label=s)
        x.set(title=c, xlabel="JSR (dB)", ylim=(-0.03, 1.03))
        x.grid(alpha=0.3)
    # predicted limits on a barrage of ~17.5 MHz: in-channel J = JSR - 8.5 dB
    geo = 10 * np.log10(17.5e6 / CH)
    for lim, lab in [(5 + geo, "robust limit"), (10 * np.log10((1 / NORMAL - NOISE) / DRONE_GAIN) + geo, "drone limit")]:
        ax[3].axvline(lim, ls="--", c="gray")
        ax[3].text(lim, 0.5, f" {lab}\n {lim:.1f} dB", fontsize=7)
    ax[0].set_ylabel("goodput")
    ax[0].legend()
    fig.tight_layout()
    fig.savefig(OUT / "goodput_vs_jsr.png", dpi=110)

    tl, names, per = timeline(test, rng)
    fig, ax = plt.subplots(3, 1, figsize=(13, 7), sharex=True)
    ax[0].step(range(len(tl["true"])), tl["true"], where="post", label="true", lw=2)
    ax[0].step(range(len(tl["pred"])), tl["pred"], where="post", label="SVM", ls="--")
    ax[0].set(yticks=range(5), yticklabels=CLASSES, title="jammer: true vs SVM\n")
    acts = sorted(set(tl["svm_act"]))
    ax[1].plot([acts.index(x) for x in tl["svm_act"]], ".", ms=4)
    ax[1].set(yticks=range(len(acts)), yticklabels=acts, title="engine action (SVM, after voting)")
    for s in STRATS:
        ax[2].plot(pd.Series(tl[s]).rolling(10, min_periods=1).mean(), label=f"{s} ({tl[s].mean():.2f})")
    ax[2].set(title="goodput (10-slot moving average; mean in legend)", xlabel="slot", ylim=(-0.03, 1.03))
    for x in ax:
        for i in range(1, len(names)):
            x.axvline(i * per, c="gray", lw=0.5)
    for i, n in enumerate(names):
        ax[0].text(i * per + 1, 4.3, n, fontsize=7)
    ax[0].legend(loc="lower right", fontsize=7)
    ax[2].legend(loc="lower left", fontsize=7, ncol=4)
    fig.tight_layout()
    fig.savefig(OUT / "timeline.png", dpi=110)
    print("timeline mean goodput:", {s: round(tl[s].mean(), 3) for s in STRATS}, "->", OUT)


if __name__ == "__main__":
    main()
