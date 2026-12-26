# Les Colosses de Velmora · 1.6.0

À l’entrée d’une arène, six socles forment deux files de trois autour de l’allée centrale. Chaque gardien a fait de son propre Sceau un matériau de défense. Les gens de la région savent ce qui se libère en le brisant.

## Lire l’arène

Les deux diamants sur chaque piédestal mesurent sa résistance. Deux coups ordinaires, un coup du Colosse de Cendre ou une onde de zone le brisent. Le tir d’un héros continue sa course. Chaque projectile ne peut entamer le même socle qu’une fois. Laissez un pilier entre le gardien et vous pour arrêter **un** de ses tirs. Les autres traits de la volée peuvent passer par la brèche. Une charge ou une frappe au sol peut aussi détruire un socle et poursuit son mouvement. Les piliers ne bloquent jamais les pas ni les esquives.

Lorsque le socle éclate, des fissures entourent un grand losange lumineux. Marchez dessus pour recevoir son effet. Il reste sur place jusqu’à son ramassage ou à la fin de la tentative. Le bandeau indique le bénéfice et le nombre recueilli entre deux rituels.

| Région | Matériau | Bénéfice | Occasion à saisir |
|---|---|---|---|
| Cité | Beffrois | Deux secondes de garde avec renvoi de projectiles | Garder le losange pour la seconde volée de la treizième cloche |
| Forêt | Ramures | L’esquive et le don sont immédiatement prêts | Traverser le premier axe et repartir en sens inverse |
| Marais | Conques | Retrouver un point de vie et dissiper le poison | Sortir du souffle en emportant une conque |
| Forge | Creusets | Une coulée brûle les ennemis dans un rayon de 95 unités pendant cinq secondes | Amener la Mère dans la braise après ses marteaux |
| Archives | Miroirs | Dissiper les projectiles ennemis et geler les adversaires | Ramasser au moment du double. Le Prince garde sa résistance habituelle aux gels successifs |
| Palais | Couronnes | Trois projectiles de 1,3 dégât, orientés vers la position du Conservateur à la récolte | Attendre qu’il s’immobilise pour annoncer ses lames |

## Deux métamorphoses par gardien

À deux tiers et un tiers de vie, les premières structures encore debout sur chaque flanc éclatent. Une attaque assez forte peut franchir les deux seuils d’un coup. La silhouette grandit, les anciennes menaces du gardien s’effacent et un [tableau peint](../assets/colossi.webp) s’ouvre à côté du combat. Le joueur peut encore frapper, courir, interrompre ou achever le gardien. Le pied du gardien reste la cible. Les trajectoires et les cercles d’impact passent devant la silhouette.

Avec le mouvement réduit, le tableau et les débris apparaissent directement en position finale. L’interface textuelle annonce la forme, le geste à éviter et les effets disponibles. Les commandes d’attaque et de déplacement restent les mêmes sur ordinateur, manette et écran tactile.

## Couronnes et reprise

Le troisième et le sixième losange rendent chacun jusqu’à 30 points de stabilité. Vaincre le gardien après avoir récolté au moins trois losanges dans la même tentative inscrit une couronne dans l’Atlas et ajoute trois points de stabilité maximale, dans la limite de 400. La victoire reste possible sans en collecter. La couronne est facultative et ne change ni les cinq Sceaux ni le total de 37 étapes.

Une défaite ou une reprise avant la victoire rend au gardien sa première forme et à l’arène ses six socles. Sortir à pied du cercle ne restaure aucun socle. Le marqueur `laurel_<région>` est enregistré avec la victoire dans l’emplacement en cours. Les victoires obtenues avant la version 1.6 restent valides. Une [Éclipse](CYCLES.md) donne une nouvelle occasion de remporter les six couronnes sans effacer la campagne.

## Vérification

Les [tests des arènes](../tests/titans.test.mjs) couvrent les effets des six matériaux, les couverts, les charges, les ondes, la pause, la défaite et le rechargement. Les [tests des phases](../tests/guardian-phases.test.mjs) et les [tests des Éclipses](../tests/cycle.test.mjs) vérifient la chronologie des rituels et leurs issues à pied.
