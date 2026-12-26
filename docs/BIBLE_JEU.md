# VEILBOUND — Les Visages du Monde Brisé · Bible du jeu

Édition 1.2.0 · Texte initial du 13 décembre 2026, révisé à partir du moteur de jeu.

[Avancement du développement et critères de validation](PROGRESSION.md) · [Velmora, le jour où la cloche a menti](VELMORA.md) · [Commandes et installation](../README.md)

> Cette bible consolide le concept et les règles décrits par les sources citées. Une fonction documentée n’est pas une nouvelle validation en jeu. Les pistes ajoutées pour la production sont signalées comme propositions ou critères.

## 1. Idée d’origine et périmètre

L’idée exprimée le 22 août 2026 est celle d’un héros qui porte des masques et en adopte l’apparence et les aptitudes, avec Majora’s Mask et Kirby comme références de transformation. Le concept historique proposé est une aventure d’action et d’exploration autour de l’identité. Le dépôt matérialise aujourd’hui une aventure **2D autonome pour navigateur**. La 3D reste une ambition initiale. [S1–S2]

Le joueur rencontre un obstacle, comprend quelle identité peut le franchir, change de masque et voit le monde réagir à ce nouveau visage. Le masque modifie le combat, le déplacement et les relations sociales.

## 2. Piliers

- Une transformation immédiatement utile et perceptible.
- Des obstacles qui enseignent les capacités au lieu de demander de deviner.
- Un monde parcouru et revisité grâce aux formes obtenues.
- Un pouvoir limité par la stabilité du masque.
- Des identités reconnues par les habitants, avec un récit sur ce qui reste sous les apparences.

L’introduction met en scène le **Grand Effacement**, la promesse du **Conservateur** et la liberté involontaire de **l’Anonyme**. Le cahier [Velmora](VELMORA.md) reprend le nom du monde proposé dans les échanges. Il distingue les rencontres présentes des scènes à écrire, notamment le destin de la treizième maison et trois retours dans la Cité après le choix final.

## 3. Boucle d’aventure

Le joueur rencontre un obstacle, interroge un témoin et cherche le visage approprié. Il expérimente le geste, s’en sert sous la menace et décide de poursuivre ou de revenir sur ses pas. Le même habitant peut alors lui confier autre chose. Dans la Cité, la Contrebandière éconduit les visages officiels. Revenir avec la Corneille après avoir vaincu le Maréchal permet de recevoir quatre éclats, une seule fois.

La Contrebandière indique alors la herse au sud de la Cité, si son coffre est encore fermé. Dans cette cour désormais sûre, le joueur apprend à lancer la ruée vers les barreaux. Le coffre de la Corneille contient cinq éclats. L’ouvrir libère le passage pour le trajet de retour. Le Palais réemploie le même geste dans une suite de sept épreuves.

À court terme, le joueur alterne attaque, pouvoir, esquive et transformation. À moyen terme, il apprend une capacité dans une situation sûre, l’utilise sous pression, puis la combine à une autre forme. À long terme, la collecte des **cinq Sceaux Primordiaux** et les affrontements ouvrent la conclusion. [S1]

## 4. Formes et règles

| Forme | Acquisition | Don et coût de base en stabilité | Usage attesté |
|---|---|---|---|
| Anonyme | Départ | Fil spectral · 8 | Ruée suivie d’une frappe. Forme de retour après rupture. |
| Garde-Cloche | Sanctuaire de la Cité | Égide sonore · 16 | Bloque les coups ordinaires, passe les postes militaires et reçoit le salut de la Sentinelle. |
| Corneille Voleuse | Victoire sur le Maréchal | Ruée d’ombre · 14 | Traverse la herse en pleine ruée, blesse sur son passage et obtient la faveur de la Contrebandière. |
| Phalène Lunaire | Sanctuaire de la Forêt | Sommeil nacré · 22 | Survole les gouffres ordinaires et étourdit les ennemis proches. Les failles temporelles résistent au vol. |
| Crapaud des Profondeurs | Sanctuaire des Marais | Bile alchimique · 18 | Nage en eau profonde et dépose une mare toxique devant lui. |
| Colosse de Cendre | Premier sanctuaire de la Forge | Séisme de cendre · 25 | Brise les blocs fissurés et résiste aux sols brûlants. |
| Horloger Fendu | Second sanctuaire de la Forge | Arrêt local · 24 | Fige les ennemis proches et restaure le pont depuis le bord, à portée du premier sablier. |
| Spectre des Archives | Sanctuaire derrière le mur des Archives | Phase obscure · 20 | Traverse les cloisons d’âme tant que sa phase reste active. |

La porte et les terrains ordinaires reconnaissent le visage porté. La herse exige le mouvement de la Corneille. La cloison exige une phase active. Le mur et le pont changent durablement après l’emploi du don approprié. Le joueur peut ensuite quitter la forme qui a modifié le terrain. Ces règles viennent de `Player.power`, `tileSolid`, `breakNearby` et `repairNearby` dans [le moteur](../game.js).

Quand la stabilité atteint zéro sous un masque, l’Anonyme revient. La transformation reste bloquée pendant 3,5 secondes. Un changement volontaire qui mettrait le corps dans un obstacle est refusé. Si la rupture ou la fin d’une phase rend le sol impraticable, `checkFooting` recherche un appui sûr. Le joueur conserve ses masques.

## 5. Monde, progression et récit

L’Atelier des Visages relie les six expéditions. Le Miroir sans reflet y restaure la vie et la stabilité et fixe un point de reprise. Après la victoire aux Archives, un Cœur de mémoire apparaît au nord. Chaque région possède un passage vers l’Atelier. Les cinq premiers gardiens ouvrent aussi un passage de retour près de leur arène.

| Destination | Accès depuis l’Atelier | Gardien | Sceau | Détour à revoir |
|---|---|---|---|---|
| Cité des Cloches | Ouverte au départ | Le Maréchal des Treize Cloches | Cloche | Le Guetteur sans cloche et la Contrebandière |
| Forêt Renversée | Maréchal vaincu | La Biche Foudroyée | Racine | L’Éclaireuse des racines et le coffre de la Corneille |
| Marais aux Mille Reflets | Biche vaincue | Le Chœur Noyé | Marée | La Nageuse aux mille reflets et le coffre de la Phalène |
| Forge des Géants | Chœur vaincu | La Mère des Fumées | Braise | Le Fondeur patient et le pont restauré |
| Archives des Noms Morts | Mère vaincue | Le Prince aux Cent Visages | Nom | Le Premier nom du Prince et le coffre de l’Horloger |
| Palais du Visage Unique | Prince vaincu et cinq Sceaux | Le Conservateur | Aucun | Le coffre du Spectre et, après le choix, le Trône muet |

Les cinq souvenirs ont chacun un récit consultable en pause et donnent deux éclats chacun. Les onze coffres contiennent ensemble 65 éclats. Chaque victoire sur un gardien rapporte cinq éclats et restaure la vie et la stabilité. Au Métier d’éveil, cinq éclats renforcent définitivement un masque. Il inflige alors 25 % de dégâts supplémentaires et dépense 20 % de stabilité en moins par don. Les sept éveils coûtent 35 éclats. Les coffres suffisent à eux seuls à les financer.

Pendant l’exploration, **M** ou **CARTE** ouvre l’Atlas de Velmora. Le joueur sélectionne une région, consulte ses découvertes et retrouve son objectif. Les [37 étapes de la sauvegarde](PROGRESSION.md#ce-que-compte-latlas-de-velmora) incluent les détours facultatifs. On peut finir l’histoire et revenir chercher les étapes manquantes.

### Les cinq témoignages facultatifs

Il faut avoir vaincu le gardien de la région et trouvé son souvenir, dans l’ordre que l’on veut. L’Atlas indique alors le témoin et le masque à porter. À la fin du dialogue, une seconde voix rejoint la page du souvenir. Elle y reste à la reprise. La relire ou reparler au témoin ne donne aucun éclat supplémentaire. Ces voix restent en dehors des 37 étapes et laissent les trois fins ouvertes.

| Souvenir | Témoin à revoir | Masque à porter |
|---|---|---|
| Le Guetteur sans cloche | Sentinelle aveugle | Garde-Cloche |
| L’Éclaireuse des racines | L’Enfant-Racine | Phalène Lunaire |
| La Nageuse aux mille reflets | Médecin des roseaux | Crapaud des Profondeurs |
| Le Fondeur patient | Automate fendu | Horloger Fendu |
| Le Premier nom du Prince | L’Archiviste sans bouche | Spectre des Archives |

Le récit doit faire progresser la question de l’identité au même rythme que les capacités. **Proposition de structure éditoriale.** Chaque zone porterait une question sur les masques, un souvenir découvrable et une conséquence sociale visible. Les cinq souvenirs actuels seraient ainsi complétés par deux récits, l’un à l’Atelier et l’autre au Palais.

### Les trois conclusions

Les trois décisions sont proposées après la défaite du Conservateur, quels que soient les souvenirs, les éveils et le visage porté. Une fermeture entre la victoire et le choix rouvre la décision à la reprise. La sauvegarde enregistre ensuite une seule conclusion. La Tisseuse et le Trône muet en donnent les conséquences. Les quatre fins évoquées dans une proposition historique restent hors du contrat courant.

| Décision | Valeur de sauvegarde | Conséquence racontée |
|---|---|---|
| Libérer | `libre` | Les souvenirs reviennent aux vivants. Chacun choisit son visage. |
| Briser | `sans_masque` | Les artefacts disparaissent. Les talents doivent se réapprendre. L’Atelier conserve les échos jouables pour poursuivre l’exploration. |
| Garder | `gardien` | L’Anonyme prend le trône. Le premier décret donne aux masques le droit de refuser sa main. |

## 6. Combat et conception des zones

Les ennemis combinent projectiles et effets d’état. Les six boss constituent les jalons majeurs. Une attaque dangereuse doit être annoncée et posséder une réponse disponible au moment de la rencontre. Un boss ne doit pas exiger une forme que le parcours n’a pas encore donnée.

Une bonne zone introduit une capacité, la met en pratique, propose un détour, puis reconnecte un lieu connu. La carte et les objectifs doivent conserver le but actuel sans révéler tous les secrets. Les retours doivent rester intéressants grâce aux accès nouvellement ouverts, aux dialogues de masque et aux améliorations.

Le Palais reprend les sept gestes, dans l’ordre suivant. Présenter le Garde à la porte, franchir la herse en ruée avec la Corneille, survoler le vide avec la Phalène, nager avec le Crapaud, ouvrir la brèche avec le Colosse, restaurer le pont avec l’Horloger et traverser la cloison avec le Spectre. L’arène vient ensuite. Le Conservateur vise un point au sol. Le joueur doit pouvoir quitter ce point avant l’impact.

Les neuf familles d’ennemis ordinaires ont des portées et cadences distinctes. Les créatures invoquées ne paient aucun éclat. Un ennemi placé sur la carte en verse à sa première défaite. Le sommeil et le gel d’un gardien sont limités par une résistance temporaire. Le joueur doit donc savoir esquiver entre deux contrôles.

## 7. Direction visuelle, son et interface

La direction historique proposée reprend les codes d’un théâtre gothique où les masques sont expressifs, les costumes identifiables et les lieux marqués par leur fonction. Le rendu actuel reste celui d’un jeu 2D. Une future version 3D serait un chantier distinct.

**Critères artistiques proposés.** Chaque forme doit se distinguer par sa silhouette et sa gestuelle. La stabilité doit rester lisible et les portes identitaires reconnaissables. Un effet de transformation doit laisser voir les projectiles.

Les huit formes ont chacune trois poses dessinées, au repos, en course et à l’attaque. Une flèche indique la visée. L’image s’inverse vers la gauche. Les cycles complets dans quatre directions restent à dessiner.

Le journal associe à chaque souvenir une des [cinq peintures](../assets/journal.webp), de la corde du Guetteur au livre du Prince. Chaque tableau montre un geste. Le texte en donne le contexte et le témoignage facultatif en révèle une conséquence. Les [109 images réparties sur douze fichiers WebP](PROGRESSION.md#inventaire-artistique) comprennent ces cinq scènes.

Le moteur Web Audio synthétise les pas, attaques, impacts, dons et signaux d’interface. Chaque don possède un timbre propre, obtenu en combinant une onde et un bruit filtré. La reconnaissance des huit sons à l’aveugle reste à tester. Le choix de couper le son est local et persistant. Le [cahier d’auteur](VELMORA.md) propose une ambiance par lieu et des animations de marche et de combat directionnelles. Le [suivi du développement](PROGRESSION.md) distingue les illustrations, les poses et les animations restant à produire.

## 8. Contrôles et persistance

Les touches 1 à 8 donnent un accès direct aux formes acquises. La molette, les boutons d’épaule de la manette et les commandes tactiles de visage permettent de les parcourir. Sur téléphone, le jeu privilégie le paysage. Une interface textuelle expose les actions des menus et le statut du joueur. La navigation spatiale et les performances sur appareils physiques demandent des essais dédiés.

La sauvegarde automatique intervient après changements de zone, masques, améliorations, objets importants et boss. Le schéma 2 utilise `veilbound_save_v2` et sa copie `veilbound_save_v2_backup`. Le jeu peut migrer une partie `veilbound_save_v1`. Il restaure le point de couture valide de la zone ou son entrée, les formes acquises, les modifications de terrain et les récompenses obtenues. Une introduction interrompue reprend sur la diapositive enregistrée. La progression reste liée au navigateur, au profil et à l’origine du jeu.

## 9. Production et validation

La documentation relie chaque forme à ses obstacles et cartographie les sept zones et les retours. Toute modification d’un gardien, d’un Sceau ou d’une fin doit aussi préciser ses effets à la reprise d’une sauvegarde.

Les [tests de campagne](../tests/campaign-runtime.test.mjs) sollicitent le moteur avec des entrées contrôlées. Ils couvrent notamment les transitions entre régions, la réparation du pont, la rupture près des obstacles, la reprise après victoire et les trois conclusions. Le jeu prend en compte la préférence de mouvement réduit pour limiter les secousses et le voile rouge de dégâts. Le remappage et la taille de texte réglable restent des pistes distinctes.

Le [registre de progression](PROGRESSION.md) mesure les critères couverts, indique les contrôles complémentaires et garde les extensions hors du calcul. Les essais physiques et la validation de la publication ont leurs propres preuves.

## Sources

- [S1 — Présentation, formes, zones et règles](https://github.com/darknigthmare/veilbound-les-visages-du-monde-brise/blob/main/README.txt).
- [S2 — Provenance de la reconstruction](https://github.com/darknigthmare/veilbound-les-visages-du-monde-brise/blob/main/SOURCE_PROVENANCE.md).
- Le brief de transformation vient des échanges du 22 août 2026. La proposition associée fournit le cadre narratif.

