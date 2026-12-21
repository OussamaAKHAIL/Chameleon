<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-white.png">
  <source media="(prefers-color-scheme: light)" srcset="assets/logo-dark.png">
  <img src="assets/logo-dark.png" alt="Chameleon" width="420">
</picture>

# Chameleon

**Cognitive anti-jamming for tactical vehicle radio links**

*Detect the jammer, recognise its type, adapt the link: like a chameleon changing colour.*

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![NumPy](https://img.shields.io/badge/NumPy-features-013243?logo=numpy&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-SVM-F7931E?logo=scikitlearn&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-CNN-EE4C2C?logo=pytorch&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-3D%20scenes-000000?logo=threedotjs&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

[Overview](#overview) ·
[Results](#key-results) ·
[Pipeline](#pipeline) ·
[SVM](#1-svm-on-22-physical-features) ·
[CNN](#2-cnn-on-the-raw-spectrogram) ·
[Decision](#decision-engine) ·
[Simulation](#end-to-end-simulation) ·
[Getting started](#getting-started)

</div>

<p align="center"><img src="assets/signal_processing.gif" width="800" alt="From the raw radio signal to the SVM decision"></p>
<p align="center"><sub>From the received signal to a decision: one Fourier transform per window builds the spectrogram, 3&times;3 filters pick out each jammer's shape, and the SVM reads 22 measurements to choose the countermeasure. Real frames from our generator, real SVM output.</sub></p>

---

## Overview

Two military vehicles talk over a frequency-hopping radio link. An enemy jammer tries to cut it. There are
four classic ways to jam a link, and **each one needs a different answer**:

| Jammer | What it does | The right countermeasure |
|---|---|---|
| **Spot** | a strong, narrow noise band parked on one channel | retire that channel from the hop set |
| **Sweep** | a narrow tone that slides across the whole band, again and again | hop *around* the sweep, using its period |
| **Pulse** | a jammer that switches on and off | transmit in the gaps (short duty cycle) |
| **Barrage** | noise over almost the whole band | relay through a drone, or spread at low rate |

A fixed defence (always spread, always hop) wastes most of the capacity. **Chameleon** looks at a 0.82 ms slice of
the received spectrum, recognises which of the five situations it is in (*none, spot, sweep, pulse, barrage*),
measures the jammer's parameters, and picks the countermeasure that keeps the most throughput.

The project compares two classifiers on the same data:

1. an **SVM** on 22 hand-crafted physical features (signal-processing approach);
2. a **CNN** that learns its own features straight from the spectrogram image (deep-learning approach).

> Mini-project for the Artificial Intelligence course, 3rd year GEMI, FST Tanger (Université Abdelmalek Essaâdi).
> The notebooks, the defence presentation and the 3D cases are in French.

## Key results

| | **SVM** (kept) | CNN |
|---|---|---|
| Accuracy | **98.4 %** on test (95 % CI 96.8–99.2 %) · 98.9 % on validation | 98.2 % on validation (442 / 450) |
| Macro-F1 | 0.984 | — |
| Model size | **41 KB** (169 support vectors out of 2100 frames) | 403 KB (98,037 parameters) |
| Inputs | 22 physical measurements, each explainable | the raw 128 × 256 spectrogram |
| Time per frame | low | relatively slow |

- On **1,500 frames from 5 independent test scenarios** (other seeds, other waveforms, weak and strong jammers) the SVM
  keeps **97.1 %** accuracy. It only drops to 89 % on very weak jammers, barely above the noise floor.
- The two models are statistically tied (McNemar test, not significant). We keep the SVM: same accuracy,
  **10× lighter**, and every input is a physical quantity an engineer can check.
- Closing the loop (classify → decide → transmit), the system delivers **86 % goodput** on average against all
  jammers, against **53 %** with no reaction and **10 %** with an always-robust link. A perfect oracle gets 88 %.

## Pipeline

```mermaid
flowchart LR
    A["Received signal<br/>r = s + j + w"] --> B["Spectrogram<br/>128 × 256, dB"]
    B --> C["22 physical<br/>features"]
    C --> D["SVM<br/>(RBF, one-vs-one)"]
    B -.-> E["CNN<br/>(4 conv blocks)"]
    D --> F["5 probabilities<br/>+ confidence"]
    E -.-> F
    C --> G["Estimators<br/>duty · width · sweep period"]
    F --> H["Decision engine<br/>τ = 0.7 · 3-of-5 vote"]
    G --> H
    H --> I["Countermeasure"]
```

### The data

All data is synthetic, built from the physics of the link, so every frame comes with its exact ground truth.

- **Signal model**: complex baseband `r[n] = s[n] + j[n] + w[n]`, sampled at 20 MHz. Our own link `s` is QPSK or
  CP-OFDM, the jammer `j` is one of the four types, `w` is white Gaussian noise.
- **Random conditions**: SNR 0–25 dB, jammer-to-signal ratio −5 to +25 dB, random widths, centres, sweep rates,
  duty cycles.
- **Frame**: 16,448 samples (0.82 ms) → STFT with a 128-point Hann window, 50 % overlap → a **128 × 256 spectrogram** in dB.
- **Training set**: 3,000 frames, 600 per class, split 2,100 / 450 / 450 (train / validation / test).
- **Independent test sets**: 5 scenarios × 300 frames, generated with shifted settings to test generalisation.

<p align="center"><img src="assets/features_views.png" width="900" alt="The six views of a frame"></p>
<p align="center"><sub>One frame per class (rows) seen through the six views the features are measured on.</sub></p>

## 1. SVM on 22 physical features

> Notebook: [`svm/SVM model.ipynb`](svm/SVM%20model.ipynb) · feature code: [`svm/features.py`](svm/features.py)

**Features.** Our own NumPy code turns each frame into 22 numbers. Each one measures a physical property, and every
threshold comes from the statistics of noise, not from trial and error (for example, one noise cell in dB always has
a 5.57 dB spread, so "6 dB above the floor" means about 18σ on the averaged spectrum). The notebook gives the definition
and the formula of all 22.

| Family | Features | What it catches |
|---|---|---|
| Average spectrum | `sfm`, `est_occupied_bw_frac`, `psd_par_db`, `n_regions`, `widest_region_frac` | spot (tall narrow peak), barrage (flat and wide) |
| Max-hold vs average | `maxhold_occ_frac`, `maxhold_minus_avg_occ` | sweep: wide at some instant, narrow on average |
| Power envelope | `env_cv`, `env_kurtosis`, `otsu_eta`, `on_off_contrast_db`, `est_duty` | pulse: two clean levels, on and off |
| Peak trajectory | `peak_contrast_db`, `track_continuity`, `centroid_std_frac`, `acf_peak`, `est_sweep_period_s` | sweep: a smooth, periodic track |
| Spectral kurtosis | `sk_max`, `sk_mean` | power that comes and goes (pulse, sweep) |
| Whole map | `tf_entropy`, `tf_kurtosis_db` | spread vs concentrated energy |
| Radiometry | `rx_power_over_noise_db` | is anything there at all? |

**Training.**
- *Selection*: mutual information plus de-correlation keeps 20 of 22 features (two were near copies).
- *Scaling*: a signed log on the heavy-tailed features, then standardisation.
- *Model*: kernel and hyper-parameters chosen by grid search with 5-fold cross-validation. The winner is an
  **RBF SVM, C = 1000, γ ≈ 0.0032**. Linear, polynomial and RBF kernels all land within half a point of each
  other: the features already make the classes almost linearly separable.
- *Five classes*: handled one-vs-one (10 duels), with probabilities from Platt scaling and pairwise coupling.

<p align="center">
  <img src="assets/svm_confusion.png" width="620" alt="SVM confusion matrix on the test set">
  <img src="assets/svm_importance.png" width="330" alt="Permutation importance">
</p>
<p align="center"><sub>Left: test confusion matrix (7 errors out of 450). Right: permutation importance on validation. The peak-to-average ratio, the received power and the spectral kurtosis carry the most weight.</sub></p>

<p align="center"><img src="assets/svm_independent_tests.png" width="900" alt="Independent test scenarios"></p>
<p align="center"><sub>Independent test scenarios: changing our own waveform barely matters (OFDM 98.7 %, QPSK 99.3 %). Very weak jammers (S2) are the hard case.</sub></p>

## 2. CNN on the raw spectrogram

> Notebook: [`cnn/cnn_jamming_classifier.ipynb`](cnn/cnn_jamming_classifier.ipynb)

- **Input**: the spectrogram, normalised per frame (median removed so the noise floor sits at 0, then divided by its
  standard deviation).
- **Augmentation**, only physically possible transforms: frequency flip (exactly the spectrogram of the conjugate
  signal) and time shifts of up to ±16 columns.
- **Model**: 4 blocks of 3×3 convolution, BatchNorm, ReLU and 2×2 max-pooling (16 → 32 → 64 → 128 filters), then global
  average pooling, 30 % dropout and a linear layer: 98,037 parameters.
- **Training**: cross-entropy loss, Adam optimiser (learning rate 10⁻³), early stopping on the validation loss (patience 7).
- **Calibration**: temperature scaling (T = 0.66) so its confidence can feed the same decision engine.
- **Explainability**: Grad-CAM shows the network looks at the right place: the line of a spot, the diagonals of a
  sweep, the bursts of a pulse.

<p align="center"><img src="assets/cnn_gradcam.jpg" width="900" alt="Grad-CAM"></p>
<p align="center"><img src="assets/cnn_vs_svm.jpg" width="900" alt="CNN vs SVM by JSR and JNR"></p>
<p align="center"><sub>Top: where the CNN looks (Grad-CAM). Bottom: CNN and SVM accuracy against jammer strength; both reach 100 % once the jammer is clearly visible.</sub></p>

## Decision engine

> Code: [`decision/engine.py`](decision/engine.py) · estimators: [`estimators/validate_estimators.py`](estimators/validate_estimators.py)

The engine is model-agnostic: it takes 5 class probabilities (from the SVM or the CNN) plus the estimated jammer
parameters, and returns an action.

```mermaid
flowchart LR
    IN["5 probabilities<br/>+ estimated parameters"] --> G["Confidence gate<br/>max p ≥ τ = 0.7"]
    G -. "below τ" .-> SAFE["SAFE_ROBUST_MODE"]
    G -- none --> NA["NO_ACTION"]
    G -- spot --> RC["RETIRE_CHANNEL"]
    G -- sweep --> HOP["HOP_ADAPT_TO_SWEEP"]
    G -- pulse --> P["Pulse fork<br/>duty ≤ D* = 0.5 ?"]
    G -- barrage --> B["Barrage-like<br/>drone available ?"]
    P -- "short duty" --> GAP["TX_IN_GAPS"]
    P -- "long, narrow" --> TS["TREAT_AS_SPOT"]
    P -- "long, wide" --> B
    B -- yes --> RELAY["RELAY_VIA_DRONE"]
    B -- no --> SPREAD["SPREAD_LOW_RATE /<br/>TREAT_AS_BARRAGE"]
    SAFE & NA & RC & HOP & GAP & TS & RELAY & SPREAD --> V["3-of-5 vote<br/>last 5 frames"]
    V --> OUT["Active<br/>countermeasure"]
```

| Detected | Action |
|---|---|
| none | `NO_ACTION` |
| spot | `RETIRE_CHANNEL` |
| sweep | `HOP_ADAPT_TO_SWEEP` |
| pulse, duty ≤ 0.5 | `TX_IN_GAPS` |
| pulse, duty > 0.5 | treated as a spot or a barrage, depending on its width |
| barrage | `RELAY_VIA_DRONE` (or `SPREAD_LOW_RATE` if no drone is available) |
| confidence < τ = 0.7 | `SAFE_ROBUST_MODE` |

- **Confidence gate**: below τ = 0.7 the link falls back to a safe robust mode instead of guessing.
- **3-of-5 vote**: an action only switches when 3 of the last 5 frames agree, so one wrong frame never flips the link.
- **Estimators**: pulse duty cycle (RMSE 0.095), jammer bandwidth, sweep period. Their accuracy is checked against the
  generator's ground truth.

## End-to-end simulation

> Code: [`simulation/run.py`](simulation/run.py)

Each slot replays a real frame: its prediction drives the engine, and its true jammer sets the physics. A packet gets
through if its SINR is high enough. Four strategies are compared: never react, always robust, **our system (SVM)**,
and an oracle that knows the true class.

| Mean goodput | none | spot | sweep | pulse | barrage | **overall** |
|---|---|---|---|---|---|---|
| No reaction | 1.000 | 0.849 | 0.210 | 0.488 | 0.118 | 0.533 |
| Always robust | 0.125 | 0.113 | 0.061 | 0.093 | 0.084 | 0.095 |
| **Chameleon (SVM)** | **1.000** | **0.999** | **0.866** | **0.671** | **0.783** | **0.864** |
| Oracle | 1.000 | 0.999 | 0.867 | 0.724 | 0.804 | 0.879 |

<p align="center"><img src="assets/sim_timeline.png" width="820" alt="Simulation timeline"></p>
<p align="center"><sub>A 240-slot run through every jammer: the true jammer vs the SVM's prediction, the engine's action after voting, and the goodput of each strategy.</sub></p>

## 3D cases and presentation

The [`cases/`](cases) folder holds four interactive **three.js** scenes, one per jammer. Each one plays the attack, shows
the AI detecting it, then shows the countermeasure (channel retired, hop around the sweep, transmit in the gaps,
drone relay). [`presentation/soutenance.html`](presentation/soutenance.html) is the interactive defence deck,
which embeds these scenes.

<p align="center"><img src="assets/cases.gif" width="800" alt="The four cases: attack, what the AI sees, countermeasure"></p>
<p align="center"><sub>The four cases, cut from the 3D scenes: the attack, what the AI sees (with a real generated frame and the SVM's answer), then the countermeasure. The barrage case goes further: spread spectrum, drone relay, locating the jammer and the launcher's response.</sub></p>

<p align="center">
  <img src="assets/scene_spot.jpg" width="440" alt="Spot case: channel 5 retired">
  <img src="assets/scene_patriot.jpg" width="440" alt="Overview: the drone relays the link and connects to the launcher">
</p>
<p align="center"><sub>Left: spot case, the jammed channel is retired from the hop set. Right: overview, the drone relays the link between the two trucks and passes the jammer's position to the launcher.</sub></p>

To open them, serve the repository root locally (the deck loads the scenes from `../cases/`):

```bash
python -m http.server 8000
# then open http://localhost:8000/presentation/soutenance.html
# or        http://localhost:8000/cases/cas-1-spot.html
```

Use the arrow keys to move through the deck. The `C` key toggles the fluid cursor trail.

## Repository structure

```
Chameleon/
├── generators/
│   ├── training_data/        signal physics + builds the 3,000-frame training set
│   └── test_data/            builds the 5 independent test scenarios
├── svm/
│   ├── SVM model.ipynb       full SVM pipeline: exploration, the 22 features and their formulas,
│   │                         selection, grid search, evaluation, export, independent tests
│   ├── features.py           the 22 features (NumPy) + the jammer-width estimator
│   └── svm_final.joblib      the trained model
├── cnn/
│   └── cnn_jamming_classifier.ipynb   the CNN: training, calibration, Grad-CAM, comparison
├── estimators/               checks the parameter estimators against the ground truth
├── decision/                 decision engine + its unit tests
├── simulation/               end-to-end goodput simulation
├── results/                  features, SVM predictions, estimator and simulation outputs
├── presentation/             interactive defence deck (HTML)
├── cases/                    the four 3D jamming scenarios (three.js)
├── report/                   final report
└── assets/                   images used in this README
```

## Getting started

```bash
git clone https://github.com/OussamaAKHAIL/Chameleon.git && cd Chameleon
python -m venv .venv
.venv\Scripts\activate                # Windows  (Linux/macOS: source .venv/bin/activate)
pip install -r requirements.txt
```

**1. Generate the data** (about 30 s each; written to `data/` and `generators/test_data/data/`, both git-ignored):

```bash
python generators/training_data/verify_generator.py   # optional: checks the physics against the labels
python generators/training_data/build_dataset.py      # training set  -> data/jamming_v1/
python generators/test_data/make_test_sets.py         # 5 independent test scenarios
```

**2. Train and evaluate the models**:

```bash
cd svm && jupyter notebook "SVM model.ipynb"        # about 1-2 min end to end
cd cnn && jupyter notebook cnn_jamming_classifier.ipynb
```

**3. Estimators, decision engine, simulation** (they read `results/`):

```bash
python estimators/validate_estimators.py   # -> results/estimators.md, estimators.png
python decision/engine.py                  # engine scored on the validation predictions
python simulation/run.py                   # -> results/sim/ (goodput table and figures)
```

## Authors

- **Oussama AK-HAIL** · [@OussamaAKHAIL](https://github.com/OussamaAKHAIL)
- **Anass KRIM** · [@anasskrim61-wq](https://github.com/anasskrim61-wq)

Supervised by **Pr. Karim EL MOKHTARI**. FST Tanger, Université Abdelmalek Essaâdi, 3rd year GEMI.

## License

Released under the [MIT License](LICENSE).
