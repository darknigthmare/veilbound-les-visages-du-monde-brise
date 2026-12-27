# Inventaire des images de Velmora · 1.10.0

Le [catalogue de l’édition 1.10.0](PROGRESSION.md) compte **493 éléments dans 36 fichiers WebP**, dont **216 poses** des huit formes jouables. Aux 410 images de la 1.5.0 s’ajoutent 58 images pour les Heures, les habitants, les compagnons, les talents, les transformations des gardiens et l’automate articulé. Les Sentiers ajoutent les 16 expressions des compagnons et 9 portraits d’élites. Chaque case compte une fois, même si le moteur la retourne ou la réemploie. Les deux icônes PNG de l’application reprennent le masque de l’Anonyme et sont exclues de ce décompte.

La 1.7.0 réutilise les atlas de couleur des sols et murs. Les surfaces GPU de profondeur, de lumière et de composition sont générées pendant le jeu. Le [rendu des décors](LUMIERES.md) ne change donc pas le nombre de sprites ou de planches.

Les illustrations originales ont été générées avec ImageGen, puis assemblées et conditionnées en WebP. La grille de chaque fichier reprend `ART_GRID` dans [game.js](../game.js). Les colonnes précèdent les rangées. L’indice zéro désigne la case supérieure gauche. On avance vers la droite puis à la ligne suivante.

## Les 36 planches

| Fichier | Grille | Cases | Taille d’une case en pixels | Contenu et usage |
|---|---|---:|---|---|
| [voices](../assets/voices.webp) | 4 × 2 | 8 | 384 × 384 | Tisseuse, Sentinelle, Contrebandière, Enfant-Racine, Médecin, Automate, Archiviste et ancien reflet dans les dialogues |
| [actors](../assets/actors.webp) | 4 × 6 | 24 | 192 × 192 | Repos, course, attaque. Deux rangées par pose |
| [compass](../assets/compass.webp) | 4 × 4 | 16 | 192 × 192 | Deux rangées de dos, deux de profil droit |
| [masks](../assets/masks.webp) | 4 × 2 | 8 | 192 × 192 | Portraits, autels, roue et Métier |
| [foes](../assets/foes.webp) | 4 × 4 | 16 | 192 × 192 | Neuf familles d’ennemis, six gardiens dans l’ordre du voyage, puis la Tisseuse |
| [items](../assets/items.webp) | 4 × 4 | 16 | 160 × 160 | Sept habitants, trône, portail, coffres fermé et ouvert, métier, point de couture, éclat, cœur, stabilité |
| [relics](../assets/relics.webp) | 4 × 2 | 8 | 160 × 160 | Cloche, Racine, Marée, Braise, Nom, livre, autel, grille |
| [floors](../assets/floors.webp) | 4 × 2 | 8 | 256 × 256 | Sols des sept lieux, puis eau |
| [walls](../assets/walls.webp) | 4 × 2 | 8 | 256 × 256 | Parois des sept lieux, puis abîme |
| [monuments](../assets/monuments.webp) | 4 × 4 | 16 | 256 × 256 | Éléments d’architecture, grands arbres et statues |
| [ornaments](../assets/ornaments.webp) | 4 × 4 | 16 | 160 × 160 | Mobilier, végétation basse et détails du sol |
| [world](../assets/world.webp) | 2 × 4 | 8 | 576 × 324 | Atelier, Cité, Forêt, Marais, Forge, Archives, Palais et Effacement pour le journal vide |
| [dusk](../assets/dusk.webp) | 1 × 1 | 1 | 1 672 × 941 | Accueil principal. L’Anonyme tient une aiguille devant le clocher au crépuscule |
| [title](../assets/title.webp) | 1 × 1 | 1 | 1 672 × 941 | Ancien accueil conservé pour les commandes et les crédits ouverts depuis le titre, ainsi que pour le fond de secours |
| [cinema](../assets/cinema.webp) | 1 × 4 | 4 | 1 086 × 362 | Prologue. Effacement, Conservateur, Anonyme et Tisseuse |
| [journal](../assets/journal.webp) | 1 × 5 | 5 | 800 × 240 | Souvenirs du Guetteur, de l’Éclaireuse, de la Nageuse, du Fondeur et du Prince |
| [ends](../assets/ends.webp) | 1 × 3 | 3 | 1 024 × 512 | Épilogues des choix Libérer, Briser et Garder |
| [bearings](../assets/bearings.webp) | 4 × 4 | 16 | 176 × 176 | Appuis diagonaux sud-est et nord-est |
| [stride](../assets/stride.webp) | 8 × 10 | 80 | 160 × 160 | Pas et impulsion par angle |
| [duel](../assets/duel.webp) | 8 × 10 | 80 | 160 × 160 | Arme levée, impact ou suspension du rituel |
| [ascended](../assets/ascended.webp) | 3 × 2 | 6 | 320 × 320 | Formes intermédiaires des gardiens dans l’ordre des régions |
| [crowned](../assets/crowned.webp) | 3 × 2 | 6 | 320 × 320 | Formes finales dans le même ordre |
| [rebirth](../assets/rebirth.webp) | 4 × 2 | 8 | 256 × 256 | Sept refuges et la maison d’Éloi éclairée |
| [vaults](../assets/vaults.webp) | 3 × 2 | 6 | 512 × 512 | Décors des caveaux de la Cité au Palais |
| [regalia](../assets/regalia.webp) | 4 × 4 | 16 | 224 × 224 | Huit masques de cérémonie puis huit broches |
| [eclipse](../assets/eclipse.webp) | 3 × 2 | 6 | 352 × 352 | Formes finales alternatives des gardiens |
| [cast](../assets/cast.webp) | 4 × 4 | 16 | 320 × 320 | Quatre expressions par interprète |
| [echoes](../assets/echoes.webp) | 2 × 2 | 4 | 768 × 432 | Entretiens, tribunal, lettre et métier aux cinq Sceaux |
| [colossi](../assets/colossi.webp) | 2 × 3 | 6 | 768 × 432 | Tableaux de métamorphose des gardiens, du Maréchal au Conservateur |
| [allies](../assets/allies.webp) | 4 × 2 | 8 | 352 × 352 | Portraits d’Ysée, Baran, Lin et Quatre puis silhouettes de voyage dans le même ordre |
| [citizens](../assets/citizens.webp) | 4 × 4 | 16 | 224 × 224 | Deux habitants par région de l’Atelier au Palais, puis deux animaux de l’Atelier |
| [talents](../assets/talents.webp) | 4 × 4 | 16 | 208 × 208 | Deux emblèmes de voie par visage, de l’Anonyme au Spectre |
| [hours](../assets/hours.webp) | 2 × 2 | 4 | 768 × 432 | Aube, midi, crépuscule et nuit sur le cadran |
| [armature](../assets/armature.webp) | 4 × 2 | 8 | 256 × 256 | Corps, articulation, bras, avant-bras, main, plume et pièces du balancier |
| [expressions](../assets/expressions.webp) | 4 × 4 | 16 | 314 × 314 | Colonnes par compagnon dans l’ordre Ysée, Baran, Lin et Quatre. Rangées au repos, en parole, paupières ou obturateur fermés puis apaisement |
| [hunt](../assets/hunt.webp) | 3 × 3 | 9 | 418 × 418 | Dans l’ordre du carnet, du Bourdon au Découseur |

Les deux planches des Sentiers ont été peintes avec ImageGen à partir de la rangée haute de `allies` et des neuf premières cases de `foes`. Les fichiers d’origine restent dans le jeu. Les deux nouvelles images ont été encodées en WebP avec une qualité de 90. Le cadrage serré s’applique aux conversations et aux fiches. Le mouvement réduit conserve une attitude stable par réplique.

## Les Heures de Velmora à l’écran

**Le cadran.** Dans la [vue des Heures](HEURES.md), le panorama montre la période actuelle. La sélection d’une heure future permet de lire la prévision avant de confirmer l’attente. Dans le monde, `sunlight` fait varier la direction des ombres et la couleur de la lumière progressivement. `drawDaylight` ajoute des reflets étirés sous les lampes par temps humide. Les cercles de pluie au sol disparaissent pendant le combat contre un gardien.

**L’automate.** Dans `drawAutomaton`, le corps porte les ailes et les épaules. Faire pivoter le bras entraîne l’avant-bras et la main. Le coude puis le poignet ajoutent chacun leur rotation. Une seule plume répétée six fois dessine une aile. Le visage vient de la case 6 de `regalia`. La silhouette accompagne le cadran, l’Atelier, le changement de masque et les deux dernières formes du Conservateur. Le balancier d’or des sept tournées emprunte la dernière pièce de `armature`. Ces assemblages réutilisent les images sans ajouter de poses au décompte du héros.

**Les repères.** Dans `citizens`, les indices pairs de 0 à 12 désignent les expéditeurs des plis et les indices impairs de 1 à 13 leurs destinataires. Dans `allies`, ajouter quatre à l’indice du portrait donne la silhouette qui suit le héros. Dans `talents`, la paire d’emblèmes indique les deux voies d’un visage indépendamment du rang sélectionné.

**Les gardiens.** Chaque [tableau de métamorphose](COLOSSES.md) accompagne les passages en formes II et III. La silhouette sur le terrain vient de `ascended`, de `crowned` ou de `eclipse`. Pour contrôler le cadrage, vérifier simultanément le pied du gardien, le contour de la prochaine attaque et les losanges des socles brisés.

## Orienter les huit formes

La constante `MASK_ORDER` donne le même indice de forme de 0 à 7 sur les planches du personnage. Quand la grille compte quatre colonnes, la première rangée de chaque groupe contient l’Anonyme, le Garde-Cloche, la Corneille Voleuse et la Phalène Lunaire. La seconde contient le Crapaud des Profondeurs, le Colosse de Cendre, l’Horloger Fendu et le Spectre des Archives.

| Vue | Planche | Indices | Exemple pour la Corneille |
|---|---|---|---|
| Repos de face | `actors` | 0 à 7 | 2 |
| Course de face | `actors` | 8 à 15 | 10 |
| Attaque vers le bas | `actors` | 16 à 23 | 18 |
| Dos, vers le haut | `compass` | 0 à 7 | 2 |
| Profil droit | `compass` | 8 à 15 | 10 |
| Profil gauche | `compass` retournée horizontalement | 8 à 15 | 10 en miroir |

Dans `Player.motionPose`, la ruée conserve son cap et l’attaque conserve la visée de la frappe. Le choix de la pose suit l’octant le plus proche. La portée du coup et la pointe claire utilisent l’angle exact. Au repos dans l’Atelier, l’Anonyme regarde le joueur.

Pour `stride` et `duel`, la colonne correspond à la forme. Les cinq paires de rangées couvrent le sud, le sud-est, l’est, le nord-est et le nord. Un miroir fournit les trois autres angles. Dans chaque paire, le pas et l’impulsion alternent sur `stride`. Les appuis de `actors`, `compass` et `bearings` les séparent. Le cycle suit la distance réellement parcourue, y compris au contact d’un mur.

La première rangée de chaque paire de `duel` arme le coup. La deuxième montre son impact, sauf au sud où `actors` contient déjà cette pose. Les cases 8 à 15 de `duel` servent donc à la suspension du changement de masque. L’ancien visage se soulève, le nouveau apparaît de face au centre du fil et repart dans la direction choisie. La ruée comporte une impulsion, un vol et une réception. En mouvement réduit, le coup, le cap et la forme restent lisibles sans la traînée, le soulèvement ni les battements de marche.

La végétation de bordure suit le vent de la région. Les reflets des décors et du héros utilisent le même dessin que l’objet sur la rive, limité au contour des cases d’eau. Les ombres s’orientent en fonction du porteur et les projectiles éclairent le sol. Les animations du climat reposent sur le temps de jeu. Le mouvement réduit les fige.

## Repères du décor

Les deux planches de décor s’organisent par paires. Chaque ligne du tableau indique les deux mêmes indices à lire dans les deux fichiers. Les dernières cases proposent des éléments complémentaires. Les images des sols et des parois couvrent chacune un motif de quatre dalles de côté.

| Indices | Lieu ou famille | Monuments | Ornements |
|---|---|---|---|
| 0, 1 | Atelier | Arche au masque, colonne drapée et brasero suspendu | Masque parmi les bougies, cercle doré |
| 2, 3 | Cité | Clocher d’ardoise, tour à bannière bleue | Caisses et tonneau, réverbère |
| 4, 5 | Forêt | Arbre noueux, pilier couvert de lierre | Fougères fleuries, lys et champignons |
| 6, 7 | Marais | Saule aux lanternes, arche et visage englouti | Roseaux, nénuphars |
| 8, 9 | Forge | Four au foyer rouge, chaudière à vapeur | Enclume enchaînée, brasero |
| 10, 11 | Archives | Bibliothèque, statue à livre ouvert | Livres et rouleaux, cristal violet |
| 12, 13 | Palais | Statue couronnée au masque, colonne ailée | Bannière solaire, roses rouges |
| 14, 15 | Compléments | Maison à colombages, portique à cloche | Grille de métal, roche fissurée de lave |

Dans la Cité, les deux derniers monuments servent à la quête de la treizième maison. La porte apparaît assombrie avant la décision. Le portique repère la corde. Les deux derniers ornements indiquent des règles de terrain différentes. La grille signale une dalle brûlante et la roche fissurée un obstacle que le Colosse peut briser.

## Portraits de dialogue

`renderDialogue` cherche le personnage par son nom sur la carte. Pour les interprètes du Théâtre, `stageFace` sélectionne une pose dans `cast`. Chaque ligne correspond à un personnage, dans l’ordre Tisseuse, Conservateur, Contrebandière, Sentinelle. Les quatre compagnons utilisent la première ligne de `allies`. Les huit portraits historiques viennent de `voices`. La [banque de voix françaises](VOIX.md) est une ressource audio séparée. Le Trône muet, les échos des lieux et les objets gardent une mise en page pleine largeur. Une image indisponible laisse le texte intact.

## Accueil et pause

`renderTitle` charge en priorité le portrait au crépuscule. Si `dusk` manque, `renderTitleBackground` essaie `title`, puis dessine le fond sur Canvas. En pause, `title` passe sous un voile sombre et `world` illustre la région à côté du menu. Lors d’un contrôle visuel, ouvrir aussi les commandes depuis l’accueil pour vérifier le cadrage de l’ancien portrait.

## Refaire une planche

Garder les mêmes proportions, transparences et indices de `ART_GRID`. Les fichiers versionnés dans [assets](../assets/) font foi. Pour une pose supplémentaire, partir du dessin au repos puis contrôler l’alignement des pieds et la marge autour des armes, de la cape et des ailes. Vérifier le détourage sur un sol sombre et un sol clair. Pour les monuments, vérifier que les passages, les attaques au sol et les objets à ramasser restent visibles. À l’accueil, conserver la moitié gauche sombre pour le menu et laisser le titre au rendu Canvas.

Après remplacement, adapter la version du cache, reconstruire le jeu, tester le HTML autonome et comparer le résultat en paysage sur téléphone et sur ordinateur.

<details>
<summary>Consignes originales de la série 1.2.0, conservées dans leur langue de travail</summary>

### actors

```text
Use case: stylized-concept. Production-ready TRANSPARENT sprite atlas, exactly FOUR columns and TWO rows, wide 2:1, eight individual isolated complete full body playable characters on transparent alpha. ONE small centered figure inside each equal square, each uses 74% cell height with CLEAR empty space separating them. No overlapping or touching even at edges. No grid lines text labels titles ground shadow circles or background. Top-down adventure RPG, elevated 35-degree looking down slightly, ALL face camera, same standing battle pose. Very crisp hand-painted 2D fantasy pixel sprites, large heads, short 2.4 heads proportions, thick dark edges, high contrast rim lighting, luminous eyes, saturated deep jewel colors and old gold accents. Each is a transformed hooded masked traveler. ROW ONE left to right: 1 deep petrol navy cloak with burgundy scarf and white cracked porcelain blank oval mask with two black eye holes golden seam wielding silver needle; 2 bulky gold bell helmet with blue mantle and gold knight sword; 3 sharp raven mask long beak and purple-black feather cape twin talons; 4 lunar moth priest with spread silvery cyan moth wings and antennae. ROW TWO left to right: 1 squat jade toad warrior web feet giant eyes; 2 hulking broad charcoal volcanic rock golem with hot orange glowing cracks two huge fists; 3 brass clockmaker with turquoise clock-face mask and gear crown ornate teal robes; 4 lavender hooded ghost with floating pale grinning mask, lavender torn spectral misty robes. Each design distinct, clear silhouette. Eight unique subjects ONLY.
```

### masks

```text
Use case: stylized-concept. A wide 2:1 TRANSPARENT atlas, EXACTLY 8 isolated wearable MASK ICONS for an original Gothic fairy tale action RPG, in a precise grid of FOUR columns by TWO rows. ONE mask perfectly centered per equal cell floating on true alpha, each uses 75% of each cell with clear empty margin on every side. FRONT view of each collectible artifact, just the masks, NO heads or body underneath, no hoods or interfaces, labels, frame, lettering, cast shadows. Bold high contrast silhouettes, exquisite hand-painted fantasy gouache rendering, dark contours, worn metal and enamel, antique gold filigree. ROW 1 left to right: 1 simple ivory blank pointed porcelain mask two black almond eye holes and a single diagonal gilded kintsugi crack fixed with three sewing stitches; 2 ornate golden bell-shaped closed guard helmet blue accents; 3 black raven beaked mask in purple feathers; 4 beautiful lunar moth mask spreading cyan wings. ROW 2 left to right: 1 emerald toad mask golden round eyes; 2 volcanic charcoal golem mask orange lava seams; 3 brass clock mask with teal face golden gears; 4 ethereal lavender grinning white ghost mask with blue flames. Strict 4 x 2 grid.
```

### relics

```text
Use case: stylized-concept. A wide 2:1 2D game PROP atlas: exactly FOUR columns and TWO rows of 8 isolated hand-painted items floating on empty transparent alpha. Even grid, each square has one complete item centered with very generous padding on every side! NO text icon borders backdrop captions shadows or UI. Painterly dark fantasy gothic, crisp high contrast edges, gold highlights. Top row left to right: one antique golden bell pendant, one intricate glowing jade tree root amulet, one luminous turquoise sea-wave jewel pendant, one fiery red ember locket. Bottom row left to right: one violet quill pen and scroll amulet, one small floating open glowing book with lavender pages, one small stone ornate altar holding two gold candlesticks with empty space above, one black wrought iron portcullis with a raven ornament. All separated by space.
```

### foes

```text
Use case: stylized-concept. A production sprite atlas on TRUE TRANSPARENT alpha: exactly SIXTEEN separate dark fairy tale monster sprites in 4x4 equally spaced square cells. SQUARE image. 4 columns by 4 rows, ONE fully visible compact isolated creature centered per square with generous clean air padding on all sides. Strict even spacing, no overlap, no gridlines, no text, no background, no ground or extra effects. Top-down adventure RPG front views from 35° above. Bold jewel-toned hand-painted pixel art, large heads, short 2.4 heads proportions, thick dark edges, high contrast rim lighting, luminous eyes, Gothic masks, ornate miniature dark costumes. ROW 1: a silver bell guard knight with spear, a leather hooded archer with bow, a dark green thorn wolf, a blue flame wisp with mask. ROW 2: green translucent slime blob with skull, a curled teal swamp leech, a copper furnace robot, a levitating purple librarian with book. ROW 3: a hooded dark mask hunter with hooked blades, ONE majestic armored marshal crowned in golden bells with red tassels, ONE spectral white doe with lightning antlers, ONE teal drowned choir monster with 3 howling fused masks on its body. ROW 4: a gigantic fiery bronze mother furnace goddess with smoking shoulders, a princely violet aristocrat fanning multiple white masks, the final dark king thin and regal in black with a single golden faceless mask and high spiked radiant crown, a masked old weaver woman with ivory headdress plum robes golden spindle. Strict 4 x 4.
```

### items

```text
Use case: stylized-concept. Production-ready TRANSPARENT video game sprite atlas, exactly FOUR columns and FOUR rows, square 1:1, sixteen isolated individual props on transparent alpha. ONE small compact subject inside each equal square, center in its cell, use 72% of cell with CLEAR empty space. NO overlap no cropping, no floor or ground, no UI boxes no grid lines no words letters numbers or text. Elevated front view for a 2D role playing game, painterly miniature pixel art with crisp dark outlines, high contrast rich jewel colors, gilded details, gothic theater. Row 1 left to right: 1 deep blue cloaked blind sentinel with white blindfold and lance, 2 plum raven-feather smuggler woman with scarf, 3 tiny wood forest dryad with twigs on head, 4 reed doctor in jade robes with plague mask. Row 2: 1 small clockwork butler with cracked clock head, 2 robed silent archivist with white porcelain mask holding a violet book, 3 transparent wraith clone in grey hood and broken mask with red scarf, 4 empty majestic golden throne. Row 3: 1 open arched portal filled with swirling turquoise energy, 2 gilded dark wooden chest closed, 3 same chest open empty, 4 an elaborate tall upright golden weaving loom with red threads. Row 4: 1 large silver needle with glowing thread stuck in stone checkpoint, 2 small golden irregular crystal shard, 3 glowing garnet red heart gem, 4 small ornate blue hourglass crystal. 4x4 grid layout, all sixteen items distinct, padded transparent alpha background.
```

### cinema

```text
Use case: illustration-story. Portrait image made of four wide 16:9 horizontal landscape paintings stacked vertically in four rows from top to bottom exactly equal height. Full bleed, no gaps, lines, lettering, text, watermarks or UI. Emotional, dark, original narrative game cutscenes of a haunting gothic theatrical fantasy. Four DIFFERENT handcrafted paintings, Art Nouveau silhouettes, thick gouache, expressive dry brush highlights, antique gold threads and ink shadows. 1 TOP QUARTER: appalled crowd of masked townsfolk in gothic medieval city street at dusk, the white porcelain masks on their faces dissolve into airborne shards and golden thread. 2 SECOND QUARTER: a menacing regal tall man with a faceless smooth blank metallic GOLD mask and a tall spiked radial golden crown wearing a high black feather collar, looking down upon us, gothic scarlet curtain background. 3 THIRD QUARTER: close up of lonely traveler with tattered midnight teal hood, burgundy scarf and white ivory mask cracked with gold stitches, crouched staring into a broken mirror reflecting only darkness, violet moonlight. 4 BOTTOM QUARTER: close-up of ancient weaver's elegant fingers guiding a shimmering gold thread and steel needle to repair a cracked porcelain white mask in a candlelit indigo workroom. Four distinct stacked paintings from top to bottom full bleed, no text.
```

### ends

```text
Use case: illustration-story. A single portrait-shaped game illustration atlas 2:3 aspect ratio, split into THREE EQUAL horizon-wide horizontal landscape paintings stacked vertically in 3 exact equal-height rows top middle bottom, no gutters, full bleed. Three alternative endings of Velmora, a fantasy kingdom of golden threads and masks. Each is a standalone wide panoramic painting. Gothic art nouveau gouache, expressive painterly shadows, restrained decorative gold, muted jewel tones, silhouettes, strong emotional composition. TOP THIRD: liberated porcelain masks take flight from the hands of an astonished crowd like migrating birds, golden threads cut loose above the towers of an ancient cathedral town at a hopeful luminous green-gold dawn. MIDDLE THIRD: one abandoned broken blank white porcelain mask split in half on the cobbled street foreground, two unmasked adults walk away hand in hand toward a pale blush sunrise beyond destroyed arches in the distance. BOTTOM THIRD: single sinister solitary figure in regal black robes wearing one golden faceless mask on a giant gold gothic throne holding golden puppet strings controlling the bowed heads of a kneeling crowd in red crimson darkness. No text logos lines borders or gutters. Exactly THREE landscape scenes, equal height rows.
```

### world

```text
Use case: stylized-concept. A 2 by 4 sprite atlas of eight distinct full bleed cinematic landscape illustrations in a grid of TWO COLUMNS and FOUR ROWS, portrait overall image 8:9. EIGHT wide rectangles exactly 16:9 INSIDE the grid, no gutters, equal panels, no lines or frames, no words. Eight rich hand-painted gauches for Velmora, a ruined gothic fantasy realm where human memories were sewn into ceramic masks. Bold dry brush strokes, silhouettes, atmospheric layered mist, jewel-tone lighting, Art Nouveau. One wide establishing shot per panel. READ LEFT to RIGHT: row 1 (left) a purple medieval weaver workshop with a mighty glowing golden loom, gold silk and porcelain masks (right) blue slate cathedral bell towers and gold bells over city rooftops. Row 2 (left) green upside-down forest canopy of gigantic inverted trees over a violet ravine with a glowing moth (right) turquoise swamp of reflections with pale submerged singing porcelain masks and amber reeds. Row 3 (left) giant lava foundry with swinging iron chains and crimson hammer over an anvil (right) vast ruined library, indigo stained glass, violet ghostly papers. Row 4 (left) opulent ivory throne in a hall of black masks on pale columns and gold threads (right) the world breaking apart as white porcelain faces fall like petals over floating gothic ruins against a blood red eclipsed evening sun. Eight entirely separate scenic pictures, edge-to-edge. No bands, triptychs or text.
```

### floors

```text
Use case: stylized-concept. Texture atlas 4 columns by 2 rows, exactly eight seamless tiles filling rectangular wide 2:1 image, NO space between tiles, no border, no labels, no text. Top down orthographic 2D game fantasy RPG environment floor textures, dense miniature painterly pixel brushwork, crisp, atmospheric Gothic, very muted medium dark backgrounds with subtle small detail. Make every cell a simple flat square material swatch viewed STRAIGHT DOWN, tileable in both directions. No perspective, no characters or objects, no center focal points, no lighting vignettes. Top row left to right: 1 dark plum slate cobble with thin scattered gold seams; 2 night blue-grey worn gothic paving stones; 3 forest floor dark leafy green moss and roots; 4 muddy olive swamp stones and small reeds. Bottom row left to right: 1 sooty charcoal forge bricks with thin dull copper embers; 2 indigo geometric antique patterned library floor tiles; 3 mauve cracked imperial marble with thin golden veins; 4 dark turquoise water ripples from directly overhead. STRICT UNLABELED GRID OF EIGHT SQUARE TEXTURES 4x2 edge-to-edge.
```

### walls

```text
Use case: stylized-concept. Texture atlas 4 columns by 2 rows, exactly eight different tileable repeating top-down video game textures filling wide 2:1 image, NO space between tiles, no border, no labels, no text. Top down orthographic 2D game fantasy RPG map impassable terrain, dense crisp painterly pixel brushwork, ornate Gothic, medium-bright highlights and strong shadows. Every cell is a square material swatch viewed STRAIGHT DOWN, tileable in both directions. No perspective, no characters, no central focal point, no lighting vignettes. Top row left to right: 1 dense deep purple carved amethyst gothic wall blocks with gold decorative embossed Celtic ornaments; 2 light slate-blue gothic carved stone battlements in tight grid; 3 dense bright emerald green tree canopy with golden leaves and deep shadows; 4 packed verdigris blue-green mossy boulders with ivy. Bottom row left to right: 1 intricate rusty bronze riveted boiler plate and orange pipes; 2 dense stacks of old books with golden bindings and plum spines; 3 pale pink ivory and gold floral carved baroque marble blocks; 4 dark purple star filled nebula with sharp black obsidian splinters floating in space. STRICT UNLABELED GRID OF EIGHT SQUARE TEXTURES 4x2 edge-to-edge.
```

### title

```text
Use case: stylized-concept. A highly polished panoramic 16:9 painted title background for an original 2D gothic theater action RPG VEILBOUND. Full bleed landscape, absolutely NO text or lettering, no typography, logos or UI. STRONGLY ASYMMETRIC: the LEFT 46% must be quiet deep blackened indigo shadows for menu overlay, streaked by a few thin golden sewing threads. On the RIGHT at x=72%, dramatic large waist-up three-quarter portrait of an anonymous slender adult wanderer in a windswept tattered dark petrol-blue hooded cloak with a burgundy scarf, wearing an elegant expressionless cracked ivory ceramic oval mask with empty black almond eyes, one glowing kintsugi seam sewn through with gold thread, holding a long bronze tapestry needle. Looking left. A vivid pale honey moon halo frames the character, distant crumbling Gothic bell spires and a few small levitating mask fragments against dusky misty teal twilight, ochre motes. Hand-painted gouache, confident expressive dry brush shapes, Art Nouveau silhouettes, restrained etched ornament, jewel-tone lighting. Poignant, solemn and beautiful. No frame or edge border.
```

### stride

```text
Edit this transparent 4x2 game sprite atlas to make a SECOND animation pose for each of the exact 8 characters. Preserve all costume details, faces, proportions, identity, grid cell positions, palette, pixel art and designs EXACTLY. Make only the poses different. All eight figures are moving, mid-STRIDE RUN pose: each figure reaches their left boot significantly forward, other foot behind and lifted high, knees bent, opposing arms swinging, cape flaring, fast athletic forward run towards the camera a little towards the right. Visible separation between both feet. Flying moth wings sweep upwards, spectral ghost leans and trails backwards. Same positions in 4 columns and 2 rows. Eight full bodies with room around each. No overlapping or clipping. Nothing else, no words. Fully transparent. Wide 2:1 atlas.
```

### strike

```text
Edit this transparent 4x2 game sprite atlas to make a SECOND animation pose for each of the exact 8 characters. Preserve all costume details, faces, proportions, identity, grid cell positions, palette, pixel art and designs EXACTLY. Make only the poses different. All eight figures in individual dynamic ATTACK POSES, lunging with their right hand stretched to the right in a forceful striking action. The Anonyme slashes with a silver needle, knight thrusts with sword, raven uses sharp talons, moth has folded wings with glowing antennae, toad spits a green bubble, colossus punches, clockmaker holds up glowing dial, ghost casts purple magic. No particle effects beyond the body. Same positions in 4 columns and 2 rows. Eight full bodies with room around each. No overlapping or clipping. Nothing else, no words. Fully transparent. Wide 2:1 atlas.
```

### journal

```text
Original collectible storybook page atlas for VEILBOUND, painterly gothic 2D fantasy video game. STRICT portrait layout 2:3 with EXACTLY FIVE wide cinematic landscape illustrations edge-to-edge vertically stacked, five equal-height horizontal bands each exactly one fifth of the canvas (each 3.33:1 wide scene). NO gutters, no text, no writing or letters, no frame, no border. Each separate full-bleed picture is a single legible scene with a different color palette and a strong focal point. Delicate detailed hand painted gouache, rich shadows, sharply lit gold details, romantic, high-contrast shapes. TOP BAND 1: a tired medieval watchman in blue with a gold bell-shaped helm is pulling on a heavy rope to ring a huge bronze bell, a lost street of warm candlelit windows reflected in the bell, blue sunset. BAND 2: an adult cloaked moth scout with white wings tying a red ribbon to a tree root to mark a path across an upside-down green forest, violet sky below. BAND 3: teal moonlit swamp, a woman diver reaching from under the water, surface mirror reflections with three hands each reaching differently, one letting a wooden oar drift away amid lilies. BAND 4: a bearded elderly smith in leather apron offers a blank porcelain face to a brass automaton at a workbench, bright molten orange forge sparks. BOTTOM BAND 5: prince with short black hair in plum robe at a library table, his hand holding the last page of an open blank book, shadows of many white porcelain masks watching him from violet darkness. Exactly five separate scenes, shown in that order. No gore.
```

</details>
