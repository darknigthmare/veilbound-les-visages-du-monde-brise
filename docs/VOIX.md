# Voix françaises · Les Heures de Velmora

Les 175 répliques correspondent à des textes originaux du jeu, synthétisés avant publication avec Piper. Les personnages sont interprétés à partir de deux modèles français, avec des variations de débit et de registre. Les extraits couvrent notamment le prologue, les huit scènes du Théâtre, les habitants, les serments, la découverte des caveaux et les conclusions.

## Écouter et régler

Dans **Commandes → Lecture**, essayez un extrait ou désactivez les voix françaises indépendamment des ambiances. Le réglage est conservé dans le profil. Le son général coupe aussi les voix. Le texte des scènes reste affiché. Les phrases variables peuvent être lues par une voix française locale du navigateur quand elle existe. Le jeu ne transmet aucun texte à un service distant pour cette lecture.

## Sources et crédits

- [Piper, modèle fr_FR-siwis-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/siwis/medium/MODEL_CARD). Junichi Yamagishi, Pierre-Edouard Honnet, Philip Garner et Alexandros Lazaridis, [The SIWIS French Speech Synthesis Database, 2016](https://doi.org/10.7488/ds/1705), University of Edinburgh, Centre for Speech Technology Research, 2017. La fiche du modèle indique la licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) pour le corpus.
- [Piper, modèle fr_FR-gilles-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/gilles/medium/MODEL_CARD). Corpus [CSS10 français](https://www.kaggle.com/datasets/bryanpark/french-single-speaker-speech-dataset), lectures LibriVox par Gilles G. Le Blanc. La fiche du modèle indique [CC0](https://creativecommons.org/publicdomain/zero/1.0/) pour le corpus.

Les auteurs des corpus ne participent pas à la création du jeu. Les modèles et les corpus restent hors de la distribution. Les opérations sur les voix de synthèse comprennent la réduction des silences, le réglage de la vitesse, le rééchantillonnage, la normalisation des crêtes et l’encodage MP3 mono à 22 050 Hz et 64 kbit/s.

## Intégration

La banque `assets/doublage.js` associe les textes aux extraits encodés en base64. Elle est chargée de façon asynchrone sur le site et intégrée au HTML autonome. Un changement de réplique annule la lecture précédente et invalide tout décodage en attente. Le lecteur ne conserve que la piste active en PCM. Sur les portraits du Théâtre, l’amplitude aide à choisir une pose de parole. Le mode mouvement réduit conserve un visage fixe.

Les [tests de la banque](../tests/heures.test.mjs) contrôlent les entrées, la couverture de plusieurs parcours et l’annulation du décodage. Pour modifier un texte joué, ajustez également la clé et le fichier sonore associé, puis reconstruisez le HTML et vérifiez le mode hors connexion.
