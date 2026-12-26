# VEILBOUND · Suivi du développement 1.2.0

**33 critères sur 40 sont couverts, soit 82,5 %.** Cinq sont partiels et deux restent à faire. Les cinq régions à Sceau ont désormais un témoin qui enrichit le journal après la victoire. Les écarts concernent l’apprentissage des gestes, la lisibilité du combat, l’animation, le son, les réglages et les essais sur appareils physiques.

Deux mesures coexistent. Ce document suit **le développement** au regard des neuf sections de la [bible du jeu](BIBLE_JEU.md). L’Atlas de Velmora suit **une sauvegarde** sur 37 étapes. Finir l’histoire, compléter sa collection et terminer le développement répondent à trois questions différentes.

## Comment lire les chiffres

Cette grille est une traduction éditoriale des règles et critères de la bible en 40 vérifications. Chaque ligne compte une fois, quel que soit le coût de réalisation. Une ligne **livrée** remplit le critère écrit avec une preuve dans les sources, les ressources ou les tests. Une ligne **partielle** comporte une lacune explicitée. Une ligne **à faire** désigne un travail absent ou un contrôle restant à exécuter. « Livré » désigne ici le contenu du dépôt.

La couverture stricte vaut **100 × critères livrés / critères du périmètre**. Les lignes partielles ne rapportent aucune fraction de point. L’indicateur mesure la couverture fonctionnelle et artistique, sans estimer la durée restante, le taux de réussite des tests ou la qualité ressentie. Les extensions du [cahier d’auteur](VELMORA.md) restent hors du calcul.

| Section de la bible | Livrés | Partiels | À faire | Total | Couverture |
|---|---:|---:|---:|---:|---:|
| 1 · Périmètre | 2 | 0 | 0 | 2 | 100 % |
| 2 · Piliers | 4 | 0 | 0 | 4 | 100 % |
| 3 · Boucle d’aventure | 3 | 1 | 0 | 4 | 75 % |
| 4 · Formes et règles | 4 | 0 | 0 | 4 | 100 % |
| 5 · Monde, progression et récit | 5 | 0 | 0 | 5 | 100 % |
| 6 · Combat et zones | 3 | 1 | 0 | 4 | 75 % |
| 7 · Images, son et interface | 5 | 2 | 1 | 8 | 62,5 % |
| 8 · Contrôles et persistance | 5 | 0 | 1 | 6 | 83,3 % |
| 9 · Production et validation | 2 | 1 | 0 | 3 | 66,7 % |
| **Ensemble** | **33** | **5** | **2** | **40** | **82,5 %** |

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
| 3.4 | Répéter en sécurité chaque geste avant une épreuve sous pression | Partiel | Après le Maréchal, la Contrebandière indique la herse du sud. `buildCity` et Campagne confirment l’ouverture après le coffre. Évaluer les six autres gestes avant le Palais. |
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
| 6.4 | Annoncer chaque attaque dangereuse et vérifier sa réponse sans son | Partiel | Les charges et zones au sol ont des avertissements. Vérifier les salves de chaque phase et la lisibilité des impacts pendant une transformation. |
| 7.1 | Donner une silhouette et un visage aux huit formes | Livré | [Corps](../assets/actors.webp) et [masques](../assets/masks.webp). |
| 7.2 | Fournir des planches pour adversaires, personnages, objets et reliques | Livré | [Rencontres](../assets/foes.webp), [objets et personnages](../assets/items.webp), [reliques](../assets/relics.webp). |
| 7.3 | Distinguer visuellement les lieux, les sols et les murs | Livré | [Panoramas](../assets/world.webp), [sols](../assets/floors.webp), [murs](../assets/walls.webp) et `THEMES`. |
| 7.4 | Illustrer le titre, les quatre temps du prologue et les trois dénouements | Livré | [Titre](../assets/title.webp), [prologue](../assets/cinema.webp), [conclusions](../assets/ends.webp). |
| 7.5 | Afficher vie, stabilité, objectif et état du son | Livré | `renderHUD`, `renderTitle`, `AudioEngine.toggle` et interface textuelle. |
| 7.6 | Reconnaître la forme par sa gestuelle dans toutes les directions | Partiel | `drawPlayer` utilise 24 poses de repos, de course et d’attaque. Dessiner et raccorder les cycles de marche et d’attaque dans quatre directions. |
| 7.7 | Identifier chacun des huit visages par le seul timbre de son don | Partiel | `spendPower` appelle `AudioEngine.gift` avec huit réglages distincts de synthèse. Vérifier leur reconnaissance à l’aveugle, seuls puis en combat. |
| 7.8 | Donner une ambiance sonore propre aux sept lieux | À faire | Produire et tester sept ambiances, leurs transitions et leur niveau sous les avertissements de combat. |
| 8.1 | Piloter déplacement, combat et changement de masque au clavier et à la manette | Livré | `axis`, `pollGamepad`, `actionPressed` et `handleMaskInput`. Validation physique distincte en 9.3. |
| 8.2 | Prévoir les commandes tactiles en paysage et une consigne en portrait | Livré | [Boutons](../index.html), [styles](../styles.css), `setupTouch` et Mobile. |
| 8.3 | Proposer une interface textuelle et atténuer secousses et flashes | Livré | `syncAccessibility`, `renderWorld`, `drawLighting` et préférence de mouvement réduit. La navigation spatiale au lecteur d’écran reste à éprouver. |
| 8.4 | Migrer les sauvegardes et reprendre une copie si le JSON est illisible | Livré | `normalizeSave`, `readSave`, tests de migration, de copie et de stockage saturé. |
| 8.5 | Reprendre au point de couture et préserver les récompenses après une défaite ou une victoire | Livré | `continueGame`, `restartArea`, tests du miroir, des morts et de la fermeture après gardien. |
| 8.6 | Remapper les commandes et agrandir séparément le texte | À faire | Attribuer des touches, détecter les doublons, enregistrer les préférences et contrôler les textes longs à taille augmentée. |
| 9.1 | Relier les capacités, les gardiens, les accès et les fins à leurs conditions | Livré | Tables des sections 4 et 5 de la [bible](BIBLE_JEU.md), et inventaire par région ci-dessous. |
| 9.2 | Rendre la validation locale reproductible | Livré | [Scripts npm](../package.json), [contrôles](../scripts/check-source.mjs), Campagne et Distribution. |
| 9.3 | Confirmer l’apprentissage et la campagne sur les dispositifs réels | Partiel | Scénarios automatisés disponibles. Documenter pour chaque appareil le tutoriel, une séquence de combat, la reprise et un choix final sans raccourci de test. |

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

Les [12 fichiers WebP](../assets/) contiennent **109 éléments graphiques** selon le découpage de production. Les icônes de l’application sont exclues. Une case d’une planche est une image, même si plusieurs écrans la réemploient. Les huit panoramas ne créent pas une huitième région.

| Fichiers | Éléments | Usage |
|---|---:|---|
| `actors` et `masks` | 24 + 8 | Trois poses par forme sur une grille de 4 × 6, plus les huit masques |
| `foes` et `items` | 16 + 16 | Neuf familles d’ennemis, six gardiens et la Tisseuse sur la première planche. Objets et personnages sur la seconde |
| `relics` | 8 | Reliques et symboles de progression |
| `floors` et `walls` | 8 + 8 | Matières du sol et des parois |
| `world` | 8 | Panoramas |
| `journal` | 5 | Une colonne de cinq peintures pour les pages des souvenirs |
| `title`, `cinema` et `ends` | 1 + 4 + 3 | Écran titre, introduction et épilogues |

Le contrôle de distribution vérifie l’intégrité des fichiers et la fidélité de leur inclusion dans le HTML autonome. Il ne suffit pas pour juger un cadrage, une silhouette en mouvement ou un contraste. À chaque changement de planche, contrôler aussi le rendu à la taille du jeu.

## Priorités suivantes

1. **P0 · Éprouver le parcours sans assistance** sur téléphone physique et manette. Consigner appareil, système, navigateur, réglages, dernière étape réussie et défaut reproductible. Vérifier en priorité la herse, le pont et la reprise avant le choix.
2. **P1 · Vérifier l’apprentissage des sept gestes.** Observer si le joueur retrouve au Palais la ruée apprise dans la Cité. Pour les six autres seuils, relever l’endroit du premier essai, le coût d’une erreur et la possibilité de retenter le geste sans menace.
3. **P1 · Rendre le combat lisible sans son.** Capturer une transformation pendant une charge, une salve et une zone d’impact. Ajuster les avertissements et les effets avant de dessiner toutes les animations.
4. **P1 · Faciliter la lecture et les commandes.** Prévoir deux tailles de texte, le remappage et un retour simple aux valeurs par défaut. Essayer les libellés les plus longs dans le Métier, le journal et l’Atlas.
5. **P2 · Compléter les animations et les ambiances.** Essayer un cycle directionnel complet avec la Corneille devant la herse. Comparer les huit sons de dons à l’aveugle avant d’ajouter les ambiances des sept lieux. Contrôler que les alertes restent perceptibles.

### Extensions hors décompte

La quête **La treizième maison**, les trois lendemains jouables et les autres variantes de [Velmora](VELMORA.md) sont des propositions de conception. Pour la première tranche, faire répondre la même porte à deux visages, conserver la décision et montrer la différence après rechargement. Ajouter ces objectifs à une nouvelle grille seulement lorsque leur périmètre sera retenu. La conversion 3D et une quatrième fin restent hors de cette édition.

### Mise à jour du suivi

À chaque version, exécuter `npm run build` puis `npm run qa`. Conserver les identifiants de critères, renseigner la preuve des changements d’état, recompter les lignes de chaque section et recalculer la couverture globale à partir des effectifs. Les résultats du navigateur et de la publication ont leur propre [registre de validation](../AUDIT.md).
