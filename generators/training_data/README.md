# Jeu de données synthétique de brouillage RF

## Exécution (Windows)

```
cd generators/training_data
pip install -r requirements.txt
python verify_generator.py        # 5 s: measures SNR/JSR/bandwidths against the labels
python build_dataset.py           # ~30 s: 3000 frames (600 per class), ~190 MB
python check_dataset.py           # prints balance checks, saves check_examples.png
```

Le jeu de données est écrit dans `data/jamming_v1/` à la racine du dépôt, d'où qu'on lance le script ;
`check_examples.png` est écrit à côté des scripts.
`data/` est dans `.gitignore` : le fichier de spectrogrammes fait ~190 Mo, au-delà de la limite de 100 Mo
par fichier de GitHub, et n'importe qui peut le reconstruire à l'identique en 30 s à partir de la graine.

Options : `--per-class 1000` (plus grand), `--save-iq` (garde aussi l'I/Q brut, +130 Ko par trame),
`--seed 7` et `--out data/test_seed7` (un ensemble de test indépendant).

Chargement :
```python
X = np.load("data/jamming_v1/spectrograms.npy", mmap_mode="r")   # (N, 128, 256) float16, dB
labels = pd.read_csv("data/jamming_v1/labels.csv")                # class, split, SNR, JSR, ...
```

## Fichiers

| Fichier | Rôle |
|---|---|
| `rf_jamming_generator.py` | la physique : signal propre, 4 brouilleurs, bruit, STFT |
| `build_dataset.py` | boucle sur les exemples, écrit `spectrograms.npy`, `labels.csv`, `config.json` |
| `check_dataset.py` | vérifications d'équilibre et de raccourcis + un spectrogramme par classe |
| `verify_generator.py` | mesure chaque trame générée et vérifie qu'elle correspond à ses étiquettes |

## Le modèle de signal

`r[n] = s[n] + j[n] + w[n]`, bande de base complexe, fs = 20 MHz (une tranche de la bande agile,
la bande instantanée d'un frontal SDR large bande typique).

* **s** : notre liaison. QPSK avec impulsions en racine de cosinus surélevé (roll-off 0,2 à 0,5) ou CP-OFDM
  (QPSK/16-QAM), 50/50. Largeur de bande de 10 % à 37,5 % de fs, porteuse, phase et instant symbole
  aléatoires. Deux formes d'onde pour que le détecteur apprenne le brouilleur, pas un modem.
* **w** : bruit blanc gaussien complexe. **Le SNR est dans la bande** (puissance du signal sur le bruit
  dans la propre bande du signal), de 0 à 25 dB.
* **j** : le brouilleur, mis à l'échelle pour un **J/S (JSR) de -5 à +25 dB**, puissance totale sur
  puissance totale, le chiffre standard de guerre électronique à l'entrée du récepteur. Pour le
  brouilleur pulse, le JSR est la puissance **pendant l'émission** (crête) ; la moyenne
  (`jsr_avg_db` = JSR + 10 log10 du rapport cyclique) est aussi sauvegardée.

| Classe | Construction | Paramètres aléatoires |
|---|---|---|
| none | s + w seulement (nécessaire pour la détection) | comme toutes les classes |
| spot | bruit gaussien à bande limitée, 1 à 5 % de fs | largeur, centre ; 50 % du temps centré sur notre canal |
| sweep | FM linéaire en dents de scie, f(t) = f0 + (B/T)(t mod T), porteuse pure ou bruit étroit | étendue 40 à 95 % de fs, 1,2 à 4 périodes par trame, sens, départ |
| pulse | bruit de type spot ou barrage, émis par intermittence | rapport cyclique 0,1 à 0,9, PRI, départ, étroit/large |
| barrage | bruit gaussien à bande limitée, 80 à 95 % de fs | largeur, centre |

Le bruit à bande limitée est synthétisé dans le domaine fréquentiel (valeurs complexes aléatoires sur
les cases FFT voulues, zéro ailleurs, FFT inverse) : bandes parfaitement rectangulaires, sans conception
de filtre.

## Choix de conception défendables

**1. Pourquoi la trame fait 16448 échantillons (0,82 ms).** Ce nombre est choisi pour que le spectrogramme
fasse exactement 128 x 256 sans remplissage : N = nfft + (n_time - 1) x hop. 0,82 ms est plus court que
la durée de palier d'un saut de fréquence tactique typique (quelques ms), donc notre propre signal est
stationnaire dans une trame, et c'est assez long pour contenir au moins 1,2 période de balayage et 3 impulsions.

**2. Pourquoi nfft = 128 (df = 156 kHz, fenêtre de 6,4 µs).** C'est le compromis de l'incertitude
temps-fréquence.
* Le spot le plus étroit (1 % de fs = 200 kHz) occupe encore environ une case, et notre signal (>= 10 % de fs)
  en occupe 13 ou plus, donc « étroit » et « notre canal » ont un aspect différent.
* Pour un chirp de pente k, une fenêtre de L échantillons étale la raie sur k*L/fs^2 cycles/échantillon
  tout en résolvant 1/L. Les deux sont égaux pour **L_opt = fs / sqrt(k)**. Nos pentes de balayage
  donnent L_opt entre 66 et 185 échantillons ; 128 est au milieu, donc les balayages apparaissent comme
  des raies diagonales nettes.

**3. Pourquoi une fenêtre de Hann avec 50 % de recouvrement (hop 64 = 3,2 µs).** Les lobes secondaires de
Hann commencent à -31 dB et décroissent de 18 dB par octave, donc un spot puissant ne fuit pas sur toute
la carte et ne cache pas notre signal (une fenêtre rectangulaire ne donne que -13 dB). Une fenêtre de Hann
périodique à 50 % de recouvrement somme à une constante (COLA), donc chaque échantillon d'entrée a le même
poids : pas d'instant « aveugle » où une impulsion courte pourrait tomber entre deux fenêtres. Un
recouvrement de 75 % doublerait la taille avec des colonnes redondantes.

**4. Les impulsions sont assez longues pour être vues.** Les durées d'émission et de silence font chacune
au moins 3 pas (192 échantillons) : même dans le pire alignement, une fenêtre d'analyse complète tombe
dans chaque impulsion et chaque silence. Les fronts ont un temps de montée en cosinus surélevé de 0,5 µs,
comme un vrai amplificateur, au lieu de marches idéales.

**5. Pas de raccourci par la puissance absolue.** Chaque trame est ramenée à une puissance moyenne unitaire
avant la STFT, donc le CNN ne voit que la *forme* spectrale. `check_dataset.py` montre que la puissance
moyenne des trames vaut 0,00 dB dans chaque classe et que le SNR moyen est le même dans chaque classe.
L'information retirée, la puissance totale au-dessus du plancher thermique, est sauvegardée dans
`rx_power_over_noise_db` : un vrai récepteur connaît son plancher de bruit (kTBF), donc cette « montée du
plancher de bruit » est une caractéristique radiométrique légitime pour la référence SVM ou un modèle de fusion.

**6. Seul un brouillage opérationnellement significatif est étiqueté brouillé.** Le JNR est la puissance du
brouilleur sur le bruit dans la propre bande du brouilleur (jamais plus étroite que la bande de résolution
du spectrogramme, 234 kHz). On exige JNR >= 0 dB. En dessous, le brouilleur élève le plancher de bruit de
moins de 3 dB : il n'est ni une menace ni détectable, et l'étiqueter « brouillé » apprendrait du bruit
d'étiquetage au réseau.

**7. Pourquoi un spectrogramme et pas seulement un spectre.** Dans `check_examples.png`, la ligne du bas
moyenne chaque trame dans le temps. Le spectre moyen du sweep est un plateau plat, de même forme qu'un
barrage. Seule l'image temps-fréquence montre que le sweep est une raie étroite qui se déplace. De même pour
pulse vs spot : seul l'axe du temps montre l'intermittence et le rapport cyclique dont la logique de réaction
a besoin.

**8. Étiquettes pour la logique de réaction.** En plus de la classe, chaque ligne contient `footprint`
(narrow / wide / swept), le centre et la largeur de bande du brouilleur, `sig_overlap_frac` (quelle part de
notre canal il couvre), la période et la pente du balayage, le rapport cyclique, la PRI et la largeur des
impulsions. La bifurcation pulse de la note de concept (rapport cyclique faible vs élevé, étroit vs large)
peut être apprise ou vérifiée directement à partir de ces colonnes.

## Vérifié, pas supposé

`verify_generator.py` mesure 300 nouvelles trames : le SNR dans la bande correspond à l'étiquette à 0,26 dB
près (une seule réalisation du bruit, donc une petite dispersion statistique), le JSR à 0,001 dB près, la
puissance des spot/barrage est à 100 % dans la bande étiquetée, la calibration de la STFT à 0,02 dB près, et
la même graine donne exactement la même trame.

## Limites connues (les dire avant que l'enseignant ne les dise)

* **Un barrage couvrant 100 % de la bande ressemble exactement à du bruit thermique** une fois la puissance
  normalisée. C'est pourquoi le barrage couvre 80 à 95 % : les bords non brouillés sont l'indice. Un barrage
  pleine bande n'est détectable que radiométriquement (`rx_power_over_noise_db`).
* Cas les plus difficiles physiquement : barrage ou pulse avec un JNR proche de 0 dB, et une impulsion large
  à rapport cyclique 0,9. Donner l'exactitude en fonction du JSR et du JNR (comme les courbes exactitude vs
  SNR de RadioML), pas un seul nombre.
* Le bruit à bande partielle (5 à 80 % de la bande), les brouilleurs suiveurs/répéteurs, les brouilleurs
  déceptifs et deux brouilleurs simultanés ne sont pas générés.
* Pas de trajets multiples/évanouissements, pas d'effets matériels (déséquilibre IQ, offset DC, bruit de
  phase), et pas de saturation du CAN/CAG. À JSR élevé, un vrai CAN 12 bits pousserait notre signal faible
  dans le bruit de quantification.
* Écart synthétique-réel : valider sur le jeu de données réel Kaggle RF jamming spectral-scan, comme prévu.
