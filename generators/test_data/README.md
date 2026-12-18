# test_data — ensembles de test indépendants et volontairement variés

Construit **5 ensembles de test synthétiques séparés**, chacun avec la même physique que le
générateur d'entraînement mais dans des *conditions différentes*, pour que le modèle de type de
brouilleur à 5 classes soit jugé sur plus qu'une copie de sa distribution d'entraînement. Chaque
ensemble contient toujours les 5 classes (none / spot / sweep / pulse / barrage).

## Les scénarios

| Ensemble | Graine | Ce qui change par rapport à l'entraînement |
|---|---|---|
| `S1_nominal` | 101 | rien — mêmes plages, nouvelle graine (référence dans la distribution) |
| `S2_weak_jammers` | 202 | SNR faible (0–8 dB) **et** JSR faible (−5…6 dB) : brouilleurs à peine au-dessus du bruit |
| `S3_strong_clean` | 303 | SNR élevé (18–25 dB) et JSR élevé (15–25 dB) : brouilleurs forts, faciles |
| `S4_wideband_ofdm` | 404 | signaux larges surtout OFDM, spots larges, balayages rapides, impulsions larges à fort rapport cyclique |
| `S5_narrow_qpsk` | 505 | signaux étroits surtout QPSK, spots très étroits, bruit balayé lent, impulsions étroites à faible rapport cyclique |

Seules les **plages du signal propre / du brouilleur / des puissances** changent (via des surcharges
de `SimConfig`). `fs`, `nfft`, `hop`, `n_time` sont fixes, donc chaque trame reste un
spectrogramme 128×256 et le modèle entraîné s'applique sans modification.

## Ce qui est sauvegardé (un dossier par scénario, sous `data/`)

| Fichier | Contenu |
|---|---|
| `iq.npy` | complex64 `(N, 16448)` — le signal **en bande de base brut** `r = s + j + w` (puissance unitaire), ce que le récepteur échantillonne |
| `labels.csv` | une ligne par trame : vraie classe + paramètres physiques (SNR, JSR, JNR, …) |
| `config.json` | la `SimConfig` complète du scénario et ses surcharges |

`data/scenarios.json` liste tous les scénarios et leurs surcharges.

L'IQ brut est l'entrée de l'étape de prédiction ; le spectrogramme STFT et les 22
caractéristiques y sont calculés (partie 7 de `../../svm/SVM model.ipynb`), donc tout le
chemin « signal brut → prétraitement → prédiction » est explicite.

## Exécution

```powershell
.venv\Scripts\python.exe github\generators\test_data\make_test_sets.py
.venv\Scripts\python.exe github\generators\test_data\make_test_sets.py --per-class 40
.venv\Scripts\python.exe github\generators\test_data\make_test_sets.py --only S2_weak_jammers
```

Par défaut `--per-class 60` → 300 trames par scénario (~39 Mo d'IQ chacun). `data/` est
ignoré par git ; on peut le régénérer à tout moment (entièrement reproductible à partir des graines).
