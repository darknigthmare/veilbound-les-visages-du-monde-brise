# VEILBOUND · Suivi du développement 1.10.0 · Les Sentiers oubliés

**38 critères sur 40 sont couverts, soit 95 %.** Les deux points partiels concernent l’identification des dons par des joueurs à l’aveugle et la campagne sur matériel réel. Les nouveautés de la 1.10.0 enrichissent des lignes déjà couvertes. Le dénominateur historique reste à 40.

Deux mesures coexistent. Ce document suit **le développement** au regard des neuf sections de la [bible du jeu](BIBLE_JEU.md). L’Atlas de Velmora suit **une sauvegarde** sur 37 étapes. Finir l’histoire, compléter sa collection et terminer le développement répondent à trois questions différentes.

## Comment lire les chiffres

Cette grille est une traduction éditoriale des règles et critères de la bible en 40 vérifications. Chaque ligne compte une fois, quel que soit le coût de réalisation. Une ligne **livrée** remplit le critère écrit avec une preuve dans les sources, les ressources ou les tests. Une ligne **partielle** comporte une lacune explicitée. Une ligne **à faire** désigne un travail absent ou un contrôle restant à exécuter. « Livré » désigne ici le contenu du dépôt.

La couverture stricte vaut **100 × critères livrés / critères du périmètre**. Les lignes partielles ne rapportent aucune fraction de point. L’indicateur mesure la couverture fonctionnelle et artistique, sans estimer la durée restante, le taux de réussite des tests ou la qualité ressentie. Les extensions du [cahier d’auteur](VELMORA.md) restent hors du calcul.

| Section de la bible | Livrés | Partiels | À faire | Total | Couverture |
|---|---:|---:|---:|---:|---:|
| 1 · Périmètre | 2 | 0 | 0 | 2 | 100 % |
| 2 · Piliers | 4 | 0 | 0 | 4 | 100 % |
| 3 · Boucle d’aventure | 4 | 0 | 0 | 4 | 100 % |
| 4 · Formes et règles | 4 | 0 | 0 | 4 | 100 % |
| 5 · Monde, progression et récit | 5 | 0 | 0 | 5 | 100 % |
| 6 · Combat et zones | 4 | 0 | 0 | 4 | 100 % |
| 7 · Images, son et interface | 7 | 1 | 0 | 8 | 87,5 % |
| 8 · Contrôles et persistance | 6 | 0 | 0 | 6 | 100 % |
| 9 · Production et validation | 2 | 1 | 0 | 3 | 66,7 % |
| **Ensemble** | **38** | **2** | **0** | **40** | **95 %** |

## Grille des 40 critères

Les noms de fonctions renvoient à [game.js](../game.js). Les preuves **Campagne**, **Mobile** et **Distribution** renvoient aux [scénarios du moteur](../tests/campaign-runtime.test.mjs), aux [contrats tactiles](../tests/mobile-contract.test.mjs) et aux [contrôles des fichiers livrables](../tests/tooling.test.mjs). Les scénarios du moteur utilisent un [navigateur simulé](../tests/runtime-helper.mjs). Ils peuvent placer directement le héros sur une cible ou imposer des dégâts. Ils vérifient les changements d’état. La difficulté d’un combat et le confort des commandes nécessitent une partie jouée.

| ID | Critère | État | Preuve et condition de clôture si nécessaire |
|---|---|---|---|
| 1.1 | Lancer l’aventure 2D dans un navigateur sans moteur externe | Livré | [Canvas 1280 × 720](../index.html), boucle `Game.loop` et rendu `renderWorld`. |
| 1.2 | Distribuer un fichier autonome avec images, styles et code | Livré | [Générateur](../scripts/lib/standalone.mjs), contrôle de chaque WebP embarqué dans Distribution. |
| 2.1 | Changer à la fois l’identité, la mobilité et l’attaque | Livré | `MASKS`, `switchMask`, `Player.speed` et `Player.attack`. |
| 2.2 | Faire dépendre une réponse sociale et une récompense du visage | Livré | `interactNPC` distingue Garde et Corneille. `crow_reward` limite le don à une fois. |
| 2.3 | Faire consommer et récupérer une réserve de stabilité | Livré | `spendPower`, `Player.update` et `forceMaskBreak`. |
| 2.4 | Rendre le retour dans chaque région utile au-delà du ramassage d’objets | Livré | `WITNESSES`, `interactNPC`, `journalText` et cinq tests de reprise dans Campagne. Après le choix, la Tisseuse à l’Atelier et le Trône muet au Palais livrent l’épilogue. |
| 3.1 | Présenter le conflit, donner le premier objectif et reprendre une introduction interrompue | Livré | `introSlides`, `finishIntro`, `getObjective`, Campagne. |
| 3.2 | Franchir les portails dans l’ordre et retrouver l’Atelier | Livré | `buildHub`, `interact`, `openReturnPortal`, Campagne. |
| 3.3 | Reporter les découvertes de la partie dans un atlas consultable | Livré | `atlasRegions`, `progress`, `openAtlas`, `selectRegion` et `syncAccessibility`. Décompte ci-dessous. |
| 3.4 | Répéter en sécurité chaque geste avant une épreuve sous pression | Livré | [Gestes](GESTES.md) ouvre un double des sept seuils. Traversées au clavier et au toucher émulé, puis rechargement à 7/7. [Tests d’isolement](../tests/practice.test.mjs). |
| 4.1 | Acquérir les sept masques en plus de l’Anonyme | Livré | Six sanctuaires, Corneille à la première victoire. `unlockMask`, `bossDefeated`, Campagne. |
| 4.2 | Réserver la porte, la herse, le vide, l’eau et la cloison aux bons états | Livré | `tileSolid`, `switchMask` et tests de la herse, du Spectre et des portes du Palais. |
| 4.3 | Conserver la brèche et le pont réparé à la reprise | Livré | `breakNearby`, `repairNearby`, `applyWorldChanges` et test de la Forge. |
| 4.4 | Retrouver un sol sûr en cas de rupture ou de phase expirée | Livré | `checkFooting`, tests de rupture avec Garde, Phalène, Crapaud et Spectre, puis fin de phase dans la cloison. |
| 5.1 | Construire les sept cartes et leurs rencontres | Livré | `MAP_BUILDERS`, test de continuité du terrain après ouverture des seuils. |
| 5.2 | Relier cinq Sceaux et six gardiens à la progression | Livré | `BOSS_INFO`, `bossDefeated` et Campagne. Le Conservateur ne remet aucun sixième Sceau. |
| 5.3 | Retrouver et relire cinq souvenirs distincts | Livré | `MEMORY_LORE`, `collectPickups`, `renderJournal`, [cinq peintures](../assets/journal.webp) et test du journal. |
| 5.4 | Financer sept éveils avec les onze coffres | Livré | 65 éclats disponibles dans les coffres pour 35 requis. `purchaseUpgrade` et reprise après sept achats dans Campagne. |
| 5.5 | Choisir une des trois fins et retrouver son épilogue | Livré | `startEndingChoice`, `finishEnding`, `ENDING_EPILOGUES`, reprise des trois branches dans Campagne. |
| 6.1 | Proposer neuf familles ordinaires et six comportements de gardiens | Livré | `ENEMY_STATS`, `updateBoss`, de `bossMarshal` à `bossConservator`. |
| 6.2 | Limiter le combat des gardiens à leur arène | Livré | `playerInsideBossArena`, protection contre les dégâts à distance hors arène et test de sortie face au Maréchal. |
| 6.3 | Borner les effets continus et les récompenses d’invocation | Livré | `applyControl`, `updatePuddles`, `enemyDefeated`, tests du poison et des gains uniques. |
| 6.4 | Annoncer chaque attaque dangereuse et vérifier sa réponse sans son | Livré | Axe, portée, durée et réponse restent visibles pendant la métamorphose. Contrôle muet de 18 phases préparées avec esquive dans Chromium sur deux formats. [Tests d’impact](../tests/signals.test.mjs). |
| 7.1 | Donner une silhouette et un visage aux huit formes | Livré | [Corps](../assets/actors.webp) et [masques](../assets/masks.webp). |
| 7.2 | Fournir des planches pour adversaires, personnages, objets et reliques | Livré | [Rencontres](../assets/foes.webp), [objets et personnages](../assets/items.webp), [reliques](../assets/relics.webp). |
| 7.3 | Distinguer visuellement les lieux, les sols et les murs | Livré | [Panoramas](../assets/world.webp), [sols](../assets/floors.webp), [murs](../assets/walls.webp) et `THEMES`. |
| 7.4 | Illustrer le titre, les quatre temps du prologue et les trois dénouements | Livré | [Titre](../assets/dusk.webp), [prologue](../assets/cinema.webp), [conclusions](../assets/ends.webp). |
| 7.5 | Afficher vie, stabilité, objectif et état du son | Livré | `renderHUD`, `renderTitle`, `AudioEngine.toggle` et interface textuelle. |
| 7.6 | Reconnaître la forme par sa gestuelle dans toutes les directions | Livré | `Player.motionPose` dirige la marche, la frappe, la ruée et le changement de masque. [Tests des 64 combinaisons](../tests/animation.test.mjs), 216 poses effectivement parcourues. |
| 7.7 | Identifier chacun des huit visages par le seul timbre de son don | Partiel | [Oreille](GESTES.md) propose deux séries de huit dons et la liste des timbres confondus. La comparaison de cinq positions et le mono sont vérifiés dans Chromium. Il reste à faire écouter les dons à des joueurs. |
| 7.8 | Donner une ambiance sonore propre aux sept lieux | Livré | `AudioEngine.updateAmbience` module souffle et accents selon le lieu. Le danger réduit le niveau à 22 %. [Tests audio](../tests/ambience.test.mjs) sur sept lieux, transitions, silence et reprises. |
| 8.1 | Piloter déplacement, combat et changement de masque au clavier et à la manette | Livré | `axis`, `pollGamepad`, `actionPressed` et `handleMaskInput`. Validation physique distincte en 9.3. |
| 8.2 | Prévoir les commandes tactiles en paysage et une consigne en portrait | Livré | [Boutons](../index.html), [styles](../styles.css), `setupTouch` et Mobile. |
| 8.3 | Proposer une interface textuelle et atténuer secousses et flashes | Livré | `syncAccessibility`, `renderWorld`, `drawLighting` et préférence de mouvement réduit. La navigation spatiale au lecteur d’écran reste à éprouver. |
| 8.4 | Migrer les sauvegardes et reprendre une copie si le JSON est illisible | Livré | `normalizeSave`, `readSave`, tests de migration, de copie et de stockage saturé. |
| 8.5 | Reprendre au point de couture et préserver les récompenses après une défaite ou une victoire | Livré | `continueGame`, `restartArea`, tests du miroir, des morts et de la fermeture après gardien. |
| 8.6 | Remapper les commandes et agrandir séparément le texte | Livré | Depuis Commandes, réglages indépendants de lecture et de mouvement, affectation clavier, conflits et réinitialisation. [Tests des préférences](../tests/accessibility.test.mjs). |
| 9.1 | Relier les capacités, les gardiens, les accès et les fins à leurs conditions | Livré | Tables des sections 4 et 5 de la [bible](BIBLE_JEU.md), et inventaire par région ci-dessous. |
| 9.2 | Rendre la validation locale reproductible | Livré | [Scripts npm](../package.json), [contrôles](../scripts/check-source.mjs), Campagne et Distribution. |
| 9.3 | Confirmer l’apprentissage et la campagne sur les dispositifs réels | Partiel | Parcours en émulation tactile, retrait et reconnexion de manette simulés, diagnostic local sur 180 intervalles et essai de 16 entrées. Téléphone et manette physiques à tester de l’introduction à la fin, sans préparation des états. |

## Ce que compte l’Atlas de Velmora

Le calcul `Game.progress()` reconstruit le total depuis les données de la partie. Les 37 étapes comprennent **7 masques + 7 éveils + 6 gardiens + 5 souvenirs + 11 coffres + 1 décision finale**. L’Anonyme est disponible au départ. Les Sceaux sont déjà comptés à travers leurs gardiens. Une seule conclusion complète la partie. Les deux autres restent des alternatives, sans pénaliser une sauvegarde à 100 %.

| Lieu | Masques gagnés | Gardiens | Souvenirs | Coffres | Éclats des coffres |
|---|---:|---:|---:|---:|---:|
| Atelier | 0 | 0 | 0 | 0 | 0 |
| Cité | 2 | 1 | 1 | 2 | 9 |
| Forêt | 1 | 1 | 1 | 2 | 10 |
| Marais | 1 | 1 | 1 | 2 | 10 |
| Forge | 2 | 1 | 1 | 2 | 12 |
| Archives | 1 | 1 | 1 | 2 | 14 |
| Palais | 0 | 1 | 0 | 1 | 10 |
| **Total** | **7** | **6** | **5** | **11** | **65** |

Une arrivée au dénouement avec les sept masques, les six victoires et une décision finale vaut **14/37** avant les acquisitions facultatives. Les sept éveils, onze coffres et cinq souvenirs apportent les 23 étapes restantes. Les points de vie supplémentaires et les faveurs des habitants ne sont pas inclus dans cet indicateur.

Les [cinq témoignages](BIBLE_JEU.md#les-cinq-témoignages-facultatifs) complètent les pages existantes du journal. Après la victoire locale et la découverte du souvenir, `regionHint` donne le nom du témoin et le visage attendu. `regionInfo` signale ensuite le témoignage recueilli. Le compteur demeure à **37 étapes** avec ou sans ces voix.

## Inventaire artistique

Les [36 fichiers WebP](../assets/) contiennent **493 éléments graphiques** selon le découpage de production. Une case d’une planche est une image, même si plusieurs écrans la réemploient. Les icônes de l’application sont exclues. Les huit panoramas de `world` comprennent celui de l’Effacement. Les quatre vues de `hours` illustrent les heures de la journée.

| Fichiers | Éléments | Usage |
|---|---:|---|
| `actors`, `compass` et `masks` | 24 + 16 + 8 | Cinq poses par forme, plus les huit masques |
| `bearings`, `stride` et `duel` | 16 + 80 + 80 | Diagonales, pas, esquives, préparation des attaques, impacts et rituel |
| `ascended`, `crowned` et `rebirth` | 6 + 6 + 8 | Deux mutations par gardien et huit bâtiments |
| `monuments` et `ornaments` | 16 + 16 | Architecture, végétation, matières, éclairages, pièges et carillon |
| `foes` et `items` | 16 + 16 | Neuf familles d’ennemis, six gardiens et la Tisseuse sur la première planche. Objets et personnages sur la seconde |
| `relics` | 8 | Reliques et symboles de progression |
| `floors` et `walls` | 8 + 8 | Matières du sol et des parois |
| `world` | 8 | Panoramas |
| `voices` | 8 | Portraits des huit interlocuteurs |
| `journal` | 5 | Une colonne de cinq peintures pour les pages des souvenirs |
| `dusk`, `title`, `cinema` et `ends` | 1 + 1 + 4 + 3 | Accueil, pause, introduction et épilogues |
| `vaults`, `regalia` et `eclipse` | 6 + 16 + 6 | Caveaux, masques de cérémonie, broches et dernières formes des gardiens d’Éclipse |
| `cast` et `echoes` | 16 + 4 | Expressions et décors du Théâtre |
| `citizens` et `hours` | 16 + 4 | Quatorze habitants, deux animaux et quatre panoramas du cadran |
| `talents` et `allies` | 16 + 8 | Deux voies par visage, quatre portraits et quatre compagnons en chemin |
| `colossi` et `armature` | 6 + 8 | Six tableaux de métamorphose et huit pièces articulées |
| `expressions` et `hunt` | 16 + 9 | Quatre attitudes des quatre compagnons et neuf portraits d’élites |

L’édition 1.5.0 comptait 410 cases dans 28 planches. Les six planches de la 1.6.0 ajoutent 58 cases. Les deux planches de la 1.10.0 ajoutent 25 portraits. L’[inventaire détaillé](ILLUSTRATIONS.md) donne les dimensions et l’ordre de lecture des 36 fichiers.

Le contrôle de distribution vérifie l’intégrité des fichiers et la fidélité de leur inclusion dans le HTML autonome. Il ne suffit pas pour juger un cadrage, une silhouette en mouvement ou un contraste. À chaque changement de planche, contrôler aussi le rendu à la taille du jeu.

### Les Sentiers oubliés · 1.10.0

| Vérification des ajouts | Couverture du contenu |
|---|---|
| Gardiens et seuils | 6 introductions en 3 plans sur 6 et 7 titres sur 7, soit 100 % |
| Bestiaire | 9 familles avec attaque signalée et fiche sur 9, soit 100 % |
| Revers du ciel | 7 énigmes sur 7, chacune testée avec ses 4 départs, soit 28/28 et 100 % |
| Expression | 16 poses sur 16 et 9 portraits sur 9, soit 100 % |
| Essais physiques | Aucun essai documenté sur les trois configurations visées, soit 0/3 et 0 % |

Le [guide des Sentiers](SENTIERS.md) distingue les indices du joueur, les conditions d’obtention et les contrôles techniques. La collection des rosaces va de 0 à 7 et le bestiaire de 0 à 9. Ni l’une ni l’autre ne retire de point aux anciennes parties.

## Priorités suivantes

1. Faire jouer la campagne sans raccourci sur un téléphone Android, un iPhone et un ordinateur avec manette. Noter les reprises, les gestes manqués et les entrées simultanées.
2. Tester les deux séries d’Oreille avec des joueurs sans indications visuelles, au casque et en mono. Relever les paires confondues et les alertes manquées.
3. Observer en combat muet la compréhension des trois phases de chaque gardien. Recueillir le premier mouvement du joueur face à deux menaces.
4. Évaluer les réglages, l’Atlas et la réattribution d’une touche au lecteur d’écran.
5. Mesurer la mémoire et le temps d’image sur des appareils modestes après plusieurs voyages et changements d’orientation.

### Extensions hors décompte

**La treizième maison** est jouable depuis la 1.3.0. Après le souvenir et le témoignage de la Cité, le Garde-Cloche et la Corneille proposent deux destins pour le nom d’Éloi. La décision persiste dans le journal et les trois fins donnent six variantes de retour à la maison. Les [tests de la quête](../tests/house.test.mjs) préservent les 37 étapes. **Les Lendemains** ouvrent sept chantiers facultatifs après une conclusion, avec 21 gestes par partie. La Cité exige aussi le choix pour Éloi. Chaque refuge ajoute une halte, un éclat et un habitant à retrouver. Le compteur `aftermathProgress()` mesure ces chantiers de 0 à 7 indépendamment des 37 étapes. Au septième, revenir à la Tisseuse. Voir [le cahier de Velmora](VELMORA.md) et les [tests de reprise](../tests/aftermath.test.mjs).

### Les Éclipses · 1.5.0

**En pause**, six barres suivent les duos, les caveaux, les scènes ouvertes, les témoins, les refuges et la décision sur Éloi. En Éclipse, la dernière barre suit les six fils. Le dernier tableau du Théâtre s’ouvre uniquement en Éclipse, ce qui limite la campagne initiale à sept scènes sur huit. Le tableau distingue le contenu d’une partie des critères de livraison. Les 37 étapes restent comparables d’une sauvegarde à l’autre et les 40 critères gardent leur définition.

| Système | Étendue dans le jeu | Vérification |
|---|---|---|
| Duos | 28 paires, 56 ordres possibles, découverte enregistrée au premier déclenchement | [Coût, ordre, délai et reprise](../tests/loom.test.mjs) |
| Caveaux | 6 portes, 18 salles et 6 variantes de dernière salle dans les Éclipses | [Parcours et annulation](../tests/vaults.test.mjs) |
| Théâtre | 8 scènes, 34 répliques par parcours complet du répertoire, 4 personnages et 16 expressions | [Embranchements, sous-titres et voix locales](../tests/echoes.test.mjs) |
| Équipement | 8 broches, 5 tenues, 4 traces, 2 finitions par masque | [Guide et déverrouillage](EQUIPEMENT.md) |
| Nouvelle partie + | 3 Éclipses, 6 gardiens par cycle, 6 fils secrets par Éclipse | [Héritage et séparation des sauvegardes](../tests/cycle.test.mjs) |

### Les Heures de Velmora · 1.6.0

| Nouveauté | Ce que l’on peut accomplir | Comment le vérifier |
|---|---|---|
| [Journée et tournées](HEURES.md) | Observer quatre périodes par jour, rencontrer quatorze habitants et remettre sept plis. | `hourInfo`, `meetLocal` et `mailCount`. Prendre un pli, changer de période et reprendre avant la remise. |
| [Talents](TALENTS.md) | Répartir au maximum quatre points par visage entre deux voies de trois rangs. Les 48 talents sont accessibles par réattribution. | [Épreuves, plafonds, retrait et Éclipse](../tests/talents.test.mjs) |
| [Compagnons](COMPAGNONS.md) | Recruter quatre partenaires. Pour chacun, retrouver deux indices puis choisir une des deux issues du serment. | [Affinités, soutien et huit issues](../tests/companions.test.mjs) |
| [Colosses](COLOSSES.md) | Utiliser six socles par arène. Vaincre après trois récoltes dans la même tentative permet de gagner une des six couronnes. | [Ruptures, effets, victoire et reprise](../tests/titans.test.mjs) |
| [Images](ILLUSTRATIONS.md) et [voix](VOIX.md) | Observer les ombres, les reflets et l’automate articulé. Écouter les dialogues préenregistrés par synthèse française, avec les sous-titres. | Comparer aube et nuit, tester le mouvement réduit puis couper les voix sans couper les effets. |

Dans **Pause → Heures**, `cityLedger()` affiche quatre compteurs indépendants. Les sept tournées, quatre serments et six couronnes comptent les objectifs terminés. Les 24 maîtrises comptent les trois épreuves supplémentaires de chacun des huit visages disponibles. Retirer un talent laisse la maîtrise acquise. Dans une Éclipse, le compteur retrouve les épreuves héritées à mesure que le joueur récupère les masques.

Les tournées, talents, serments et couronnes sont facultatifs. Une partie à 37/37 conserve son résultat après la mise à jour. Pour comparer deux parties, indiquer également l’Éclipse et les objectifs annexes visés. Les points réattribuables ne mesurent pas la complétion d’une collection.

### Lumières de Velmora · 1.7.0

Les [huit effets de rendu](LUMIERES.md) enrichissent les sept régions. Les tests de la passe graphique et des gerbes s’ajoutent aux contrôles de la campagne. Les épreuves de lecture sans son et les vérifications sur appareils physiques restent ouvertes. Le passage sur WebGL 2 laisse donc la couverture à **36/40**. Aucune étape de l’Atlas et aucun compteur facultatif ne changent.

### Les Sept Gestes · 1.8.0

Le joueur retrouve les pourcentages de **sa partie** dans l’Atlas et la pause. Pour chaque famille, le compteur divise les objectifs accomplis par le nombre d’objectifs du groupe. L’Atlas additionne les 37 étapes avant de calculer son taux global. L’entraînement des sept gestes et les deux meilleurs scores d’Oreille sur huit restent indépendants. Une sauvegarde ancienne conserve ses acquis et commence sans répétitions validées.

### Les Carillons du ciel · 1.9.0

[Le carnet](CARILLONS.md) additionne trois coques de porcelaine et quatre airs par région, soit 7 × 7 = 49 objectifs. Les quatre airs dépendent du ciel. Pour obtenir 100 % dans une région, briser ses trois coques puis entendre chacun des quatre timbres, dans l’ordre voulu. La sauvegarde enregistre 21 indicateurs de destruction et 28 indicateurs de découverte par cycle. Aucune découverte ne réduit le 37/37 déjà obtenu.

Les tests [de combat](../tests/combat-arts.test.mjs), [de mouvement](../tests/motion19.test.mjs), [du carnet](../tests/chimes.test.mjs), [du son](../tests/sound-space.test.mjs) et [du rendu](../tests/rendering.test.mjs) accompagnent les cinq chantiers. Les comparaisons de pixels et d’audio disposent de mesures séparées dans l’[audit](../AUDIT.md).

### Mise à jour du suivi

À chaque version, exécuter `npm run build` puis `npm run qa`. Conserver les identifiants de critères, renseigner la preuve des changements d’état, recompter les lignes de chaque section et recalculer la couverture globale à partir des effectifs. Les résultats du navigateur et de la publication ont leur propre [registre de validation](../AUDIT.md).
