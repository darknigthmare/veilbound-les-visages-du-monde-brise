# Les Sept Gestes · 1.8.0

## Avant d’entrer au Palais

Ouvrez **Pause → Gestes**. Au clavier, la flèche droite ouvre le carnet depuis la pause. La première porte est accessible dès le début. Les six autres leçons s’ouvrent avec le masque correspondant. Sur la fiche d’un nouveau visage, choisissez **Don** pour essayer son passage.

Le double traverse un fragment du véritable plan du Palais, sans ennemi. Les commandes et les obstacles gardent les règles du voyage. Agir permet de reprendre. Une fois sur la rive opposée, Attaque rejoue et Agir continue. Pause quitte l’exercice. La traversée ne dépense aucune ressource de la partie. Les réussites s’inscrivent dans les sept indicateurs `practice_<masque>` du cycle. Les 37 étapes de l’Atlas et les points de talent sont inchangés.

| Visage | Épreuve | Indice | Signature sonore |
|---|---|---|---|
| Anonyme | Aucun seuil imposé | Traverser la cible avec le Fil spectral | Fil tendu |
| Garde-Cloche | Porte | Marcher entre les piliers en gardant ce visage | Cloche aux partiels inharmoniques |
| Corneille | Herse | Diriger la ruée vers les barreaux | Deux battements d’ailes |
| Phalène | Vide | Garder les ailes jusqu’à la rive | Poudre nacrée |
| Crapaud | Eaux | Nager jusqu’à la terre ferme | Trois bulles |
| Colosse | Brèche | Déclencher le séisme contre les fissures | Choc grave et gravats |
| Horloger | Pont | Arrêter le temps au bord de la première dalle | Trois crans mécaniques |
| Spectre | Cloison | Entrer en phase près de l’œil et franchir le voile | Souffle inversé |

## Combat sans le son

Le trait sur la jauge de stabilité indique le coût du don équipé, réduction d’éveil comprise. Un cadran autour du portrait suit la récupération. Les touches tactiles de don, esquive et attaque affichent leur délai. Le bandeau indique le type de menace et le geste conseillé. Il privilégie les menaces qui atteignent la position actuelle puis la plus proche dans le temps. Les autres dessins au sol restent visibles. Le texte et les formes guident aussi quand deux couleurs se ressemblent.

- **Frappe**. Reculez du cercle avant sa fermeture. La cible du coup reste fixée au départ du geste.
- **Charge**. Sortez de l’axe dessiné. Couper la trajectoire dans sa longueur ne suffit pas.
- **Tir et salve**. Décalez-vous ou visez l’intervalle entre deux traits. Un projectile déjà parti ne rejoint le bandeau que si sa trajectoire est libre et le contact prévu dans les 600 prochaines millisecondes.
- **Impact**. Sortez de la zone. Quand deux cercles se croisent, choisissez un appui hors des deux contours.

## Reconnaître les visages à l’oreille

Dans **Commandes → Oreille**, écoutez les huit exemples puis choisissez une série calme ou en combat. Le jeu mélange les huit visages sans remise. Réécouter conserve la question. Après une réponse, passez au son suivant. L’interface montre le total sur huit et le pourcentage. Seuls les deux meilleurs scores locaux sont conservés dans `veilbound_ear_v1`, indépendamment des parties. Couper le son empêche l’épreuve de démarrer.

Les effets sont synthétisés dans Web Audio. Les pas suivent quatre familles de terrain. Les cinq avertissements directionnels limitent les répétitions rapprochées. Le panoramique reste borné et la lecture mono est possible. Les alertes passent avant les effets ambiants. La parade, l’esquive parfaite, l’ouverture d’une brèche, le pont, le portail et la défaite ont des accents propres.

Pour une validation humaine, présenter les huit exemples une fois. Masquer l’écran de jeu, faire nommer chaque son, puis saisir le choix du joueur sans lui souffler la réponse. Répéter avec le fond de combat, varier l’ordre des séries et relever les confusions avant tout nouvel essai. Noter le périphérique, la sortie mono ou stéréo, le volume, les deux scores et la perception des alertes.

## Matières, lumière et mouvement

Les 34 planches peintes restent les sources des 468 images. Les textures d’albédo et les effets de [Lumières de Velmora](LUMIERES.md) servent de base. À la création du contexte WebGL 2, un filtre de Sobel estime des normales et la rugosité des sols et des murs. Les deux cartes RGBA de 1 024 × 512 occupent ensemble 4 Mio. Ce relief dépend de la luminance de la peinture.

Le halo sélectionne jusqu’à 64 sources instanciées. Deux passes de flou à 288 × 176 ou 180 × 110 évitent de flouter le texte. Les normales de l’eau modulent le reflet du ciel et des sources. Le voyageur et les adversaires bénéficient de reflets dessinés. Le miroir garde le secret des six fils.

La lumière portée respecte la découpe des personnages. Les capes, les mèches de certains habitants et les herbes reviennent au repos par ressort amorti. Chaque don possède son propre tracé. Le mouvement réduit écarte les traces décoratives et les oscillations sans modifier la durée des dons. Le mode classique reste jouable quand le contexte graphique manque. Ces solutions donnent du relief à une scène illustrée en 2D. Elles ne supposent ni maillage de peau ni modèle volumétrique du monde.

## Contrôles de régression

- [Exercices et sauvegardes](../tests/practice.test.mjs)
- [Seuils, signaux, changements de masque et collisions](../tests/signals.test.mjs)
- [Timbres, pas et priorités de mixage](../tests/soundscape.test.mjs)
- [Surfaces, eau et lumière](../tests/materials.test.mjs)
- [Couverture de la bible](PROGRESSION.md) et [audit](../AUDIT.md)
