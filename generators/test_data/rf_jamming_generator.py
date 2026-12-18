"""
rf_jamming_generator.py
=======================

Synthetic RF jamming simulator for the anti-jam AI project.

What it produces
----------------
One "example" = one observation frame of complex baseband I/Q, as a wideband
spectrum-sensing receiver would see it, plus its STFT spectrogram:

    r[n] = s[n] + j[n] + w[n]

    s[n] : our own communications burst (QPSK with root-raised-cosine pulses,
           or OFDM), at a random carrier offset inside the receiver band
    j[n] : the jammer (spot, sweep, pulse or barrage), or zero for "none"
    w[n] : thermal noise, complex AWGN

Classes (label index -> name):
    0 none     : no jamming, only signal + noise (needed for DETECTION)
    1 spot     : narrowband noise, 1-5 % of fs wide, one fixed centre frequency
    2 sweep    : narrow jammer whose frequency ramps linearly (sawtooth chirp)
    3 pulse    : spot- or barrage-like noise gated on/off by a rectangular train
    4 barrage  : band-limited noise covering 80-95 % of the receiver band

Units and conventions (read this once, it avoids every scaling bug)
------------------------------------------------------------------
* All generation is done in NORMALISED frequency f/fs, in cycles/sample, so
  the band is [-0.5, +0.5). Physical units (Hz, s) only appear in the labels,
  through FS. Changing FS changes the labels, not the signals.
* The signal is generated with unit power: Ps = 1.
* SNR is defined IN-BAND: signal power over the noise power that falls inside
  the signal's occupied bandwidth B_s.   SNR = Ps / (N0 * B_s)
  With a complex noise of variance sigma^2 spread over the whole band (width 1
  in normalised units), N0 = sigma^2, so sigma^2 = 1 / (SNR * b_s).
* JSR (J/S) is the standard EW figure at the receiver input: jammer power over
  signal power, both total powers.   JSR = Pj / Ps
  For the pulse jammer Pj is the power WHILE ON (peak), the usual convention
  for pulsed threats; the average is JSR + 10*log10(duty), also saved.
* JNR is the jammer-to-noise ratio inside the jammer's instantaneous bandwidth
  (never narrower than the spectrogram's resolution bandwidth). It measures
  how visible the jammer is. We only keep jammers with JNR >= JNR_MIN: a
  jammer weaker than the thermal noise in its own band raises the noise floor
  by less than 3 dB, so it is neither a threat nor detectable, and labelling
  it "jammed" would only teach the network label noise.

Author: generated for oussy's Mini projet (Cours IA).
Dependencies: numpy, scipy.
"""

from dataclasses import dataclass, asdict

import numpy as np
from scipy.signal import upfirdn

CLASSES = ["none", "spot", "sweep", "pulse", "barrage"]
CLASS_TO_ID = {name: i for i, name in enumerate(CLASSES)}

# Equivalent noise bandwidth of the Hann window, in FFT bins.
HANN_ENBW_BINS = 1.5


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
@dataclass
class SimConfig:
    """Every knob of the simulator in one place. Ranges are (low, high)."""

    # Receiver / sampling. 20 MHz is a typical instantaneous bandwidth for a
    # wideband SDR front end (AD9361-class), i.e. one slice of the agile band.
    fs: float = 20e6

    # STFT (see README for the justification of every number)
    nfft: int = 128          # window length = FFT size -> 128 frequency bins
    hop: int = 64            # 50 % overlap of a periodic Hann window (COLA)
    n_time: int = 256        # number of STFT frames -> 256 time columns

    # Own signal
    snr_db: tuple = (0.0, 25.0)        # in-band SNR
    ofdm_prob: float = 0.5             # P(signal is OFDM) else QPSK
    qpsk_sps: tuple = (4, 12)          # samples per symbol (integer, inclusive)
    qpsk_rolloff: tuple = (0.20, 0.50) # RRC roll-off factor beta
    ofdm_bw_frac: tuple = (0.10, 0.375)  # occupied bandwidth / fs
    edge_guard: float = 0.02           # keep signals this far from +-fs/2

    # Jammer power
    jsr_db: tuple = (-5.0, 25.0)
    jnr_min_db: float = 0.0

    # Spot
    spot_bw_frac: tuple = (0.01, 0.05)
    spot_on_signal_prob: float = 0.5   # P(spot is centred on our signal)

    # Sweep
    sweep_bw_frac: tuple = (0.40, 0.95)   # swept span B / fs
    sweep_periods: tuple = (1.2, 4.0)     # sweep periods per frame (>= 1)
    sweep_noise_prob: float = 0.5         # P(swept narrow noise) else swept CW
    sweep_inst_bw_frac: tuple = (0.005, 0.02)

    # Pulse
    pulse_duty: tuple = (0.10, 0.90)
    pulse_min_pulses: int = 3             # at least 3 pulses per frame
    pulse_min_len_hops: int = 3           # on-time and off-time >= 3 STFT hops
    pulse_wide_prob: float = 0.5          # P(wide/barrage-like) else narrow
    pulse_rise_s: float = 0.5e-6          # 10-90 % style edge time of the gate

    # Barrage
    barrage_bw_frac: tuple = (0.80, 0.95)

    @property
    def n_samples(self):
        """Frame length so the STFT has exactly n_time columns (no padding)."""
        return self.nfft + (self.n_time - 1) * self.hop

    @property
    def rbw_frac(self):
        """Resolution bandwidth of the spectrogram, as a fraction of fs."""
        return HANN_ENBW_BINS / self.nfft

    def to_dict(self):
        d = asdict(self)
        d["n_samples"] = self.n_samples
        d["frame_duration_s"] = self.n_samples / self.fs
        d["rbw_hz"] = self.rbw_frac * self.fs
        return d


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------
def unit_power(x):
    """Scale x so that mean(|x|^2) = 1."""
    p = np.mean(np.abs(x) ** 2)
    return x / np.sqrt(p) if p > 0 else x


def complex_awgn(rng, n, variance):
    """Circular complex Gaussian noise, total variance `variance` (I and Q
    each get variance/2)."""
    return np.sqrt(variance / 2.0) * (rng.standard_normal(n) + 1j * rng.standard_normal(n))


def mix(x, f_norm, phase=0.0):
    """Frequency-shift x by f_norm cycles/sample (complex mixer)."""
    n = np.arange(len(x))
    return x * np.exp(1j * (2 * np.pi * f_norm * n + phase))


def bandlimited_noise(rng, n, f_center, bw):
    """Gaussian noise whose spectrum is flat on [f_center - bw/2, f_center + bw/2]
    and exactly zero elsewhere (normalised frequency).

    Built directly in the frequency domain: random complex Gaussian values on
    the wanted FFT bins, zeros elsewhere, then an inverse FFT. This gives an
    ideal brick-wall band edge with no filter design and no transient, which is
    what a noise jammer's exciter + filter aims to produce. Returned with unit
    power.
    """
    f = np.fft.fftfreq(n)                       # bin frequencies in [-0.5, 0.5)
    mask = np.abs(f - f_center) <= bw / 2.0
    if not mask.any():                          # guard: at least one bin
        mask[np.argmin(np.abs(f - f_center))] = True
    spec = (rng.standard_normal(n) + 1j * rng.standard_normal(n)) * mask
    return unit_power(np.fft.ifft(spec))


def band_overlap(fc_a, bw_a, fc_b, bw_b):
    """Fraction of band A (our signal) covered by band B (the jammer)."""
    lo = max(fc_a - bw_a / 2, fc_b - bw_b / 2)
    hi = min(fc_a + bw_a / 2, fc_b + bw_b / 2)
    return max(0.0, hi - lo) / bw_a


def place_band(rng, bw, guard=0.0):
    """Random centre frequency so that a band of width bw fits inside
    [-0.5 + guard, 0.5 - guard]."""
    half_room = 0.5 - guard - bw / 2.0
    return rng.uniform(-half_room, half_room)


# ---------------------------------------------------------------------------
# Own signal (the "blue force" link)
# ---------------------------------------------------------------------------
def rrc_taps(beta, sps, span=8):
    """Root-raised-cosine impulse response, 2*span symbols long, unit energy.

    The RRC is the standard pulse shape of a matched-filter link: TX RRC x RX
    RRC = raised cosine, which has zero inter-symbol interference. Its spectrum
    occupies (1 + beta) * Rs, which sets the signal bandwidth.
    """
    t = np.arange(-span * sps, span * sps + 1) / sps      # time in symbols
    h = np.empty_like(t)
    for i, ti in enumerate(t):
        if np.isclose(ti, 0.0):
            h[i] = 1.0 - beta + 4 * beta / np.pi
        elif beta > 0 and np.isclose(abs(ti), 1.0 / (4 * beta)):
            h[i] = (beta / np.sqrt(2)) * (
                (1 + 2 / np.pi) * np.sin(np.pi / (4 * beta))
                + (1 - 2 / np.pi) * np.cos(np.pi / (4 * beta))
            )
        else:
            num = np.sin(np.pi * ti * (1 - beta)) + 4 * beta * ti * np.cos(np.pi * ti * (1 + beta))
            den = np.pi * ti * (1 - (4 * beta * ti) ** 2)
            h[i] = num / den
    return h / np.sqrt(np.sum(h ** 2))


def gen_qpsk(rng, n, cfg):
    """QPSK burst, RRC shaped, random symbol rate, roll-off, timing and carrier."""
    sps = int(rng.integers(cfg.qpsk_sps[0], cfg.qpsk_sps[1] + 1))
    beta = rng.uniform(*cfg.qpsk_rolloff)
    h = rrc_taps(beta, sps)

    n_sym = int(np.ceil((n + 2 * len(h)) / sps)) + 1
    bits_i = 2 * rng.integers(0, 2, n_sym) - 1
    bits_q = 2 * rng.integers(0, 2, n_sym) - 1
    symbols = (bits_i + 1j * bits_q) / np.sqrt(2)

    x = upfirdn(h, symbols, up=sps)                       # pulse shaping
    start = len(h) - 1 + int(rng.integers(0, sps))        # skip transient + timing offset
    x = x[start:start + n]

    bw = (1 + beta) / sps                                 # occupied BW / fs
    fc = place_band(rng, bw, cfg.edge_guard)
    x = unit_power(mix(x, fc, rng.uniform(0, 2 * np.pi)))
    info = dict(sig_type="qpsk", sig_fc=fc, sig_bw=bw,
                sig_detail=f"sps={sps};rolloff={beta:.3f}")
    return x, info


def gen_ofdm(rng, n, cfg):
    """CP-OFDM burst: K-point IFFT, contiguous used sub-carriers around DC
    (DC itself left empty, as in Wi-Fi/LTE), QPSK or 16-QAM per sub-carrier."""
    K = 256                                               # sub-carrier spacing fs/256
    bw_target = rng.uniform(*cfg.ofdm_bw_frac)
    n_used = max(8, 2 * int(round(bw_target * K / 2)))    # even number of carriers
    cp = K // int(rng.choice([4, 8, 16]))                 # cyclic prefix length
    mod = "16qam" if rng.random() < 0.5 else "qpsk"

    k_idx = np.r_[-n_used // 2:0, 1:n_used // 2 + 1]      # skip DC
    n_blk = int(np.ceil(n / (K + cp))) + 2

    if mod == "qpsk":
        const = np.array([1 + 1j, 1 - 1j, -1 + 1j, -1 - 1j]) / np.sqrt(2)
    else:
        lv = np.array([-3, -1, 1, 3])
        const = (lv[:, None] + 1j * lv[None, :]).ravel() / np.sqrt(10)

    grid = np.zeros((n_blk, K), dtype=complex)
    grid[:, k_idx % K] = rng.choice(const, size=(n_blk, len(k_idx)))
    td = np.fft.ifft(grid, axis=1) * np.sqrt(K)
    td = np.concatenate([td[:, -cp:], td], axis=1).ravel()  # add cyclic prefix

    start = int(rng.integers(0, K + cp))                  # random symbol timing
    x = td[start:start + n]

    # Transmit filter. Plain CP-OFDM has slowly decaying sinc side-lobes; every
    # real OFDM transmitter filters or windows them to meet its spectral mask.
    # We apply an ideal mask filter: keep only the band of the used carriers.
    bw = (n_used + 1) / K
    f = np.fft.fftfreq(n)
    X = np.fft.fft(x)
    X[np.abs(f) > bw / 2] = 0.0
    x = np.fft.ifft(X)
    fc = place_band(rng, bw, cfg.edge_guard)
    x = unit_power(mix(x, fc, rng.uniform(0, 2 * np.pi)))
    info = dict(sig_type="ofdm", sig_fc=fc, sig_bw=bw,
                sig_detail=f"K={K};used={n_used};cp={cp};mod={mod}")
    return x, info


def gen_signal(rng, n, cfg):
    if rng.random() < cfg.ofdm_prob:
        return gen_ofdm(rng, n, cfg)
    return gen_qpsk(rng, n, cfg)


# ---------------------------------------------------------------------------
# Jammers. Each returns (j, info) with j at UNIT POWER WHILE ON.
# info["inst_bw"] is the instantaneous occupied bandwidth (for the JNR),
# info["duty"] is the fraction of time the jammer is on.
# ---------------------------------------------------------------------------
def jam_spot(rng, n, cfg, sig):
    bw = rng.uniform(*cfg.spot_bw_frac)
    on_signal = rng.random() < cfg.spot_on_signal_prob
    if on_signal:
        # Targeted spot: centre somewhere inside our own channel, clipped so
        # the jammer band stays inside the receiver band.
        lo = sig["sig_fc"] - sig["sig_bw"] / 2
        hi = sig["sig_fc"] + sig["sig_bw"] / 2
        fc = np.clip(rng.uniform(lo, hi), -0.5 + bw / 2, 0.5 - bw / 2)
    else:
        fc = place_band(rng, bw)
    j = bandlimited_noise(rng, n, fc, bw)
    info = dict(jam_fc=fc, jam_bw=bw, inst_bw=bw, duty=1.0,
                footprint="narrow", spot_targeted=int(on_signal))
    return j, info


def jam_barrage(rng, n, cfg, sig):
    bw = rng.uniform(*cfg.barrage_bw_frac)
    fc = place_band(rng, bw)
    j = bandlimited_noise(rng, n, fc, bw)
    info = dict(jam_fc=fc, jam_bw=bw, inst_bw=bw, duty=1.0,
                footprint="wide")
    return j, info


def jam_sweep(rng, n, cfg, sig):
    """Sawtooth linear-FM sweep:  f(t) = f_lo + (B/T) * (t mod T).

    The phase is the running sum of the instantaneous frequency, so it stays
    continuous even at the retrace (the frequency jumps, the phase does not).
    Half the time the swept carrier is a pure CW tone, half the time it is a
    narrow noise band (a swept noise jammer).
    """
    B = rng.uniform(*cfg.sweep_bw_frac)
    T = n / rng.uniform(*cfg.sweep_periods)        # period in samples, T < n
    noise_mod = rng.random() < cfg.sweep_noise_prob
    inst_bw = rng.uniform(*cfg.sweep_inst_bw_frac) if noise_mod else 0.0
    up = rng.random() < 0.5

    f_lo = rng.uniform(-0.5 + inst_bw / 2, 0.5 - B - inst_bw / 2)
    t0 = rng.uniform(0, T)                         # random position in the sweep
    tau = ((np.arange(n) + t0) % T) / T            # 0 -> 1 sawtooth
    f_inst = f_lo + B * (tau if up else 1.0 - tau)
    phase = 2 * np.pi * np.cumsum(f_inst) + rng.uniform(0, 2 * np.pi)
    j = np.exp(1j * phase)
    if noise_mod:
        j = j * bandlimited_noise(rng, n, 0.0, inst_bw)   # spread the swept line
    j = unit_power(j)

    info = dict(jam_fc=f_lo + B / 2, jam_bw=B, inst_bw=inst_bw, duty=1.0,
                footprint="swept",
                sweep_period=T, sweep_rate=B / T,          # cycles/sample^2
                sweep_dir="up" if up else "down",
                sweep_carrier="noise" if noise_mod else "cw")
    return j, info


def jam_pulse(rng, n, cfg, sig):
    """Spot-like or barrage-like noise, gated by a rectangular on/off train.

    Constraints (so that what we label is actually visible):
      * on-time and off-time >= pulse_min_len_hops STFT hops, so at least one
        full analysis window lands inside every pulse and every gap;
      * at least pulse_min_pulses pulses per frame, so the repetition shows.
    """
    wide = rng.random() < cfg.pulse_wide_prob
    if wide:
        base, binfo = jam_barrage(rng, n, cfg, sig)
    else:
        base, binfo = jam_spot(rng, n, cfg, sig)

    duty = rng.uniform(*cfg.pulse_duty)
    min_len = cfg.pulse_min_len_hops * cfg.hop
    pri_min = max(min_len / duty, min_len / (1.0 - duty))
    pri_max = n / cfg.pulse_min_pulses
    pri = rng.uniform(pri_min, max(pri_min, pri_max))   # pulse repetition interval
    tau = duty * pri                                     # pulse width (50 % points)
    rise = max(1.0, cfg.pulse_rise_s * cfg.fs)           # edge length in samples

    # Gate with raised-cosine edges instead of ideal steps: a real power
    # amplifier has a finite rise time, and ideal steps would splatter energy
    # far outside the jammer band. The 50 % points of each edge sit exactly at
    # the start and the end of the pulse, so the duty cycle is preserved.
    p = (np.arange(n) + rng.uniform(0, pri)) % pri      # position inside the period
    p = np.where(p > pri - rise / 2, p - pri, p)         # rising edge straddles 0
    ramp = np.clip(np.minimum(p + rise / 2, tau + rise / 2 - p) / rise, 0.0, 1.0)
    gate = 0.5 - 0.5 * np.cos(np.pi * ramp)              # 0 = off, 1 = fully on

    # Scale so the power WHILE FULLY ON is exactly 1 (JSR is an on-state ratio).
    # Without this, a narrow noise band seen through short pulses has a power
    # that fluctuates by ~1 dB from frame to frame just by chance.
    full_on = gate >= 1.0 - 1e-9
    j = base * gate / np.sqrt(np.mean(np.abs(base[full_on]) ** 2))

    info = dict(binfo)
    info.update(duty=duty, footprint="wide" if wide else "narrow",
                pulse_pri=pri, pulse_width=tau, gate=gate,
                pulse_measured_duty=float(np.mean(gate >= 0.5)))
    return j, info


JAMMERS = {"spot": jam_spot, "sweep": jam_sweep, "pulse": jam_pulse, "barrage": jam_barrage}


# ---------------------------------------------------------------------------
# Spectrogram
# ---------------------------------------------------------------------------
def stft_power(x, nfft, hop):
    """Power spectrogram |STFT|^2, shape (nfft freq bins, n_frames), with the
    frequency axis centred (fftshift: row 0 = -fs/2, last row ~ +fs/2).

    Window: periodic Hann. Scaling: divided by sum(w^2), so that for white
    noise of variance s2 the expected value of every cell is s2; in other words
    the map is a PSD in units of "power per bin, relative to the frame power".
    """
    w = np.hanning(nfft + 1)[:-1]                         # periodic Hann
    n_frames = 1 + (len(x) - nfft) // hop
    idx = np.arange(nfft)[None, :] + hop * np.arange(n_frames)[:, None]
    frames = x[idx] * w                                   # (n_frames, nfft)
    X = np.fft.fftshift(np.fft.fft(frames, axis=1), axes=1)
    P = (np.abs(X) ** 2) / np.sum(w ** 2)
    return P.T                                            # (freq, time)


def spectrogram_db(x, cfg, floor_db=-100.0):
    P = stft_power(x, cfg.nfft, cfg.hop)
    return np.maximum(10 * np.log10(P + 1e-30), floor_db)


def stft_axes(cfg):
    """Physical axes of the spectrogram: (frequencies in Hz, times in s).
    Times are the centres of the analysis windows."""
    f = np.fft.fftshift(np.fft.fftfreq(cfg.nfft)) * cfg.fs
    t = (np.arange(cfg.n_time) * cfg.hop + cfg.nfft / 2) / cfg.fs
    return f, t


# ---------------------------------------------------------------------------
# One complete example
# ---------------------------------------------------------------------------
def make_example(rng, class_name, cfg, return_components=False):
    """Generate one frame of class `class_name`.

    Returns (iq, spec_db, meta):
      iq      : complex64 array (n_samples,), normalised to unit average power
      spec_db : float32 array (nfft, n_time), 10*log10 of the power spectrogram
      meta    : dict of labels in physical units (Hz, s, dB)
    With return_components=True a 4th item is added: dict with the scaled
    s, j, w BEFORE normalisation (used by verify_generator.py).
    """
    n = cfg.n_samples
    fs = cfg.fs

    # 1) Own signal, unit power
    s, sig = gen_signal(rng, n, cfg)

    # 2) Thermal noise from the in-band SNR
    snr_db = rng.uniform(*cfg.snr_db)
    noise_var = 1.0 / (10 ** (snr_db / 10) * sig["sig_bw"])   # sigma^2 = 1/(SNR*b_s)
    w = complex_awgn(rng, n, noise_var)

    meta = dict(class_name=class_name, label=CLASS_TO_ID[class_name],
                snr_db=snr_db,
                sig_type=sig["sig_type"], sig_fc_hz=sig["sig_fc"] * fs,
                sig_bw_hz=sig["sig_bw"] * fs, sig_detail=sig["sig_detail"])

    # 3) Jammer
    if class_name == "none":
        j_scaled = np.zeros_like(s)
        r = s + w
        meta.update(footprint="none")
        p_jam_avg = 0.0
    else:
        j, jin = JAMMERS[class_name](rng, n, cfg, sig)

        # JNR in the jammer's instantaneous band (never below the RBW):
        #   JNR = JSR * SNR * b_s / b_j      (all linear)
        b_eff = max(jin["inst_bw"], cfg.rbw_frac)
        geom_db = 10 * np.log10(sig["sig_bw"] / b_eff)
        jsr_needed = cfg.jnr_min_db - snr_db - geom_db
        jsr_lo = max(cfg.jsr_db[0], jsr_needed)
        jsr_db = rng.uniform(jsr_lo, cfg.jsr_db[1]) if jsr_lo < cfg.jsr_db[1] else cfg.jsr_db[1]
        jnr_db = jsr_db + snr_db + geom_db

        jsr_lin = 10 ** (jsr_db / 10)
        j_scaled = np.sqrt(jsr_lin) * j
        r = s + j_scaled + w                              # r = s + j + w
        p_jam_avg = jsr_lin * jin["duty"]

        meta.update(
            jsr_db=jsr_db,
            jsr_avg_db=jsr_db + 10 * np.log10(jin["duty"]),
            jnr_db=jnr_db,
            footprint=jin["footprint"],
            jam_fc_hz=jin["jam_fc"] * fs,
            jam_bw_hz=jin["jam_bw"] * fs,
            jam_inst_bw_hz=jin["inst_bw"] * fs,
            # how much of our channel the jammer's (swept) band covers, 0..1
            sig_overlap_frac=band_overlap(sig["sig_fc"], sig["sig_bw"],
                                          jin["jam_fc"], jin["jam_bw"]),
        )
        if "spot_targeted" in jin:
            meta["spot_targeted"] = jin["spot_targeted"]
        if class_name == "sweep":
            meta.update(sweep_period_s=jin["sweep_period"] / fs,
                        sweep_rate_hz_per_s=jin["sweep_rate"] * fs * fs,
                        sweep_dir=jin["sweep_dir"],
                        sweep_carrier=jin["sweep_carrier"])
        if class_name == "pulse":
            meta.update(pulse_duty=jin["duty"],
                        pulse_measured_duty=jin["pulse_measured_duty"],
                        pulse_pri_s=jin["pulse_pri"] / fs,
                        pulse_width_s=jin["pulse_width"] / fs)

    # 4) Radiometric cue, saved BEFORE normalisation: total received power over
    #    the thermal noise power. A real receiver knows its noise floor (kTBF),
    #    so this "noise-floor rise" is a legitimate feature for a fusion model,
    #    but we keep it out of the CNN input on purpose (see README).
    meta["rx_power_over_noise_db"] = 10 * np.log10((1.0 + p_jam_avg + noise_var) / noise_var)

    # 5) Per-example power normalisation: removes absolute level as a shortcut.
    r = unit_power(r)

    spec = spectrogram_db(r, cfg)
    if return_components:
        gate = jin.get("gate") if class_name != "none" else None
        return (r.astype(np.complex64), spec.astype(np.float32), meta,
                dict(s=s, j=j_scaled, w=w, noise_var=noise_var, gate=gate))
    return r.astype(np.complex64), spec.astype(np.float32), meta
