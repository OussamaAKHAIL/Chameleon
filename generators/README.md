# generators — génération de données RF synthétiques

Tout le code qui *crée* des données pour ce projet, au même endroit, séparé par usage.

```
generators/
├── training_data/     le générateur de l'ensemble d'ENTRAÎNEMENT (le modèle apprend dessus)
│   ├── rf_jamming_generator.py   la physique : r = s + j + w, 5 classes, STFT
│   ├── build_dataset.py          construit spectrograms.npy + labels.csv + config.json
│   ├── check_dataset.py          vérifications d'équilibre / de raccourcis
│   ├── verify_generator.py       mesure les trames et les compare à leurs étiquettes
│   └── README.md                 documentation complète du jeu de données
│
└── test_data/         le générateur des ensembles de TEST (le modèle est jugé dessus)
    ├── rf_jamming_generator.py   même physique (copie identique)
    └── make_test_sets.py         construit 5 scénarios DIFFÉRENTS, IQ brut par trame
```

Les deux dossiers utilisent la **même physique** (`rf_jamming_generator.py`). La différence
est le script qui la pilote :

- **training_data** construit un grand ensemble, dans la distribution, avec les plages par défaut.
- **test_data** construit plusieurs ensembles *indépendants* dont les conditions sont décalées
  les unes des autres (brouilleurs faibles vs forts, OFDM vs QPSK, large vs étroit), pour que le
  test ne soit pas simplement « la même distribution une nouvelle fois ». Voir `test_data/` pour la liste.

Le SVM à 5 classes est entraîné dans `../svm/SVM model.ipynb` (le CNN dans `../cnn/`), puis évalué
sur les ensembles de test indépendants dans la partie 7 du même notebook.
