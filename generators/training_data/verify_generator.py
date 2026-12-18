"""
verify_generator.py
===================

Measures the generated signals and checks that they match their labels.
This is the "trust but verify" step: if a teacher asks "how do you know your
JSR is really 10 dB?", this script is the answer.

Checks, on fresh random examples of every class:
  1. frame is normalised to unit power
  2. in-band SNR measured from s and w matches the label
  3. JSR measured from j and s matches the label (on-state power for pulse)
  4. the jammer's power lies inside its labelled band (plus the unavoidable
     time-frequency spreading of a chirp or of on/off gating, see below)
  5. 99 % occupied bandwidth of our signal is within the labelled bandwidth
  6. STFT calibration: white noise of variance s2 gives a mean map value of s2
  7. reproducibility: same seed -> identical frame

Usage:  python verify_generator.py
"""

import numpy as np

from rf_jamming_generator import CLASSES, SimConfig, make_example, stft_power


def band_power(x, f_lo, f_hi):
    """Power of x inside [f_lo, f_hi] (normalised frequency), via Parseval."""
    X = np.fft.fft(x)
    f = np.fft.fftfreq(len(x))
    sel = (f >= f_lo) & (f <= f_hi)
    return np.sum(np.abs(X[sel]) ** 2) / len(x) ** 2


def occupied_bw(x, frac=0.99):
    """Smallest centred band containing `frac` of the power (normalised)."""
    P = np.fft.fftshift(np.abs(np.fft.fft(x)) ** 2)
    f = np.fft.fftshift(np.fft.fftfreq(len(x)))
    c = np.cumsum(P) / P.sum()
    lo = f[np.searchsorted(c, (1 - frac) / 2)]
    hi = f[np.searchsorted(c, 1 - (1 - frac) / 2)]
    return hi - lo


def report(name, errors, tol, unit="dB"):
    e = np.abs(np.asarray(errors))
    ok = e.max() <= tol
    print(f"  [{'PASS' if ok else 'FAIL'}] {name:<46} max |error| = {e.max():.3f} {unit}"
          f"  (tolerance {tol} {unit})")
    return ok


def main(n_per_class=60, seed=7):
    cfg = SimConfig()
    fs = cfg.fs
    rng = np.random.default_rng(seed)
    pwr_err, snr_err, jsr_err, obw_ratio = [], [], [], []
    jam_out = {"continuous": [], "sweep": [], "pulse": []}   # % power outside band

    for name in CLASSES:
        for _ in range(n_per_class):
            iq, spec, m, comp = make_example(rng, name, cfg, return_components=True)
            s, j, w = comp["s"], comp["j"], comp["w"]
            fc, bw = m["sig_fc_hz"] / fs, m["sig_bw_hz"] / fs

            pwr_err.append(10 * np.log10(np.mean(np.abs(iq) ** 2)))

            p_s = np.mean(np.abs(s) ** 2)
            p_w_inband = band_power(w, fc - bw / 2, fc + bw / 2)
            snr_err.append(10 * np.log10(p_s / p_w_inband) - m["snr_db"])

            obw_ratio.append(occupied_bw(s) / bw)

            if name != "none":
                g = comp["gate"]                         # pulse: fully-on samples only
                on = np.ones(len(j), bool) if g is None else (g >= 1.0 - 1e-9)
                jsr_err.append(10 * np.log10(np.mean(np.abs(j[on]) ** 2) / p_s) - m["jsr_db"])
                jfc, jbw = m["jam_fc_hz"] / fs, m["jam_bw_hz"] / fs
                half = jbw / 2 + m["jam_inst_bw_hz"] / fs / 2 + 2.0 / len(j)
                # Physical margins (Fourier uncertainty, time x bandwidth ~ 1):
                #  - a chirp of rate k is spread by about sqrt(k) around its line
                #  - a gate of on/off durations tau_on/tau_off spreads the
                #    exciter spectrum by about 1/min(tau_on, tau_off)
                if name == "sweep":
                    half += np.sqrt(m["sweep_rate_hz_per_s"] / fs ** 2)
                    kind = "sweep"
                elif name == "pulse":
                    tau_on = m["pulse_width_s"] * fs
                    tau_off = m["pulse_pri_s"] * fs - tau_on
                    half += 3.0 / min(tau_on, tau_off)
                    kind = "pulse"
                else:
                    kind = "continuous"
                inside = band_power(j, jfc - half, jfc + half) / np.mean(np.abs(j) ** 2)
                jam_out[kind].append(100 * (1 - inside))

    print(f"Verifying on {n_per_class} random frames per class ({n_per_class * len(CLASSES)} total)\n")
    ok = True
    ok &= report("1. frame power after normalisation", pwr_err, 0.01)
    # SNR is measured on ONE noise realisation inside a finite band, so it has
    # a small statistical spread (about 1/sqrt(n_bins)); 0.3 dB is generous.
    ok &= report("2. measured in-band SNR vs label", snr_err, 0.3)
    ok &= report("3. measured JSR vs label", jsr_err, 0.05)
    ok &= report("4a. spot/barrage power outside labelled band", jam_out["continuous"], 0.1, unit="%")
    ok &= report("4b. sweep power outside span +- sqrt(rate)", jam_out["sweep"], 1.0, unit="%")
    ok &= report("4c. pulse power outside band +- 3/min(on,off)", jam_out["pulse"], 2.0, unit="%")
    r = np.array(obw_ratio)
    obw_ok = (r.max() <= 1.02)
    print(f"  [{'PASS' if obw_ok else 'FAIL'}] {'5. 99% occupied BW / labelled BW':<46} "
          f"range {r.min():.2f} .. {r.max():.2f}  (must be <= 1.02)")
    ok &= obw_ok

    # 6. STFT calibration with pure white noise
    s2 = 3.7
    noise = np.sqrt(s2 / 2) * (rng.standard_normal(cfg.n_samples) + 1j * rng.standard_normal(cfg.n_samples))
    P = stft_power(noise, cfg.nfft, cfg.hop)
    ok &= report("6. STFT mean / white-noise variance", [10 * np.log10(P.mean() / s2)], 0.1)

    # 7. Reproducibility
    a = make_example(np.random.default_rng([2026, 5]), "sweep", cfg)[0]
    b = make_example(np.random.default_rng([2026, 5]), "sweep", cfg)[0]
    same = np.array_equal(a, b)
    print(f"  [{'PASS' if same else 'FAIL'}] {'7. same seed -> identical frame':<46}")
    ok &= same

    print("\nALL CHECKS PASSED" if ok else "\nSOME CHECKS FAILED")


if __name__ == "__main__":
    main()
