# Les quatre serments · Compagnons de Velmora

Les voyageurs ont tous rencontré un ordre qu’ils ne pouvaient pas défaire seuls. Leur quête tient en deux indices et un choix. Le dernier mot appartient au joueur. Les serments sont facultatifs et n’ajoutent aucune condition aux 37 étapes de l’Atlas.

## Partir ensemble

Approchez du **fanion Compagnons** à droite du miroir dans l’Atelier. Appuyez sur **AGIR**, F ou Y. Choisissez un portrait et recrutez la personne qui fera route avec vous. Chaque compagnon peut être recruté dès l’arrivée à l’Atelier. Pour en recruter plusieurs, choisissez un autre portrait à la fin de la conversation.

Depuis la pause, le bouton **Compagnons** ou la commande du don ouvre les mêmes fiches. Vous pouvez lire les récits en chemin et changer de partenaire parmi les personnes déjà recrutées. Pour voyager seul, confirmez sur le portrait du partenaire actif. Le retour ramène à la pause ou au fanion, selon le point d’entrée.

| Geste | Clavier par défaut | Manette | Tactile paysage |
|---|---|---|---|
| Ouvrir depuis la pause | Maj ou K | X | Compagnons |
| Changer de fiche | Flèches | Croix directionnelle | Portrait |
| Relire les indices acquis | Maj ou K | X | Conversation |
| Recruter, faire équipe ou se séparer | Entrée ou Espace | A | Bouton de droite |
| Revenir | Échap | B | Retour |

La fiche donne le niveau d’affinité, le délai de soutien, la prochaine destination et le masque à porter. À l’arrivée, cherchez le fanion de la couleur du compagnon actif. Activez-le avec le masque indiqué. Un autre visage déclenche un rappel et conserve l’étape en cours. Les scènes de dialogue peuvent être relues depuis la fiche.

## Quatre manières d’aider

Chaque personne recrutée commence au rang 1 sur 4. Les deux indices font gagner un rang chacun et réduisent de 0,5 seconde le délai entre deux interventions. Le serment ouvre le rang 4, donne deux éclats une seule fois et transforme la capacité. L’anneau aux pieds du compagnon retrouve sa couleur quand il est prêt. L’aide se déclenche automatiquement.

| Compagnon | Intervention | Délai initial → après deux indices |
|---|---|---|
| Ysée, éclaireuse | Tire sur l’ennemi en alerte le plus proche à six dalles au maximum. La flèche ralentit sa cible et respecte les obstacles. | 5 → 4 s |
| Baran, forgeron | Absorbe la moitié d’un coup ennemi si le porteur ne l’a pas déjà esquivé ou bloqué. Les pièges restent dangereux. | 12 → 11 s |
| Lin, relieuse | Rend 12 de stabilité après un don qui a effectivement dépensé au moins 12. | 9 → 8 s |
| Quatre, corbeau mécanique | Intercepte un projectile ennemi qui approche à moins de deux dalles. | 7 → 6 s |

Les interventions partagent leur délai. Il s’écoule en exploration et au combat, reste en suspens pendant la pause et survit à la reprise. Passer par un portail ou changer de partenaire ne remet pas ce délai à zéro.

## Les pistes

| Quête | Premier indice | Second indice |
|---|---|---|
| Le chemin des petites bottes · Ysée | Cité, au sud de l’autel, près du poste. Garde-Cloche. | Forêt, bosquet nord au-delà du ravin. Phalène. |
| Le métal qui respire · Baran | Marais, cabane au sud avant le lac. Crapaud. | Forge, four du sud après le mur fissuré. Colosse. |
| Une page pour deux · Lin | Cité, au sud du carillon sur la place. Corneille. | Archives, dernier rayon nord au-delà de la cloison. Spectre. |
| Le quatrième coup · Quatre | Forge, machine nord au-delà du pont. Horloger. | Palais, première chapelle au sud, avant la grille. Anonyme. |

Une fois les deux indices trouvés, revenez avec le compagnon au **fanion Serment au sud-est du miroir**. Choisissez **Attendre** pour remettre la décision à plus tard. Chaque autre choix est définitif dans cette partie. Le récit final reste accessible sous **Conversation**.

<details>
<summary>Effets des huit décisions</summary>

| Compagnon | Première issue | Seconde issue |
|---|---|---|
| Ysée | Graver le chemin. La flèche traverse une cible. | Coder la route. La flèche peut étourdir sa cible. |
| Baran | Fabriquer des rivets. La parade rend 15 de stabilité. | Poser des ressorts. La parade recharge l’esquive. |
| Lin | Dédoubler le registre. La marge rend aussi un demi-point de vie. | Déplier la page. La marge rend 24 de stabilité. |
| Quatre | Renvoyer le pli. La première menace repart en sens inverse. | Déchirer l’ordre. L’interception recharge le don. |

</details>

## Sauvegarde et vérification

Le recrutement, le changement de partenaire, chaque indice et la décision finale déclenchent un enregistrement. En cas d’échec, gardez la partie ouverte et réessayez avec **Pause → Sauvegarder**. Les anciennes sauvegardes commencent en solitaire. Chaque Éclipse ouvre une nouvelle série de rencontres, ce qui permet d’essayer d’autres choix tout en conservant la campagne initiale.

Les [tests des compagnons](../tests/companions.test.mjs) vérifient les deux branches de chaque quête, le versement unique, les interventions, le changement en route et la reprise. Les essais placent le joueur aux repères et lui fournissent les masques pour isoler ces mécanismes.

[Retour à la bible](BIBLE_JEU.md) · [Avancement](PROGRESSION.md) · [Éclipses](CYCLES.md)
