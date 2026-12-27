# VEILBOUND 1.10.0 · Audit et validation

L’audit commence au commit `d2918fb`. La reprise intègre la branche `main` jusqu’à `40a9539`, dont la bible déjà présente dans le dépôt. La base du moteur est restée identique entre ces deux révisions. La [grille de progression](docs/PROGRESSION.md) lie les livraisons à la bible et distingue le contenu disponible des pistes du [cahier d’auteur](docs/VELMORA.md).

## Reprise sur la 1.2.0

Point de départ de cette édition, `dff712f`. La version de développement et la version de production se vérifient séparément. Avant publication, l’alias public servait toujours la révision `d2918fb`.

| Priorité | Observation | Intervention et preuve |
|---|---|---|
| P0 | Une orientation de repos modifiée pendant la refonte a détourné la ruée vers le bas. | La pose de l’Atelier est purement visuelle. Le test de la herse du Palais échouait puis a réussi sans modification du test. |
| P1 | Plusieurs tirs et salves partaient sans indiquer leur direction. Une menace pouvait survivre à la sortie de l’arène. | Visée verrouillée, durée visible et interruption au contrôle ou à la sortie. Les [21 tests de combat](tests/combat.test.mjs) incluent la précision de l’esquive et la frappe anticipée. |
| P1 | Le témoignage du Guetteur s’arrêtait à une ligne du journal. | [La treizième maison](tests/house.test.mjs) conserve deux décisions possibles et six variantes de retour. Les 37 étapes restent accessibles avec une ancienne sauvegarde. |
| P1 | Les personnages étaient orientés de face en marchant vers le nord. Les petites formes se perdaient dans les décors. | Dos, profil, silhouette agrandie et traits au sol. Le fil de l’Atelier relie les ouvertures au prochain portail. Les noms passent au-dessus du décor, les accessoires s’atténuent derrière les acteurs. |
| P2 | Le mélange déterministe des variantes ne dépassait jamais 0,5. Des ornements ne sortaient jamais. | Décalage non signé et contrôle des sept cartes dans Chromium. Les cartes ont de 9 à 25 points lumineux de décor. |
| P2 | Le moteur retraitait les textures de fond à chaque image et les ambiances régionales étaient absentes. | Un seul fond en mémoire pour la carte active, dégradés lumineux réutilisés et surface de rendu plafonnée à 1920 × 1080. Une source Web Audio partagée change de filtres et réduit son niveau en combat. |

## Constats de départ

Les sept cartes contenaient déjà les gardiens, les masques et les conclusions. Plusieurs défauts empêchaient de les utiliser de façon fiable. Les commandes sur téléphone laissaient des menus sans issue, le chargement écrasait le point de couture et une fermeture après le Maréchal pouvait faire perdre la Corneille. Le contenu avait besoin d’un contrôle d’accès objet par objet. Le dépôt ne contenait aucune suite de régression exécutable.

## État initial mesuré

| Surface | Révision `d2918fb` |
|---|---|
| Cartes | Atelier 38×25, Cité 50×23, Forêt 54×25, Marais 55×25, Forge 61×25, Archives 58×25, Palais 74×27 |
| Personnage | Anonyme + 7 masques, 7 éveils à 5 éclats chacun |
| Rencontres | 9 archétypes réguliers, 35 placements initiaux, 6 boss (38 à 92 PV) |
| Exploration | 11 coffres, 5 souvenirs, 6 sanctuaires, 8 PNJ |
| Progression | 5 Sceaux, Cité → Forêt → Marais → Forge → Archives → Palais |
| Fins | `libre`, `sans_masque`, `gardien` |
| Sauvegarde | Révision : `veilbound_save_v1`, schéma 1, validation minimale, checkpoint écrit mais non relu |
| Runtime | HTML/CSS/JavaScript et Web Audio, sans bibliothèque ni moteur externe |
| Validation | assertions historiques dans `VERIFICATION.txt` et `node --check game.js`, sans tests automatisés reproductibles |
| Publication | site statique Vercel, `.vercel/` et `.env*` ignorés |

## Registre priorisé

Les statuts ci-dessous décrivent le constat initial et le critère de fermeture de la release. Le statut final n’est acquis qu’après exécution de toutes les validations concernées.

| ID | Priorité | Constat initial | Risque joueur | Critère de fermeture 1.2.0 |
|---|---:|---|---|---|
| MOB-01 | P0 | Tactile limité à déplacement, attaque, pouvoir, esquive et interaction | Campagne impossible à finir, notamment aux Archives et au Palais | Masques précédent/suivant, carte, pause et son disponibles et consommés par le runtime |
| MOB-02 | P0 | Métier, choix final et plusieurs modales dépendants du clavier ou de la manette | Soft-lock ou choix unique sur téléphone | Navigation, confirmation et sortie réalisables au tactile sur chaque modalité |
| SAV-01 | P0 | Checkpoint écrit mais remplacé par le spawn pendant la reprise | Reprise trompeuse et perte de position | Chargement et game over restaurent un point valide sans l’écraser |
| SAV-02 | P0 | Validation de sauvegarde limitée à `version` et `player` | Données partielles capables de casser Continuer | Réconciliation typée avec valeurs sûres, corruption non bloquante et nouvelle partie toujours disponible |
| PROG-01 | P1 | Corneille attribuée après l’écran de victoire, tandis que `boss_city` était déjà sauvegardé | Masque définitivement perdu si l’onglet ferme au mauvais moment | Récompense et victoire sauvegardées atomiquement ou réparées au chargement |
| PROG-02 | P1 | Une mort incrémentée dans `playerDied` puis dans `restartArea` | Statistiques fausses, recommencer volontairement compte comme mort | Une défaite = un incrément, un redémarrage manuel = aucun incrément |
| CBT-01 | P1 | Tick de poison capable de réappliquer son propre poison | Poison potentiellement permanent, boss trivial | Durée bornée et tick silencieux sans réapplication |
| CBT-02 | P1 | Étourdissement/gel des boss plus long que les délais de réutilisation | Verrouillage permanent de plusieurs boss | Résistance ou plafonnement explicite des contrôles sur boss |
| CBT-03 | P1 | Le boss final pouvait s’activer et être touché hors arène, une zone frappait la position courante au lieu du télégraphe | Contournement du combat et attaque illisible | Activation bornée à l’arène, ligne de vue cohérente, impact sur coordonnées annoncées |
| LVL-01 | P1 | Porte `G` du Palais ouverte globalement après le boss de la Cité | Épreuve du Garde factice | Condition contextuelle exigeant le bon visage au seuil concerné |
| END-01 | P1 | La conclusion était enregistrée puis sans conséquence lisible sur la reprise | Choix final sans poids | Épilogue persistant et reprise cohérente, sans bloquer l’exploration post-fin |
| A11Y-01 | P1 | Canvas seul, commandes tactiles masquées à l’accessibilité, zoom interdit | Menus et progression inaccessibles au lecteur d’écran ou à faible vision | DOM textuel live, boutons nommés, zoom autorisé, focus visible et alternatives aux effets |
| UX-01 | P2 | Quatre écrans de lore mais peu d’apprentissage jouable progressif | Charge cognitive et premiers objectifs peu clairs | Aides contextuelles brèves, statut objectif/visage et commandes adaptées au périphérique |
| CNT-01 | P2 | Souvenirs réduits à un compteur, promesse Corneille peu matérialisée | Identité et exploration sous-exploitées | Retours narratifs consultables et épreuve de mobilité lisible sans réécrire le canon interne |
| ECO-01 | P2 | Ennemis réapparus et éclats farmables, peu d’usage après sept éveils | Économie rapidement vidée | Récompenses et coûts observés sur une partie complète, farming non nécessaire à la campagne |
| AUD-01 | P2 | Mute temporaire, son synthétique sans réglage ni persistance | Confort audio limité | Mute fiable, état annoncé, réglages avancés documentés comme évolution si non intégrés |
| PERF-01 | P2 | Canvas fixe 1280×720, boucles d’entités non profilées | Risque de chute sur mobile modeste | Aucun défaut console, frame pacing observé sur desktop/mobile, pas de requêtes distantes runtime |
| REL-01 | P0 | Aucun package, test, build reproductible, manifest ou cache versionné | Standalone périmé et succès de publication invérifiable | Contrôles Node, génération déterministe, QA navigateur, commit/push et déploiement Vercel prouvés |

## Interventions vérifiées depuis l’import

- **Campagne et cartes.** Les tests partent de la géométrie des sept cartes. Six emplacements inaccessibles ou enfermés ont été déplacés ou rendus accessibles dans la Forêt, les Archives et le Palais. Le test de connectivité suppose les capacités et les passages ouverts. Les épreuves spécifiques du Palais, le pont de la Forge et la sortie d’une cloison après perte du Spectre ont leurs propres scénarios.
- **Économie et récit.** Les onze coffres fournissent 65 éclats pour 35 nécessaires aux éveils. Les invocations ne paient plus indéfiniment. Après la Cité, une herse protège le coffre de la Corneille et reste ouverte une fois le coffre obtenu. Les cinq témoignages du journal combinent la victoire, le souvenir et le masque approprié. Aucune réplique ne remplace un objet valide d’une ancienne partie.
- **Combat.** Les attaques des gardiens s’arrêtent quand le joueur se retire. Le cas du Maréchal est passé de dix projectiles à zéro après la sortie. Les mares distinguent leur propriétaire. Le poison expire, le gel des gardiens est borné et les impacts différés gardent le point annoncé. L’équilibrage en partie continue reste à évaluer avec des joueurs.
- **Sauvegardes.** Le normaliseur réconcilie les récompenses, migre le schéma v1 et conserve le schéma v2. Les essais incluent la reprise de l’introduction, la copie après corruption, le refus d’écriture, le miroir, la mort, l’écran de victoire, l’accès au choix final et le retour à l’Atelier. Deux sauvegardes locales successives restent tributaires du quota du navigateur.
- **Lisibilité et son.** Les contrôles tactiles recouvraient les jauges et l’objectif au premier essai. La disposition paysage a été revue, avec pause en portrait. Tab rejoint les boutons textuels. R affiche la roue. Les dons ont huit combinaisons de hauteur, enveloppe et bruit. Seule la synthèse et la persistance du réglage ont été exercées. La reconnaissance des timbres à l’oreille reste à éprouver.
- **Ressources.** Les 17 planches locales, deux PNG et une icône SVG occupent 4 913 260 octets. Le cache charge 24 ressources, sans doubler les images en préchargeant le HTML autonome. Aucun objectif chiffré de cadence sur téléphone physique n’est validé.

## Vérification de la 1.3.0

| Contrôle | Résultat et limites |
|---|---|
| `npm run build` | 26 fichiers publiables dans `dist/`. Le HTML autonome pèse environ 6,59 Mo. |
| `npm run qa` | 72 tests Node réussis, contrôle des sources et comparaison du HTML généré réussis. Les deux tests de la bible vérifient les décomptes de la grille et des planches. |
| Campagne automatisée | Le moteur avec DOM simulé atteint 37/37 et reprend chaque fin. Les positions et dégâts sont accélérés. |
| Chromium sur ordinateur, 1280 × 720 | Introduction interrompue, reprise, miroir et son, atlas, acquisition du Garde, grille franchie au clavier, attaque, défaite et reprise, victoire du Maréchal, Corneille après rechargement, témoin, journal, éveil, choix final après rechargement, trois épilogues et retour à l’Atelier. |
| Chromium sur ordinateur, 1920 × 1080 | Contrôle du canevas, de l’accueil, de la Tisseuse, des décors, de la pause et du journal. Décision publique par le clavier, puis rechargement. Frappe anticipée sur J et esquive sur E avec collision et délai injectés. Salve, charge et zone mises en scène pendant une transformation. |
| Chromium tactile émulé, 844 × 390 et 390 × 844 | Introduction, joystick, boutons de combat et audio, atlas, pause et rotation, interaction, changements de masque, reprise du Garde, défaite et fin Briser. |
| Cache Web | Profil vierge, 24 ressources dans `veilbound-shell-1.3.0`, rechargement hors réseau puis reprise avec la décision finale conservée. |
| Fichier local sans réseau | Chromium 153, préférence de mouvement réduit, navigation Tab, 17 planches décodées, rendu des sept cartes, activation des huit dons, reprise du Spectre et atlas. |

Les parcours Chromium utilisent des profils isolés. Les tests Web Audio simulent l’horloge et les nœuds. L’écoute comparative reste à réaliser. Le positionnement près de certains objets, les dégâts et l’accès aux scènes tardives sont programmés pour exercer les transitions. Les essais ne couvrent ni une campagne chronométrée sans assistance, ni une manette physique, ni les navigateurs mobiles natifs, ni une navigation spatiale complète au lecteur d’écran.

## Vérification de la 1.4.0

Base contrôlée sur `main` et sur GitHub avant les changements, `b37d1f6`. L’alias Vercel pointait encore sur `d2918fb`. Le statut Vercel du commit 1.3.0 indiquait une limite de déploiements. Les résultats ci-dessous portent sur le contenu local de la 1.4.0.

| Priorité | Risque observé en 1.3.0 | Travail et preuve en 1.4.0 |
|---|---|---|
| P0 | Après une victoire, des changements de terrain et des récompenses supplémentaires peuvent invalider une reprise existante. | Schéma v2 conservé, indicateurs facultatifs. Les [tests de reconstruction](tests/aftermath.test.mjs) couvrent les trois conclusions, la migration d’une partie sans Éloi, l’interruption des roseaux, les récompenses uniques, le quota saturé et les passages. |
| P1 | Les diagonales réutilisaient le profil. Le corps au repos pouvait conserver la pose d’un coup. | 216 poses parcourues en test sur huit formes et huit directions. Cap verrouillé pendant une frappe ou une ruée. Distance parcourue utilisée pour les pas, réinitialisation en changeant de zone. |
| P1 | La vie des gardiens modifiait leur rythme sans montrer de nouvelle silhouette. | Six introductions et douze nouvelles formes. [26 tests des phases](tests/guardian-phases.test.mjs), dont les interruptions et un évitement de chaque attaque finale à pied depuis une position contrôlée. |
| P1 | Aucun moyen de remplacer une touche ou d’agrandir les répliques indépendamment du mouvement. | Six [tests de préférences](tests/accessibility.test.mjs). Correction du chevauchement de la jauge de stabilité avec le bandeau de phase en grands caractères. |
| P2 | Des effets identiques dans des régions différentes et peu de signes visibles après le choix. | Sept climats, rameaux et roseaux, reflets sur les plans d’eau et sept refuges. Environnements peints en arrière-plan des arènes, éclairage des tirs limité à 24 sources par image. Les marques d’impact et les consignes restent visibles en mouvement réduit. |

### Essais exécutés

| Contrôle | Résultat observé |
|---|---|
| `npm run build` puis `npm run qa` | 116 tests réussis, zéro échec, zéro test ignoré. 32 fichiers dans `dist/`. Fichier autonome synchronisé de 11 560 849 octets. |
| Ressources | 23 WebP et trois icônes pour 8 583 958 octets. 362 cases illustrées, dont les 216 poses du joueur. Les huit visages utilisent cinq angles peints et trois directions en miroir. |
| Chromium 153, 1 280 × 720 | Introduction interrompue au troisième tableau, reprise, Atlas, miroir, son, Garde, grille, défaite, nouvelle tentative, victoire, Corneille, témoignage, éveil, trois décisions finales et retour à l’Atelier. Rechargement hors réseau après installation de 30 ressources dans `veilbound-shell-1.4.0`. |
| Chromium, réglages | K refusé parce que le don l’utilise. T affecté à la frappe et vérifié après rechargement. J ignoré, T déclenche une attaque. Restauration confirmée depuis la pause en gardant les grands caractères. |
| Chromium, combats et après-fin | Affichage des 18 formes, vérification des six passages de I à II puis III, eau des Marais, 21 gestes de Libérer, sept bâtiments et reprise aux coordonnées du refuge du Palais après rechargement. |
| Chromium, 1 920 × 1 080 | Frappe anticipée, esquive parfaite, décors et lumières des sept cartes, choix public pour Éloi, journal et reprise. Mesure ponctuelle de 42,6 images/s sur 36 intervalles dans l’Atelier avant la dernière passe sur l’encadrement des arènes. Ce prélèvement ne garantit aucun débit sur un appareil donné. |
| Tactile émulé, 844 × 390 | Dialogue, Atlas, actions, joystick, pause automatique en portrait, retour paysage, changement de masque, sauvegarde, reprise, défaite et fin Briser dans Chromium. Introduction du Maréchal passée par toucher. Le bandeau du gardien change de place pour dégager le haut de l’arène. |
| Microsoft Edge | Commandes sur ordinateur et écrans tactiles émulés de 844 × 390 et 667 × 320. Conflit de touche, sélection tactile et rechargement. La disposition AZERTY a aussi son test simulé. |
| HTML distribué, hors réseau | Chromium 153.0.8010.12. Navigation par Tab, mouvement réduit, décodage des 23 planches, sept régions et huit dons. Reprise avec le Spectre. Autre profil, décision privée pour Éloi et relecture dans le journal après rechargement. |

Ces parcours automatisés utilisent des navigateurs réels et des profils vierges. Pour les scènes tardives, ils règlent directement certains états, positions ou dégâts. Les essais ne mesurent pas la difficulté d’une campagne sans assistance. Restent à essayer en conditions réelles le téléphone, la manette et le lecteur d’écran. L’écoute à l’aveugle des timbres et la compréhension sans son de toutes les attaques restent à évaluer avec des joueurs.

## Vérification de la 1.5.0 · Les Éclipses

Avant modification, la copie locale, GitHub et la production Vercel correspondaient à `cef3d04`. Le jeu comptait déjà 37 étapes, les trois fins et les sept refuges. Cette version conserve cette campagne et ses sauvegardes. Elle mesure les objectifs facultatifs séparément dans la pause.

| Priorité | Risque | Contrôle effectué |
|---|---|---|
| P0 | Perdre la campagne au lancement d’une Éclipse | Quatre emplacements et copies distinctes. Tests de quota, emplacement occupé, copie illisible et retour à la campagne. Une fin non écrite ne promet aucun cycle. |
| P0 | Rentrer dans une impasse ou rejouer une récompense | Six caveaux, 18 salles et six dernières salles alternatives. Les gestes sont rejoués depuis une position initiale valide. Tests d’annulation, reprise et versement unique. |
| P1 | Rendre une technique gratuite ou contourner un verrou de masque | Tests des 28 paires dans les deux ordres, de la stabilité, des huit broches, des interruptions et de la portée. |
| P1 | Subir une frappe inévitable en Éclipse | Tests des 18 combinaisons de gardien et de difficulté. Un trajet à pied permet d’éviter la frappe supplémentaire en situation isolée. |
| P1 | Faire dépendre une scène du moteur vocal | Huit scènes et leurs variantes. Lecture de 34 répliques par parcours du répertoire, sous-titres, mouvement réduit, voix françaises locales, coupure, moteur absent et exceptions. |
| P2 | Masquer les découvertes ou publier un jeu incomplet | Six compteurs secondaires en pause. L’inventaire vérifie la grille de chaque planche et la liste des ressources du cache. |

### Résultats locaux

- `npm run build` et `npm run qa` ont réussi. **156 tests réussis**, aucun ignoré, HTML synchronisé de 15 324 340 octets et 37 fichiers publics. Les 28 planches WebP et trois icônes occupent 11 339 170 octets. Les 410 cases graphiques incluent 48 nouvelles images.
- Chromium 153, 1 280 × 720, profil vierge. Reprise pendant le prologue, Atlas, miroir, son, premier masque, porte, défaite, nouvelle tentative, gardien, Corneille, témoignage, éveil, trois fins puis reprise hors ligne avec 35 ressources en cache.
- Théâtre ouvert par interaction, lecture locale démarrée dans le prologue, le dialogue et le livre. Les événements de synthèse confirment les départs et interruptions au changement de réplique. Le jeu reste sous-titré si aucune voix française locale n’est disponible. Aucune piste de comédien enregistrée.
- Équipement du Garde, déclenchement du Point de garde, rechargement après un premier geste au beffroi, résolution des six caveaux avec les indices, création et reprise d’Éclipse I puis retour à la campagne avec ses six récompenses et son équipement.
- Écran tactile émulé, 844 × 390. Joystick, Atlas, rotation, pause, action, masques, reprise, défaite et fin Briser. Essais complémentaires des tenues, du duo, des portes et du sélecteur d’Éclipse.
- HTML autonome ouvert sans réseau. Les 28 planches se décodent, les sept cartes et les huit dons s’exécutent, le Spectre reste sélectionné après rechargement.

Les parcours accélèrent certaines positions, les dégâts et les états de fin. Les tests de résolution utilisent les actions du moteur et les indices. Les captures n’établissent ni une cadence garantie sur téléphone, ni la qualité perceptive des voix. Les quatre critères partiels du [suivi](docs/PROGRESSION.md) restent ouverts. Le contrôle de publication suit le commit afin de comparer la bonne révision à l’alias réel.

## Vérification de la 1.6.0 · Les Heures de Velmora

La reprise locale et la branche distante `main` correspondaient à la 1.5.0 (`dd2a723`, 156 tests). Avant publication, l’alias public ciblait encore la 1.4.0 (`cef3d04`). Le statut de l’alias doit donc être rapproché de la révision GitHub après le push.

### Constats et traitements

| Priorité | Risque observé | Intervention et contrôle |
|---|---|---|
| P0 | Un objectif de Baran et le fil d’Éclipse occupaient la même case des Marais pendant l’intégration. | Repères séparés. Les deux deviennent la cible de l’interaction à leur position en Nouvelle partie +. |
| P0 | Une reprise pouvait perdre le temps du monde ou payer deux fois une livraison si les états étaient dissociés. | Horloge et lettres dans la sauvegarde v2. Reprise avec pli, répétition, anciennes données, emplacements et écriture indisponible testés. |
| P1 | À l’Atelier, Maëlle empiétait sur le mur et un nom de portail masquait son repère. | Contrôle du terrain, arrêt de proximité et collision des étiquettes. Trajectoires échantillonnées toutes les trois secondes sur un jour dans les sept zones. Nouvelle capture contrôlée. |
| P1 | Une sélection renouvelée pendant le décodage pouvait lancer une voix périmée. | Invalidation sur interruption. Une seule source de parole active. Réglages, texte, lecture synthétisée hors ligne et repli local. |
| P1 | Les récompenses de combat et les aides modifient le rythme des gardiens. | Tests des 48 talents, des huit issues de serment, de la protection des socles, des charges, des phases, des récompenses et des reprises. Les transformations gardent visibles les zones de danger. |
| P2 | Risque de confondre quêtes secondaires, campagne et avancement du projet. | Quatre compteurs sous Heures. L’Atlas conserve 37 étapes et la bible 40 critères, dont 36 livrés. |

### Résultats locaux

- `npm run build` puis `npm run qa` ont réussi. **193 tests réussis**, aucun ignoré, vérification du fichier autonome et 44 fichiers publics. Le cache PWA contient 42 ressources. Le HTML autonome pèse 26 458 592 octets. L’ensemble des fichiers de distribution occupe 48 451 051 octets avant compression HTTP. Le HTML autonome reste hors du préchargement.
- Chromium 153.0.8010.12, profil de test, clavier et souris en 1280 × 720. Reprise du prologue, miroir, atlas, Garde, grille, défaite, victoire, témoin, éveil, trois conclusions et rechargement hors connexion. Contrôle du cadran, de la remise de la veste après rechargement, d’Ysée, du premier talent et des six transformations avec les 36 socles.
- Clavier sur les boutons de l’interface textuelle. Attente du crépuscule, recrutement de Baran et reprise du site sans réseau, avec les 175 extraits disponibles. Un clic à la souris sur un bouton réservé aux lecteurs d’écran rencontre normalement le canevas. Le contrôle a utilisé la touche Entrée sur les éléments ciblés par leur rôle.
- Émulation tactile Chromium 844 × 390 et rotation en 390 × 844. Joystick, masques, pause, son, reprise, défaite et fin. Nuit, fiche de Baran, apprentissage dans la voie droite, rechargement et transformation au Palais.
- Fichier autonome ouvert avec le réseau désactivé dès le départ. Lecture de la première voix, décodage des 34 planches, sept régions, huit dons, mouvement réduit et reprise avec le Spectre. Sur le serveur de test, Chromium a décodé les 175 extraits, soit environ 705 secondes au total.
- Deux séries locales de 80 intervalles d’affichage par situation, à 1280 × 720. Atelier, Cité en combat, puis Cité avec mouvement réduit. Avec d’autres essais actifs, les moyennes étaient de 24, 29 et 16 images/s. La répétition isolée a donné 45, 50 et 48 images/s. La charge du poste influence ces mesures. Aucun seuil de performance sur téléphone ne peut en être déduit.

Les positions, les dégâts et certains états tardifs ont été accélérés. La vérification ne constitue ni une partie humaine intégrale, ni une écoute exhaustive, ni un essai sur téléphone, manette ou lecteur d’écran physique. Les quatre points ouverts restent détaillés dans le [suivi de la bible](docs/PROGRESSION.md).

## Lumières de Velmora · 1.7.0

Base de jeu publiée `038e58d`, branche synchronisée jusqu’à `530f3fe`. L’audit initial a trouvé 193 tests au vert et un rendu Canvas 2D illustré. Les ombres dessinées, les voiles et les faisceaux ne tenaient pas compte d’une profondeur calculée depuis la lumière. Une seule image portait déjà une partie du modelé des matières. La [fiche de rendu](docs/LUMIERES.md) précise comment les huit techniques cohabitent avec ces illustrations.

| Priorité | Risque | Intervention et contrôle |
|---|---|---|
| P0 | Une carte graphique incompatible pourrait bloquer une partie. | Rendu classique si WebGL 2 échoue. Partie jouable avec WebGL désactivé. Perte de contexte provoquée puis retour au rendu accéléré sans recharger la page. |
| P0 | Le nouveau module pourrait manquer après installation ou dans le HTML téléchargé. | Construction du fichier autonome et de 45 fichiers publics. Reprise sans réseau après activation du cache `veilbound-shell-1.7.0` contenant 43 entrées. |
| P1 | Des ombres fixes pouvaient subsister après un changement de décor. Les rayons risquaient de masquer les dangers. | Volumes mis à jour en jeu, regroupés en un appel instancié. Atténuation des effets pendant les attaques, annonces et portraits dessinés au premier plan. Tests sur les grilles, socles et ennemis. |
| P1 | Une qualité unique aurait pénalisé les appareils les moins rapides. | Quatre choix indépendants des parties, adaptation par paliers, départ léger au toucher. Le mouvement réduit coupe les gerbes et fige les oscillations. |
| P2 | Une ruée sur l’eau ou dans les feuilles avait peu de relief. | Cinq familles de particules avec gravité, vent et retombées. Limite de 96 éléments et générateur indépendant des tirages du jeu. |

### Vérifications locales

- `npm run build` et `npm run qa` ont réussi. **203 tests**, dont dix nouveaux contrôles de rendu et de particules. Le fichier autonome est synchronisé.
- Chromium 153, 1 280 × 720. Contrôle de l’éclairage sur les sept régions, de 155 à 398 instances selon les scènes observées. Aucune erreur WebGL relevée. Comparaison de l’Atelier à l’aube, la nuit et en mode classique.
- Clavier, reprise de l’introduction, miroir, Atlas, choix de masque, défaite, victoires à la Cité et au Palais, journal, éveil, trois épilogues et retour à l’Atelier. Rechargement hors ligne après le dernier épilogue.
- HTML autonome ouvert sans accès réseau. Son et première voix, décodage des 34 planches, sept régions et huit visages. Changement de qualité, mouvement réduit et persistance après rechargement.
- Chromium tactile 844 × 390, pointeur grossier. Démarrage en éclairage léger. Joystick, Atlas, pause, rotation, coupure du son, changements de masque, sauvegarde et reprise, défaite et fin sans masque.
- Deux essais de 80 intervalles d’affichage par situation, après quinze images de préchauffage. Chaque case présente la première moyenne puis la deuxième. Chaque mode est imposé dans la même session en 1 280 × 720.

| Scène | Détaillé | Léger | Classique |
|---|---:|---:|---:|
| Atelier | 36 puis 24 | 13 puis 40 | 17 puis 43 |
| Cité en combat | 24 puis 38 | 33 puis 13 | 11 puis 15 |

Ces moyennes en images par seconde varient avec la charge du poste et l’activité de la scène. Elles ne prédisent pas la fluidité sur téléphone. Certaines positions, les dégâts et des états de fin ont été accélérés. La vérification ne remplace ni une partie humaine complète ni les essais sur appareils physiques du [suivi de la bible](docs/PROGRESSION.md).

## Les Sept Gestes · 1.8.0

Point de départ vérifié sur `main` et GitHub, `2951563` (1.7.0). L’alias de production servait encore `038e58d` (1.6.0) avant cette livraison. Le déploiement est contrôlé à part après la création du commit.

| Priorité | Constat | Intervention et validation |
|---|---|---|
| P0 | Suspendre le jeu pendant les 90 ms du Fil spectral pouvait supprimer le coup. Changer de masque pouvait lui donner la force du Colosse. | Délai en temps de jeu, identité de l’Anonyme figée, annulation au changement de zone. Contrôles de pause, de portée, de reprise et de dégâts aux socles. |
| P0 | Le passage au nouveau moteur et au carnet de gestes doit conserver les parties. | Reprise de profils des révisions `cef3d04`, `038e58d` et `2951563`. Rechargement hors ligne avec le cache `veilbound-shell-1.8.0` et ses 43 entrées. |
| P1 | Six gestes restaient difficiles à répéter en sécurité. | Sept seuils rejoués au clavier puis au toucher émulé, avec les masques fournis dans le profil de test. Vérification du 7/7 après rechargement. |
| P1 | La mêlée immédiate, les avertissements superposés et les tirs dirigés contre un mur compliquaient les combats sans son. | Zone fixée avant le coup, délai et consigne. Contrôle du masque, des obstacles, des projectiles renvoyés et des socles. Dans Chromium muet, une attaque suivie d’une esquive dans chacune des 18 phases préparées sur deux formats. |
| P1 | L’interface ne donnait pas le coût après éveil, le détail des pourcentages ni le temps de récupération sous le doigt. | Jauge, cadran, durées tactiles et compteurs. Rotation, multitouche, reprise, défaite et fin en émulation tactile. Sur ordinateur, apprentissage, combat, témoin, éveil, trois épilogues et retour à l’Atelier. Les états avancés ont été préparés. |
| P1 | Les huit signatures de don n’avaient pas de test d’identification. | Deux séries d’Oreille, contrôle du silence et du stockage des scores. Deux assistants ont chacun identifié 8/8 dons au calme et 8/8 avec le fond de combat, sur des tirages distincts dans Web Audio. Il reste à faire écouter ces séries à des joueurs. |
| P2 | Manque de relief des matières et de réactions locales à la lumière. | Normales et rugosité estimées, halo sélectif, reflets, lumière sur les personnages, mouvement des tissus et huit traces de dons. Contrôle du mouvement réduit, de la récupération du contexte WebGL et du repli Canvas. |

Les 38 fichiers de `assets/` sont inchangés. Sur l’écran titre à temps fixe dans Chromium, la comparaison des pixels RGBA à 1 280 × 720 avec le HTML de la 1.7.0 donne 535 pixels modifiés dans le rectangle x = 1191–1230, y = 678–697 du numéro de version. Les effets en jeu évoluent volontairement. Il n’existe pas de référence externe qui permettrait de chiffrer une fidélité générale au pixel près.

**Performances locales.** Dans Chromium 153 sans fenêtre, 80 puis 145 intervalles par scène et par option, en inversant l’ordre des options dans l’Atelier. Valeurs en images par seconde sur ces deux relevés.

| Scène | Détaillé | Léger | Classique |
|---|---|---|---|
| Atelier | 25 puis 48 | 52 puis 42 | 53 puis 36 |
| Cité près du gardien | 50 puis 59 | 47 puis 40 | 49 puis 54 |

Le 95e centile atteint 85,1 ms dans le premier relevé détaillé de l’Atelier. Les relevés incluent des à-coups et varient avec la charge. Ils ne permettent pas de promettre 60 images par seconde, ni de conclure sur l’autonomie mobile. Le réglage automatique conserve deux paliers de réduction de charge.

Le [suivi détaillé](docs/PROGRESSION.md) atteint **38/40 (95 %)**. Le protocole des [Sept Gestes](docs/GESTES.md) documente les essais restant à faire avec des joueurs sur téléphone et manette physiques. La manette a été simulée. La QA préparée ne remplace pas une campagne humaine intégrale.

## Les Carillons du ciel · 1.9.0

Base locale et distante confirmée, `603e31a` (1.8.0). La production Vercel associait encore l’alias public à `038e58d` (1.6.0) avant cette publication. Une validation locale ou un push ne suffit pas à prouver le basculement de l’alias.

| Priorité | Risque | Contrôle effectué |
|---|---|---|
| P0 | Perte de contrôle quand une manette utilisée est retirée ou quand l’API Gamepad est interdite. | Dans Chromium, retrait simulé, pause, reprise après reconnexion et maintien des autres commandes. Contrôle de l’API interdite dans la suite Node. |
| P0 | Récompenses répétées, sauvegarde altérée par l’entraînement ou bonus après défaite. | 21 coques, 28 timbres, 14 éclats uniques, 49/49 après rechargement. Interdiction des effets en pause, hors jeu et à vie nulle. L’Atlas ne gagne aucune étape. Reprise des profils issus de cef3d04, 038e58d, 2951563 et 603e31a. |
| P1 | Combat illisible ou exploitable par des tirs traversants. | Esquive, riposte, exécution et relais testés dans les deux formats sur états préparés. Contrôles de la première cible, de la fenêtre après pause, des quatre aides, de l’invulnérabilité et de la protection des gardiens. |
| P1 | Timbres confondus ou perte d’alerte derrière un obstacle. | Oreille restitue les confusions. Web Audio hors ligne à 44,1 et 48 kHz, rapports RMS gauche/droite 5,73, proche/loin 3,16, libre/mur 1,94, mono 1,00. Les 28 timbres du carnet, cinq positions et sept bruitages ont également été rendus à 24 kHz. |
| P2 | Oscillation décorative qui déplace les collisions. | Appui visuel séparé de la position de jeu, huit projections de fragments, chute à la rupture, retour du tissu et désactivation du mouvement. |
| P2 | Ombres calculées hors champ. | Comparaison RGBA avec et sans sélection des ombres et des dalles dynamiques sur les sept régions. Trois vues par région, 19 353 600 pixels examinés, aucune différence. 2 746 instances projetées au lieu de 4 890 au total, soit 43,8 % de moins sur cet échantillon. |

**Fidélité.** L’écran titre en mouvement réduit à 1 280 × 720 diffère de la version 1.8.0 sur 485 pixels situés dans le numéro de version. Les 38 fichiers de ressources restent identiques. Les comparaisons portent sur des rendus de ce jeu. Les nouvelles réactions et les dessins ajoutés ont leur propre aspect.

**Fluidité.** Mesures ponctuelles de 135 intervalles après 34 images de chauffe par réglage dans Chromium 153 sans fenêtre, à 1 280 × 720. Chaque cellule donne les images par seconde et le 95e centile du temps entre images en millisecondes.

| Scène | Détaillé | Léger | Classique |
|---|---|---|---|
| Atelier | 38 / 50,2 | 37 / 50,9 | 46 / 34,1 |
| Cité près du gardien | 40 / 49,4 | 43 / 50,4 | 35 / 50,2 |

La réduction du nombre de prismes est mesurable indépendamment de la cadence, qui fluctue. Une courte mesure en émulation tactile dans la Cité a donné 16 images/s sur 35 intervalles pendant la QA. L’échantillon ne certifie ni un téléphone physique ni un objectif permanent de 60 images/s.

**Distribution.** `npm run build` puis `npm run qa` ont réussi avec 250 tests, 45 fichiers publics et un HTML autonome de 26 580 448 octets. L’application locale installée utilise `veilbound-shell-1.9.0` avec 43 entrées. Le parcours de validation a repris sans réseau et atteint les trois épilogues à partir de situations préparées. Les contrôles humains restent ouverts pour [les critères 7.7 et 9.3](docs/PROGRESSION.md). Les [règles du carnet](docs/CARILLONS.md) précisent la suite du protocole.

## Les Sentiers oubliés · 1.10.0

Base locale et distante vérifiée sur `d86ba7e`. Avant publication, l’alias Vercel pointait toujours vers `038e58d` en version 1.6.0. Le contrôle de publication doit porter sur le SHA de l’alias et les octets servis après le push.

| Priorité | Risque constaté ou testé | Résolution et preuve |
|---|---|---|
| P0 | Blocage d’une rosace après reprise ou récompense doublée | Le journal borné est rejoué à la reprise. Les 28 départs, les 276 configurations accessibles, la panne de stockage et les sept récompenses uniques passent dans [la suite](tests/secrets.test.mjs). Au plus huit gestes guidés depuis un plateau accessible. |
| P0 | Vieille sauvegarde privée d’un adversaire déjà écarté ou attaque d’élite à travers un mur | Le gardien vaincu révèle les fiches du lieu. Neuf variantes, aucun nouvel emplacement de butin. Les contrôles portent sur l’axe, le gel, la traversée spectrale et la protection des arènes. |
| P1 | Bandeau absent au toucher et coût inutile du monde sous l’introduction | Les six gardiens ont chacun trois plans. Sept bandeaux confirmés dans Chromium sur ordinateur et en émulation tactile. L’alerte et la roue ont priorité. Les accents n’empiètent pas sur un signal de danger. |
| P1 | Décor recalculé pendant une conversation et portraits immobiles | Une seule passe du monde sur 36 rafraîchissements observés dans chaque format. Les 16 expressions et les 9 illustrations du carnet sont réellement dessinées. Une nouvelle image ou un redimensionnement invalide la capture. |
| P1 | Connexion de la manette pendant la lecture des commandes | Le diagnostic suit maintenant sa détection. Essai isolé de 12 boutons et 4 directions. Les 16 entrées ont été simulées. Ni le matériel physique ni le confort des joueurs ne sont certifiés. |
| P2 | Des données locales anciennes masquent les ajouts | Le serveur démarré avant mise à jour de la liste des fichiers répondait 403 pour les deux planches. Après redémarrage, HTTP 200 sur les deux fichiers et vérification des cases réellement utilisées. Cache versionné et inclusions autonomes testés. |

**Parcours.** Chromium sur ordinateur et en émulation tactile paysage 844 × 390. Introduction, Atlas, joystick, changement de masque, interruption par rotation, défaite, reprise, choix de fin et retour dans l’Atelier. Les trois dénouements sont exercés sur ordinateur. Le scénario du bestiaire déclenche le Glas, consulte le carnet et retrouve l’entrée après rechargement. Les tests de parcours préparent certaines positions, le niveau de vie de gardiens et des drapeaux narratifs. Ils ne constituent pas une campagne humaine sans assistance.

**Fidélité.** Les 34 atlas existants restent inchangés. Sur le titre fixe 1280 × 720, la comparaison avec le fichier autonome 1.9.0 relève 653 pixels différents sur 921 600, tous dans la zone du numéro de version. Les 21 vues du monde en mouvement réduit sont identiques pixel par pixel avec et sans le filtrage des instances et des dalles. Ces deux contrôles portent sur des images précises.

**Distribution.** `npm run build` et `npm run qa` ont réussi avec 265 tests, 47 fichiers publics et un HTML autonome de 28 217 349 octets. La nouvelle édition compte 493 cases sur 36 planches et conserve les 175 répliques audio. Voir le [guide](docs/SENTIERS.md) et les [40 critères](docs/PROGRESSION.md). La publication publique, le test d’écoute par des joueurs et la campagne sur matériel réel sont vérifiés séparément.

## Publication et reprise

Le serveur de test et la distribution partagent une liste explicite de fichiers publics. Vercel exécute `npm run build` et publie `dist/`. Les sources de travail, la configuration privée, les sous-modules de développement et les tests restent hors du contenu servi.

Pour identifier précisément une mise en ligne, relever le SHA local et celui de `refs/heads/main`, le déploiement de production et le statut Vercel de l’alias public. Comparer les octets de chaque ressource publiée avec le build local, puis rejouer une reprise sur l’alias. Les identifiants de publication sont fournis après création du commit dans le compte rendu de livraison.
