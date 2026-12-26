# Les caveaux de Velmora · 1.5.0

Dans les six régions au-delà de l’Atelier, une petite porte cerclée d’or renferme une voix écartée des registres. Le masque enchâssé dans la porte sert de clef. L’Atlas donne le lieu et le visage attendu. On peut descendre avant ou après la victoire locale, dès que le chemin et le visage sont disponibles.

Chaque caveau comprend trois salles reliées par un passage automatique. La première enseigne le geste, la deuxième invite à en prévoir les conséquences et la troisième en combine les effets. Les trois diamants au-dessus de l’illustration signalent les salles résolues. Le chapitre final de chaque caveau change en Nouvelle partie + dès Éclipse I.

## Les six descentes

| Lieu | Entrée | Clef | Ce que vous allez manipuler |
|---|---|---|---|
| Cité des Cloches | Maison au sud de l’autel du Garde, case 8,17 | Garde-Cloche | Au beffroi sans battant, les cloches valent différents nombres de coups. Atteignez le total gravé sans répéter la même cloche deux fois de suite. |
| Forêt Renversée | Bosquet sud avant le ravin, case 9,19 | Phalène Lunaire | Au jardin suspendu, une graine change aussi ses deux voisines. Aux extrémités, elle n’en modifie qu’une. Faites apparaître toutes les fleurs. |
| Marais aux Mille Reflets | Cabane nord avant le lac, case 7,6 | Crapaud des Profondeurs | Dans la cale des reflets, chaque vanne transfère autant d’eau que possible. Dosez les trois bassins selon la marque de flottaison. |
| Forge des Géants | Four nord après le premier mur fissuré, case 21,6 | Horloger Fendu | À la fabrique de minuit, chaque aiguille avance d’un quart de tour et fait reculer ses voisines. Alignez toutes les aiguilles sur le douze. |
| Archives des Noms Morts | Rayon sud derrière la cloison d’âme, case 33,18 | Spectre des Archives | Au rayon des ratures, une couture échange deux pages voisines. Reconstituez le mot gravé sans perdre les lettres déjà bien placées. |
| Palais du Visage Unique | Chapelle nord entre la brèche et le pont, case 49,5 | Anonyme | Dans les Deux Captifs, guidez l’Anonyme et son reflet jusqu’à l’étoile. Les deux vont en sens opposés. Appuyez l’un contre un mur pour déplacer l’autre seul. |

## Commandes et indices

- Approchez la porte et activez **Interagir** ou **Agir**. Un mauvais visage révèle l’indice et laisse la porte en place.
- Sur écran tactile, touchez les commandes des mécanismes sous le tableau. La bande du bas permet d’annuler le dernier geste, de réinitialiser la salle, d’obtenir un indice et de sortir.
- Au clavier, parcourez les commandes avec les flèches ou vos touches de direction. Confirmez avec Entrée, Interagir ou Attaque. Le raccourci du don demande un indice. Échap quitte la salle.
- À la manette, utilisez la croix, A pour agir, X pour l’indice et B pour sortir.
- Toutes les règles restent lisibles sans son. La surface textuelle reprend le nom de la salle, la règle, les positions et les actions. Au Palais, elle numérote les cases de 1 à 15 sur trois rangées de cinq. En mouvement réduit, les mécanismes gardent leurs états sans oscillation.
- L’indice calcule un geste depuis l’état réel du plateau. En cas d’impasse ou après 64 gestes dans la même salle, annulez un ou plusieurs gestes ou réinitialisez cette salle. Les salles déjà franchies restent ouvertes. Une énigme n’enlève ni vie ni stabilité.

## Récompenses et reprise

Une voix se libère à la fin de chaque descente. La première victoire de la campagne donne accès à la **Cape d’Éclipse** dans Pause puis Équipement. Chaque caveau donne deux éclats une seule fois par cycle. Au total, douze éclats peuvent ainsi financer des éveils. Relire le témoignage et rejouer les énigmes ne rapportent aucun éclat supplémentaire. Les six découvertes disposent d’un compteur indépendant dans l’Atlas. Les 37 étapes de campagne et les sept refuges gardent leur sens.

Le jeu enregistre le numéro de salle et le journal des gestes après chaque action valide. Une reprise depuis l’intérieur replace l’Anonyme à la porte et rouvre le plateau. Sortir volontairement permet de revenir plus tard avec le bon masque. Le point de couture du monde reste inchangé. Si le navigateur refuse l’écriture, un avertissement demande de garder la partie ouverte. Chaque emplacement de Nouvelle partie + garde ses propres gestes et ses récompenses.

## Pistes pour la vérification

Les [tests dédiés](../tests/vaults.test.mjs) parcourent les 18 salles de la campagne et les six variantes d’Éclipse. Ils rejouent les gestes après rechargement, contrôlent les impasses, les entrées, les gains uniques et l’isolation des emplacements. Les scénarios placent directement le personnage aux entrées.

<details>
<summary>Solutions de référence pour reproduire les tests</summary>

Numérotez les commandes des mécanismes de gauche à droite à partir de **1**, sans la rangée des outils. Chaque chiffre représente un appui. Les colonnes I et II restent communes à tous les cycles.

| Région | I | II | III | III en Éclipse |
|---|---|---|---|---|
| Cité | 13 | 123 | 323 | 13131 |
| Forêt | 13 | 23 | 123 | 134 |
| Marais | 14 | 262636 | 1454145 | 145454145 |
| Forge | 13 | 23444 | 11255 | 11333555 |
| Archives | 132 | 2134321 | 121435432 | 1232143254321 |
| Palais | 344 | 424423 | 13413431132 | 113123124 |

</details>

[Retour à la bible](BIBLE_JEU.md) · [Avancement](PROGRESSION.md) · [Illustrations](ILLUSTRATIONS.md)
