"""
features.py  (Person B, contract H3)
===================================

Physically motivated features extracted from ONE spectrogram frame.

Input: S(f, t) in dB, shape (128 freq bins, 256 time columns), as written by
build_dataset.py (frame normalised to unit power, so dB are relative to the
frame's average power). Only the spectrogram and rx_power_over_noise_db are
allowed as model inputs (contract H1): no generator label is used here.

Notation
    P(f, t)  = 10**(S/10)          linear power (periodogram cells)
    Pbar(f)  = mean_t P(f, t)      time-averaged PSD (Welch estimate)
    Pmax(f)  = max_t  P(f, t)      max-hold spectrum (what a spectrum analyser shows)
    e(t)     = sum_f P(f, t)       power envelope of a column (in the occupied band)

Statistical facts used below (they set the thresholds, not trial and error)
    * One periodogram cell of Gaussian noise is exponential (chi-square, 2 dof).
      Its log has a CONSTANT standard deviation of 5.57 dB whatever the mean,
      and the max of 256 independent cells sits ~ln(256) = 5.5x (7.4 dB) above
      the mean. So the max-hold floor must be estimated from Pmax itself.
    * Averaging 256 columns (50 % overlap Hann, ~171 equivalent independent
      looks) reduces the std of Pbar to ~0.33 dB, so a +6 dB occupancy threshold
      on Pbar is ~18 sigma above the floor: essentially no false occupancy.
    * Spectral kurtosis (Antoni 2006) of a stationary Gaussian process is 0 in
      every bin; a gated (pulse) or briefly-visiting (sweep) component makes it
      positive. It is the classical detector of non-stationarity per frequency.
"""

import numpy as np

FS = 20e6        # sample rate (Hz), from config.json
HOP = 64         # STFT hop (samples)
NFFT = 128

FEATURE_NAMES = [
    # spectral shape of the time-averaged PSD
    "sfm",                    # spectral flatness (Wiener entropy) of Pbar, 0..1
    "est_occupied_bw_frac",   # fraction of bins with Pbar > floor + 6 dB
    "psd_par_db",             # peak-to-average ratio of Pbar, dB
    "n_regions",              # number of contiguous occupied regions in Pbar
    "widest_region_frac",     # width of the widest occupied region / fs
    # max-hold vs average
    "maxhold_occ_frac",       # occupied fraction of the max-hold spectrum
    "maxhold_minus_avg_occ",  # maxhold occupancy - average occupancy (sweep cue)
    # temporal envelope of the occupied band
    "env_cv",                 # coefficient of variation of e(t)
    "env_kurtosis",           # excess kurtosis of e(t) in dB
    "otsu_eta",               # Otsu separability of e(t): 1 = two clean levels
    "on_off_contrast_db",     # level difference between the two Otsu classes, dB
    "est_duty",               # fraction of columns in the high Otsu class
    # time-frequency trajectory (computed on S minus its per-bin time median)
    "peak_contrast_db",       # mean over t of max_f [S - median_t S]
    "track_continuity",       # fraction of |delta f_peak| <= 2 bins
    "centroid_std_frac",      # std over t of the spectral centroid / fs
    "acf_peak",               # periodicity strength of f_peak(t), 0..1
    "est_sweep_period_s",     # lag of that ACF peak, in seconds
    # non-stationarity per bin
    "sk_max",                 # max spectral kurtosis over occupied bins
    "sk_mean",                # mean spectral kurtosis over occupied bins
    # 2-D statistics of the map
    "tf_entropy",             # normalised Shannon entropy of P(f,t), 0..1
    "tf_kurtosis_db",         # excess kurtosis of all S cells (dB)
    # radiometric (allowed by contract H1)
    "rx_power_over_noise_db",
]


def _runs(mask):
    """Lengths of contiguous True runs in a 1-D boolean array."""
    if not mask.any():
        return np.array([0])
    d = np.diff(np.r_[0, mask.astype(int), 0])
    starts, ends = np.flatnonzero(d == 1), np.flatnonzero(d == -1)
    return ends - starts


def _otsu(x, nbins=64):
    """Otsu threshold on a 1-D sample. Returns (threshold, eta) where
    eta = between-class variance / total variance (0..1)."""
    hist, edges = np.histogram(x, bins=nbins)
    p = hist / hist.sum()
    mids = 0.5 * (edges[1:] + edges[:-1])
    w0 = np.cumsum(p)
    w1 = 1.0 - w0
    m0 = np.cumsum(p * mids)
    mt = m0[-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        sb = (mt * w0 - m0) ** 2 / (w0 * w1)
    sb[~np.isfinite(sb)] = 0.0
    k = int(np.argmax(sb))
    var = np.var(x)
    eta = float(sb[k] / var) if var > 0 else 0.0
    return mids[k], eta


def _kurt(x):
    x = x - x.mean()
    v = np.mean(x ** 2)
    return float(np.mean(x ** 4) / v ** 2 - 3.0) if v > 0 else 0.0


def extract(S_db, rx_power_over_noise_db=np.nan, occ_db=6.0):
    """Return a dict {feature_name: value} for one spectrogram (freq, time) in dB."""
    S = np.asarray(S_db, dtype=np.float64)
    F, T = S.shape
    P = 10.0 ** (S / 10.0)
    out = {}

    # --- 1. time-averaged PSD --------------------------------------------
    Pbar = P.mean(axis=1)
    Pbar_db = 10 * np.log10(Pbar)
    # Noise floor = low percentile of the PSD. Barrage covers at most 95 % of
    # the band, so >= 5 % of the bins are thermal noise: the 3rd percentile is
    # a floor bin in every class.
    floor_db = np.percentile(Pbar_db, 3)
    occ = Pbar_db > floor_db + occ_db
    out["sfm"] = float(np.exp(np.mean(np.log(Pbar))) / np.mean(Pbar))
    out["est_occupied_bw_frac"] = float(occ.mean())
    out["psd_par_db"] = float(10 * np.log10(Pbar.max() / Pbar.mean()))
    runs = _runs(occ)
    out["n_regions"] = float((runs > 0).sum())
    out["widest_region_frac"] = float(runs.max() / F)

    # --- 2. max-hold -------------------------------------------------------
    Pmax_db = 10 * np.log10(P.max(axis=1))
    mh_floor = np.percentile(Pmax_db, 3)       # floor of the max-hold itself (+7.4 dB vs Pbar)
    mh_occ = Pmax_db > mh_floor + occ_db
    out["maxhold_occ_frac"] = float(mh_occ.mean())
    out["maxhold_minus_avg_occ"] = out["maxhold_occ_frac"] - out["est_occupied_bw_frac"]

    # --- 3. temporal envelope of the occupied band -------------------------
    band = occ | mh_occ
    if band.sum() < 2:
        band = np.ones(F, dtype=bool)
    e = P[band].sum(axis=0)
    e_db = 10 * np.log10(e)
    out["env_cv"] = float(e.std() / e.mean())
    out["env_kurtosis"] = _kurt(e_db)
    thr, eta = _otsu(e_db)
    hi = e_db > thr
    out["otsu_eta"] = eta
    out["on_off_contrast_db"] = float(e_db[hi].mean() - e_db[~hi].mean()) if 0 < hi.sum() < T else 0.0
    out["est_duty"] = float(hi.mean())

    # --- 4. time-frequency trajectory -------------------------------------
    # Subtracting the per-bin time median removes everything that is stationary
    # (our signal, a spot, a barrage): what is left is what MOVES or SWITCHES.
    R = S - np.median(S, axis=1, keepdims=True)
    f_peak = R.argmax(axis=0).astype(float)
    out["peak_contrast_db"] = float(R.max(axis=0).mean())
    out["track_continuity"] = float(np.mean(np.abs(np.diff(f_peak)) <= 2))
    fbin = np.arange(F)
    cen = (P * fbin[:, None]).sum(axis=0) / P.sum(axis=0)
    out["centroid_std_frac"] = float(cen.std() / F)
    x = f_peak - f_peak.mean()
    acf = np.correlate(x, x, mode="full")[T - 1:]
    acf = acf / acf[0] if acf[0] > 0 else acf
    lo, hi_lag = 32, T - 24                     # sweep periods are 64..213 columns
    lag = lo + int(np.argmax(acf[lo:hi_lag]))
    out["acf_peak"] = float(acf[lag])
    out["est_sweep_period_s"] = float(lag * HOP / FS)

    # --- 5. spectral kurtosis per bin --------------------------------------
    m1 = P.mean(axis=1)
    m2 = (P ** 2).mean(axis=1)
    sk = m2 / m1 ** 2 - 2.0                    # 0 for stationary complex Gaussian
    sk_band = sk[band]
    out["sk_max"] = float(sk_band.max())
    out["sk_mean"] = float(sk_band.mean())

    # --- 6. 2-D statistics -------------------------------------------------
    p = P / P.sum()
    out["tf_entropy"] = float(-(p * np.log(p + 1e-300)).sum() / np.log(p.size))
    out["tf_kurtosis_db"] = _kurt(S.ravel())

    out["rx_power_over_noise_db"] = float(rx_power_over_noise_db)
    return out


def est_jam_bw_frac(S_db, own_fc_hz, own_bw_hz, occ_db=6.0, guard=2):
    """Jammer-only occupied bandwidth / fs, for the decision engine (not an SVM feature).

    est_occupied_bw_frac counts our own signal too. The radio knows its own channel
    (own_fc_hz, own_bw_hz), so: occupied bins (average or max-hold, as in extract) outside
    our channel + `guard` bins of window leakage, then inside it either the whole channel
    (jammer present on both sides = it covers us) or only bins 6 dB above our own level
    (a spot sitting on our signal).
    """
    P = 10.0 ** (np.asarray(S_db, dtype=np.float64) / 10.0)
    F = P.shape[0]
    a, m = 10 * np.log10(P.mean(axis=1)), 10 * np.log10(P.max(axis=1))
    band = (a > np.percentile(a, 3) + occ_db) | (m > np.percentile(m, 3) + occ_db)
    f = (np.arange(F) - F // 2) * FS / F
    own = np.abs(f - own_fc_hz) <= own_bw_hz / 2 + guard * FS / F
    jam = band & ~own
    lo, hi = np.flatnonzero(own)[[0, -1]]
    if lo > 0 and hi < F - 1 and jam[lo - 1] and jam[hi + 1]:
        jam |= own
    else:
        jam |= own & (a > np.median(a[own]) + occ_db)
    return float(jam.mean())


def extract_all(X, rx_power=None):
    """X: (N, F, T) spectrograms in dB. Returns an (N, n_features) float array."""
    N = len(X)
    rx = np.full(N, np.nan) if rx_power is None else np.asarray(rx_power)
    rows = [extract(np.asarray(X[i], dtype=np.float32), rx[i]) for i in range(N)]
    return np.array([[r[k] for k in FEATURE_NAMES] for r in rows])
