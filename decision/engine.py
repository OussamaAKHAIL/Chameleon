"""Decision engine: model output (class probabilities) + estimated params -> countermeasure.

Model-agnostic: `p` is any H2 probability row (SVM now, CNN later). Pass a second model's
row as `p2` to also require agreement between the two.
Run `python engine.py` to score it on the SVM val predictions.
"""
from collections import Counter, deque
from pathlib import Path
import numpy as np

CLASSES = ["none", "spot", "sweep", "pulse", "barrage"]
REACTION = {0: "NO_ACTION", 1: "RETIRE_CHANNEL", 2: "HOP_ADAPT_TO_SWEEP", 4: "SPREAD_LOW_RATE"}
TAU, D_STAR, WIDE = 0.7, 0.5, 0.5   # confidence gate, pulse duty fork, wide/narrow footprint split


def decide(p, params, p2=None, tau=TAU, d_star=D_STAR, wide=WIDE):
    """p: 5 probabilities. params: est_duty, est_jam_bw_frac (else est_occupied_bw_frac),
    drone_available (default True).
    Returns an Action dict."""
    p = np.asarray(p, float)
    c, conf = int(p.argmax()), float(p.max())
    agree = p2 is None or int(np.argmax(p2)) == c
    if conf < tau or not agree:
        action, reason = "SAFE_ROBUST_MODE", f"conf {conf:.2f} < {tau}" if agree else "models disagree"
    elif c != 3:
        action, reason = REACTION[c], CLASSES[c]
    else:  # pulse: short duty -> use the gaps; long duty -> behaves like spot/barrage by its width
        d, bw = params["est_duty"], params.get("est_jam_bw_frac", params["est_occupied_bw_frac"])
        if d <= d_star:
            action, reason = "TX_IN_GAPS", f"pulse duty {d:.2f} <= {d_star}"
        else:
            action = "TREAT_AS_BARRAGE" if bw >= wide else "TREAT_AS_SPOT"
            reason = f"pulse duty {d:.2f} > {d_star}, bw {bw:.2f}"
    # barrage-like: sky-pointing relay rejects a ground jammer; spreading if no drone is up
    if action in ("SPREAD_LOW_RATE", "TREAT_AS_BARRAGE") and params.get("drone_available", True):
        action, reason = "RELAY_VIA_DRONE", reason + ", drone up"
    return {"action": action, "class_used": c, "confidence": conf, "agree": agree, "reason": reason}


class Voter:
    """Hysteresis: switch the active action only when k of the last n frames ask for the same one."""
    def __init__(self, k=3, n=5, start="NO_ACTION"):
        self.k, self.last, self.active = k, deque(maxlen=n), start

    def __call__(self, action):
        self.last.append(action)
        top, count = Counter(self.last).most_common(1)[0]
        if count >= self.k:
            self.active = top
        return self.active


if __name__ == "__main__":
    import pandas as pd
    root = Path(__file__).resolve().parents[1]
    df = (pd.read_csv(root / "results/preds_svm_val.csv")
          .merge(pd.read_csv(root / "results/features_val.csv"), on="idx")
          .merge(pd.read_csv(root / "results/est_jam_bw.csv"), on="idx")
          .merge(pd.read_csv(root / "data/jamming_v1/labels.csv")[["idx", "label"]], on="idx"))
    P = df[[f"p_{c}" for c in CLASSES]].to_numpy()
    oracle = [decide(np.eye(5)[y], r)["action"] for y, r in zip(df.label, df.to_dict("records"))]
    print(f"{'tau':>5} {'safe %':>7} {'wrong %':>8}   (wrong = specific action != oracle action)")
    for tau in (0.5, 0.6, 0.7, 0.8, 0.9, 0.95):
        acts = [decide(p, r, tau=tau)["action"] for p, r in zip(P, df.to_dict("records"))]
        safe = np.mean([a == "SAFE_ROBUST_MODE" for a in acts])
        wrong = np.mean([a not in ("SAFE_ROBUST_MODE", o) for a, o in zip(acts, oracle)])
        print(f"{tau:5.2f} {100*safe:7.1f} {100*wrong:8.1f}")
    print(Counter(decide(p, r)["action"] for p, r in zip(P, df.to_dict("records"))))
