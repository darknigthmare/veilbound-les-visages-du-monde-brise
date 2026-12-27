# Lumières de Velmora · Rendu 1.7.0

La [révision 1.8.0](GESTES.md) ajoute des normales de surface, de la rugosité, un halo sélectif et des reflets. Cette page détaille les huit effets qui leur servent de base.

Dans **Commandes → Lecture → Éclairage de Velmora**, ouvrez le sélecteur au clavier, à la souris ou au toucher. Sur la manette, placez le focus sur le réglage puis appuyez sur A pour passer au mode suivant. Reprenez la partie pour observer le résultat. Le réglage local `veilbound_lighting_v1` est indépendant des sauvegardes de campagne et d’Éclipse.

| Mode | Décor | Carte d’ombre | Lumière atmosphérique |
|---|---|---|---|
| Automatique | Détaillé au clavier, léger sur écran tactile | Selon le palier | Baisse d’un palier après deux séries lentes consécutives |
| Lumière détaillée | 1 280 × 720 | 1 024² | 480 × 270, dix échantillons par rayon |
| Lumière légère | 896 × 504 | 512² | 224 × 126, cinq échantillons par rayon |
| Classique | Canvas 2D | Ombres au sol dessinées | Voile, météo et faisceaux 2D |

L’automatique observe des séries de 90 intervalles d’affichage en jeu. La moyenne doit dépasser 32 ms en détaillé ou 47 ms en léger sur deux séries de suite pour déclencher la réduction. Les interruptions de 300 ms et plus sont ignorées. Le palier ne remonte pas au milieu d’un combat. Le joueur peut forcer le réglage ou réactiver l’automatique. Les textes, le héros et les alertes restent à la résolution de l’interface dans les quatre modes.

## Comment regarder les effets

1. Dans l’Atelier, placez-vous au sud du miroir. Comparez l’aube, midi et la nuit depuis **Pause → Heures**. Regardez la longueur de l’ombre des colonnes et la tache dorée autour du personnage.
2. En Forêt, traversez un bord d’ombre dans les feuillages. Les trouées de lumière se déplacent avec le vent. Dans les Marais, essayez une esquive du Crapaud sur l’eau. Les gouttes dessinent des anneaux à la retombée.
3. À la Forge, comparez les gerbes d’un pas et celles d’une frappe. Brisez un socle dans une arène. L’ombre de son volume disparaît avec lui et le losange reste visible.
4. Activez le mouvement réduit. Le vent animé, les oscillations de l’eau et les nouvelles gerbes s’arrêtent. L’heure de la partie, la météo, les signaux des ennemis et la possibilité d’agir restent disponibles.

## Traitement des huit effets

| Technique | Usage réel et limites |
|---|---|
| Albédo | Les atlas de sols et de murs alimentent la couleur diffuse avant éclairage. Les couleurs peintes sont converties en lumière linéaire par une approximation gamma 2. La couche de détail conserve tapis, joints, gravures et ombres de contact peintes. Les couleurs servent d’estimation artistique de la réflectance. |
| Instanciation GPU | Les murs contigus d’une rangée sont réunis. Un seul appel `drawArraysInstanced` dessine les volumes qui projettent les ombres. La géométrie des personnages affichés reste celle des sprites Canvas. |
| Shadow mapping | Des prismes orthographiques simplifiés représentent les murs, les décors, les grilles, les obstacles, les socles intacts et les combattants. Rendu de profondeur 24 bits depuis la lumière, comparaison filtrée sur quatre points du sol. La direction et la longueur suivent l’heure. Les volumes ne servent jamais aux collisions. |
| Diffusion atmosphérique | Atténuation exponentielle, diffusion simple de Rayleigh et de Mie, densité par climat et profondeur apparente. La phase de Mie est approchée par Henyey-Greenstein. |
| Diffusion sous la surface | Approximation en espace image sur les matières végétales des sols de la Forêt et des Marais. L’éclairement est diffusé à deux distances avec des poids différents par canal. Le bord d’une ombre transmet un peu de vert et d’or. Aucune épaisseur de peau ou anatomie 3D n’est simulée. |
| Gerbes de particules | Jusqu’à 96 éléments au sol, aléatoire séparé du jeu. Poussière, feuilles, gouttes, braises et impacts. Les gerbes réagissent à l’axe, au vent, à la gravité et aux rebonds. Le dessin Canvas reste disponible sans WebGL. |
| Rais de lumière | Les ouvertures modulées par le vent filtrent la lumière. Plusieurs lectures de la profondeur le long du trajet vers la caméra rendent les occultations visibles dans la brume. La contribution baisse en combat. |
| Courbe filmique | Le fragment combine les lumières directes et indirectes en flottant puis comprime les hautes lumières et rétablit le contraste avant la sortie écran SDR. Le traitement concerne le décor. Les couleurs des télégraphes, les visages et les sous-titres gardent leur rendu d’origine. |

## Intégration et diagnostic

[rendering.js](../rendering.js) expose une passe WebGL 2 sur une surface séparée. Le moteur importe les atlas et le décor préparé une fois par scène. Il actualise les instances dynamiques, produit la profondeur, intègre la lumière, puis dessine le sol via une seule composition dans le canevas principal. Le passage entre scènes remplace les textures. Les programmes et les tampons sont réutilisés. Aucun retour de pixels vers JavaScript n’est nécessaire pendant le jeu.

En cas d’indisponibilité, de perte de contexte ou d’échec de compilation, la même simulation continue sur le rendu classique. La restauration du contexte recrée les ressources. Dans un profil de test, `VEILBOUND.lighting` indique le choix, le palier, l’état, le nombre d’instances et une éventuelle erreur. `VEILBOUND.lit` confirme la composition GPU sur la dernière image du monde. Les anciens navigateurs peuvent ouvrir le HTML autonome et jouer sans WebGL.

Les [tests de rendu](../tests/rendering.test.mjs) couvrent les matériaux, la disparition des obstacles, le réglage et l’adaptation. Les [tests de gerbes](../tests/spray.test.mjs) couvrent trajectoires, retombées, priorités et durée de vie. Les contrôles dans Chromium figurent dans [l’audit](../AUDIT.md).

[Retour à la bible](BIBLE_JEU.md) · [Avancement](PROGRESSION.md) · [Illustrations](ILLUSTRATIONS.md)
