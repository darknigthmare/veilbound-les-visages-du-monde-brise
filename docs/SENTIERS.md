# Les Sentiers oubliés · 1.10.0

Dans l’Atelier, remontez entre les portails jusqu’au mur nord. La première rosace porte la trace des lampes de la Tisseuse. Approchez, utilisez Agir et regardez quelles lampes le ciel vient de changer. La carte donne un repère pour les six autres lieux.

## Retrouver sept médaillons

Chaque passage a quatre gestes. Le premier dépend du ciel à votre arrivée. Aucun geste n’exige d’attendre une météo précise. **Annuler** retire le dernier geste, **Repartir** revient au plateau de départ, **Indice** indique un prochain geste vers la solution et **Sortir** garde votre position dans l’énigme. Au bout de 64 gestes, annulez ou repartez. L’heure de Velmora et les ennemis restent immobiles pendant la réflexion.

| Région | Où chercher | But | Médaillon |
|---|---|---|---|
| Atelier | Mur nord | Allumer quatre lampes en inversant des groupes de flammes | Filigrane |
| Cité | Angle nord-ouest | Obtenir trois et quatre gouttes avec deux bassins | Goutte de cuivre |
| Forêt | Bosquet nord-ouest | Faire mûrir trois pousses ensemble | Pépin de verre |
| Marais | Entre la cabane sud et le lac | Accoster au septième quai à marée basse | Dent du passeur |
| Forge | Premier four sud | Chauffer les deux faces puis refroidir le métal | Écaille de grès |
| Archives | Rayon nord-ouest | Relier les quatre pages dans l’ordre | Ex-libris |
| Palais | Chapelle nord | Aligner les trois reflets d’un vitrail | Lune de poche |

Chaque première résolution donne un éclat. Le dernier médaillon ajoute trois éclats, soit dix au total pour le cycle. Revenir permet de relire la trace. Les médaillons et les fiches du bestiaire ont chacun leur compteur. L’Atlas historique garde ses 37 étapes et les Carillons leurs 49 découvertes.

Le format v2 conserve uniquement les gestes des énigmes inachevées et les marques d’obtention. Après un rechargement, **Continuer** rouvre la rosace en cours. Les séquences trop longues ou invalides sont écartées. Si l’écriture échoue, l’écran le signale. L’état reste jouable en mémoire.

## Lire les neuf élites

Le premier contact révèle une fiche dans **Pause → Souvenirs → Bestiaire**. Utilisez Don, le bouton X de la manette ou le bouton tactile du carnet. Une région déjà libérée révèle aussi ses fiches. Le compteur mesure les connaissances acquises. Il ne prouve pas que le joueur a vaincu les neuf adversaires.

| Région | Adversaire | Attaque | Première parade |
|---|---|---|---|
| Cité | Le Bourdon | Glas | Quitter le cercle avant de revenir au contact |
| Cité | La Fourche | Trident | Reculer pour écarter les trois flèches |
| Forêt | Le Croc de sève | Bond | Faire un pas de côté après la visée |
| Forêt | Le Feu jumeau | Ciseaux | Garder ses distances entre les deux trajectoires |
| Marais | La Vasque | Remous | Sortir de la cible au sol |
| Marais | La Buveuse | Siphon | Esquiver le trait qui draine la stabilité |
| Forge | Le Laminoir | Presse | Passer derrière sa frappe |
| Archives | La Marge | Rature | S’écarter de la marque au sol |
| Archives | Le Découseur | Épingles | Se glisser entre les cinq projectiles |

Un adversaire existant de chaque famille reçoit la spécialité. L’alerte indique où frappera l’attaque. Une seule élite peut préparer sa spécialité à la fois. Après le geste vient un temps de récupération. Le butin conserve la clé de l’adversaire d’origine.

## Voir et entendre les intentions

Les six gardiens entrent en scène en trois plans, du lieu au visage puis à la posture de combat. Pendant les 2,9 secondes de présentation, le monde reste arrêté. Agir ou Attaque permet de passer après le bref délai qui protège contre un double appui. Les sept bandeaux de région laissent la priorité aux menaces. Les accents sonores du seuil et des gardiens utilisent les effets du jeu.

Les portraits d’Ysée, Baran, Lin et Quatre suivent la réplique. Quand une piste décodée est disponible, son énergie commande l’ouverture de la bouche ou du bec. Pour la synthèse locale et les textes sans piste, le rythme et la ponctuation du texte servent de guide. Le mouvement réduit fige une pose par réplique. En conversation, le décor est capturé une fois, puis recalculé si sa taille change ou si une image arrive. La fermeture du dialogue libère la référence à la capture.

## Essais à réaliser sur le terrain

1. Dans Commandes puis Lecture, activer **Tester la manette**. Relâcher le bouton de démarrage de l’essai. Actionner les quatre boutons de façade, LB, RB, Select, Start, les quatre directions de la croix puis celles du stick gauche. Maintenir Start une seconde ou presser Échap pour quitter l’essai. Débrancher la manette pendant l’essai efface les entrées reconnues. Le jeu ne transmet aucun résultat.
2. Sur téléphone Android, iPhone et ordinateur à manette, partir d’un profil vierge. Finir sans modifier la partie, suspendre une rosace, reprendre, changer d’orientation en combat, vérifier les deux commandes simultanées et relire le diagnostic sur 180 images. Noter le matériel, les erreurs, les blocages et le premier geste face aux alertes. L’essai des 16 entrées seul ne valide pas cette traversée.
3. Dans Oreille, faire écouter deux séries mélangées de huit dons à des personnes sans indice visuel, au casque puis en mono. Relever les erreurs par paire, les sons manqués et les corrections nécessaires. Un scénario qui lit la réponse dans le jeu ne mesure pas la reconnaissance humaine.

## Vérification reproductible

Dans le dépôt, exécuter `npm run build` puis `npm run qa`. Les suites ciblées sont [les seuils](../tests/cinema.test.mjs), [les élites](../tests/bestiary.test.mjs), [les rosaces](../tests/secrets.test.mjs) et [les portraits, le décor et les commandes](../tests/expressions.test.mjs). Le [suivi de développement](PROGRESSION.md) garde la distinction entre tests automatiques et essais humains.
