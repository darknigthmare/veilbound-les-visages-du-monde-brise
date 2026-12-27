# VEILBOUND — Les Visages du Monde Brisé · Bible du jeu

Édition 1.10.0 · Les Sentiers oubliés · Texte initial du 13 décembre 2026, révisé à partir du moteur de jeu.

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

L’introduction met en scène le **Grand Effacement**, la promesse du **Conservateur** et la liberté involontaire de **l’Anonyme**. Le cahier [Velmora](VELMORA.md) reprend le nom du monde proposé dans les échanges. Il distingue les rencontres jouables des scènes à écrire. Dans **La treizième maison**, deux masques permettent déjà de décider qui connaîtra le nom du Guetteur. Après le Palais, une voyageuse raconte à la porte ce qui a changé.

## 3. Boucle d’aventure

Le joueur rencontre un obstacle, interroge un témoin et cherche le visage approprié. Il expérimente le geste, s’en sert sous la menace et décide de poursuivre ou de revenir sur ses pas. Le même habitant peut alors lui confier autre chose. Dans la Cité, la Contrebandière éconduit les visages officiels. Revenir avec la Corneille après avoir vaincu le Maréchal permet de recevoir quatre éclats, une seule fois.

La Contrebandière indique alors la herse au sud de la Cité, si son coffre est encore fermé. Dans cette cour désormais sûre, le joueur apprend à lancer la ruée vers les barreaux. Le coffre de la Corneille contient cinq éclats. L’ouvrir libère le passage pour le trajet de retour. Le Palais réemploie le même geste dans une suite de sept épreuves.

À court terme, le joueur alterne attaque, pouvoir, esquive et transformation. À moyen terme, il apprend une capacité dans une situation sûre, l’utilise sous pression, puis la combine à une autre forme. À long terme, la collecte des **cinq Sceaux Primordiaux** et les affrontements ouvrent la conclusion. [S1]

## 4. Formes et règles

| Forme | Acquisition | Don et coût de base en stabilité | Usage attesté |
|---|---|---|---|
| Anonyme | Départ | Fil spectral · 8 | Ruée suivie d’une frappe. Forme de retour après rupture. |
| Garde-Cloche | Sanctuaire de la Cité | Égide sonore · 16 | Bloque les coups ordinaires, passe les postes militaires, reçoit le salut de la Sentinelle et peut sonner le carillon. |
| Corneille Voleuse | Victoire sur le Maréchal | Ruée d’ombre · 14 | Traverse la herse en pleine ruée, blesse sur son passage, obtient la faveur de la Contrebandière et peut glisser le billet. |
| Phalène Lunaire | Sanctuaire de la Forêt | Sommeil nacré · 22 | Survole les gouffres ordinaires et étourdit les ennemis proches. Les failles temporelles résistent au vol. |
| Crapaud des Profondeurs | Sanctuaire des Marais | Bile alchimique · 18 | Nage en eau profonde et dépose une mare toxique devant lui. |
| Colosse de Cendre | Premier sanctuaire de la Forge | Séisme de cendre · 25 | Brise les blocs fissurés et résiste aux sols brûlants. |
| Horloger Fendu | Second sanctuaire de la Forge | Arrêt local · 24 | Fige les ennemis proches et restaure le pont depuis le bord, à portée du premier sablier. |
| Spectre des Archives | Sanctuaire derrière le mur des Archives | Phase obscure · 20 | Traverse les cloisons d’âme tant que sa phase reste active. |

La porte et les terrains ordinaires reconnaissent le visage porté. La herse exige le mouvement de la Corneille. La cloison exige une phase active. Le mur et le pont changent durablement après l’emploi du don approprié. Le joueur peut ensuite quitter la forme qui a modifié le terrain. Ces règles viennent de `Player.power`, `tileSolid`, `breakNearby` et `repairNearby` dans [le moteur](../game.js).

Quand la stabilité atteint zéro sous un masque, l’Anonyme revient. La transformation reste bloquée pendant 3,5 secondes. Un changement volontaire qui mettrait le corps dans un obstacle est refusé. Si la rupture ou la fin d’une phase rend le sol impraticable, `checkFooting` recherche un appui sûr. Le joueur conserve ses masques.

### Apprendre un geste à sa manière

La mémoire du Palais peut être visitée hors du temps. Le voyageur y envoie un double, franchit un obstacle avec l’un de ses visages puis revient exactement où il se trouvait. Dans [Les Sept Gestes](GESTES.md), chaque répétition donne un seul objectif, un conseil et la possibilité de reprendre. Le Garde-Cloche peut même apprendre la lenteur avant de connaître sa pleine force. L’Atelier ne distribue ni points de talent ni récompenses pour ces répétitions. La campagne et chaque Éclipse gardent leur propre carnet.

Le masque donne immédiatement la capacité nécessaire au passage. Les [talents](TALENTS.md) permettent ensuite de l’adapter. L’Anonyme et les sept masques ont chacun deux voies de trois rangs. Acquérir le visage, réussir son don, déclencher un duo en frappant sous ce visage et réussir une esquive parfaite donnent chacun un point. Avec ses quatre points, le joueur peut atteindre les rangs III et I ou les deux rangs II. Il récupère gratuitement les points en retirant le dernier rang de chaque voie.

Les 48 talents laissent intacts les accès de la campagne. Une onde plus large en combat ne rapproche ni le mur du Colosse ni le pont de l’Horloger. Les points restent liés au visage et les éclats restent disponibles pour les éveils.

## 5. Monde, progression et récit

L’Atelier des Visages relie les six expéditions. Le Miroir sans reflet y restaure la vie et la stabilité et fixe un point de reprise. Après la victoire aux Archives, un Cœur de mémoire apparaît au nord. Chaque région possède un passage vers l’Atelier. Les cinq premiers gardiens ouvrent aussi un passage de retour près de leur arène.

| Destination | Accès depuis l’Atelier | Gardien | Sceau | Détour à revoir |
|---|---|---|---|---|
| Cité des Cloches | Ouverte au départ | Le Maréchal des Treize Cloches | Cloche | Le Guetteur sans cloche, la Contrebandière et la treizième maison |
| Forêt Renversée | Maréchal vaincu | La Biche Foudroyée | Racine | L’Éclaireuse des racines et le coffre de la Corneille |
| Marais aux Mille Reflets | Biche vaincue | Le Chœur Noyé | Marée | La Nageuse aux mille reflets et le coffre de la Phalène |
| Forge des Géants | Chœur vaincu | La Mère des Fumées | Braise | Le Fondeur patient et le pont restauré |
| Archives des Noms Morts | Mère vaincue | Le Prince aux Cent Visages | Nom | Le Premier nom du Prince et le coffre de l’Horloger |
| Palais du Visage Unique | Prince vaincu et cinq Sceaux | Le Conservateur | Aucun | Le coffre du Spectre et, après le choix, le Trône muet |

Les cinq souvenirs ont chacun un récit consultable en pause et donnent deux éclats chacun. Les onze coffres contiennent ensemble 65 éclats. Chaque victoire sur un gardien rapporte cinq éclats et restaure la vie et la stabilité. Au Métier d’éveil, cinq éclats renforcent définitivement un masque. Il inflige alors 25 % de dégâts supplémentaires et dépense 20 % de stabilité en moins par don. Les sept éveils coûtent 35 éclats. Les coffres suffisent à eux seuls à les financer.

Pendant l’exploration, **M** ou **CARTE** ouvre l’Atlas de Velmora. Le joueur sélectionne une région, consulte ses découvertes et retrouve son objectif. Les [37 étapes de la sauvegarde](PROGRESSION.md#ce-que-compte-latlas-de-velmora) incluent les détours facultatifs. On peut finir l’histoire et revenir chercher les étapes manquantes.

### Les Heures de Velmora

Les habitants ont leurs propres horaires. Une journée dure dix minutes de jeu actif, divisées entre aube, midi, crépuscule et nuit. Dans la pause, la commande de la carte ouvre le [cadran](HEURES.md). À l’abri du danger, le joueur peut choisir l’une des quatre prochaines périodes. L’attente avance le monde sans allonger la durée de partie enregistrée.

Dans chaque région, un habitant au nord confie un pli à une heure précise. La personne au sud l’accepte à toute heure. Chaque remise rapporte deux éclats une seule fois. La septième accorde le balancier d’or et dix points de stabilité maximale, dans la limite de 400. Une tournée peut attendre le lendemain. Aucun accès de campagne ne dépend d’une heure ou de la météo.

### Les Carillons du ciel

À Velmora, certaines voix survivent à la perte d’un visage. Les artisans ont scellé trois cloches de chaque région sous des coques de porcelaine. La première fêlure découvre le métal. Le voyageur doit ensuite s’approcher. La même cloche prend quatre timbres selon le ciel. La pluie le soigne, le vent lui rend son élan et la chaleur offre un bref abri. Les autres ciels lui rendent de la stabilité.

La collection garde la trace des coques brisées et des ciels entendus. Avec une cloche libre, les quatre airs du lieu sont accessibles. Les trois coques donnent ensemble un éclat et les quatre airs un second. Les quatorze artisans commentent le temps et la découverte. Dans les Heures, le voyageur peut parcourir les sept régions de mémoire et écouter ce qu’il a retrouvé. Les [49 objectifs du carnet](CARILLONS.md) restent facultatifs. Les trois fins, le choix du joueur et la place d’Éloi gardent le même sens.

### Les quatre serments

Au fanion de l’Atelier, l’Anonyme peut recruter [Ysée, Baran, Lin et Quatre](COMPAGNONS.md). Une seule personne l’accompagne à la fois. Ysée ralentit un adversaire, Baran amortit un coup, Lin rend de la stabilité et Quatre intercepte un projectile. Leur délai de soutien est partagé et survit au changement de partenaire.

Chaque recrutement ouvre le premier des quatre rangs d’affinité. Deux indices trouvés en compagnie du bon partenaire et sous le visage demandé font progresser la relation. De retour à l’Atelier, un serment transforme la capacité et rapporte deux éclats. Le choix reste ouvert tant que le joueur décide d’attendre. Les deux issues d’un même serment sont exclusives dans la partie. Les [tournées et les quatre récits](VELMORA.md#les-heures-de-velmora) donnent un autre sens au trajet entre les portes. Ces détours restent hors des 37 étapes.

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

### La treizième maison

Le Guetteur a sauvé une rue que la loi avait rayée du registre. Rendre son nom public permet à tous d’honorer son geste, au risque de rappeler aux officiers où vivent les survivants. Garder le secret laisse certains rescapés sans réponse.

1. Dans la Cité des Cloches, vaincre le Maréchal et ramasser **Le Guetteur sans cloche**, au nord de la Contrebandière. Les deux ordres sont possibles.
2. Parler à la Sentinelle aveugle avec le **Garde-Cloche** et terminer la conversation. Elle tenait l’échelle. Le Guetteur s’appelait Éloi.
3. Examiner la corde au centre de la place ou la porte sans numéro au nord-ouest de cette même place. Le masque porté détermine le geste proposé aux deux endroits. **Attendre**, sélectionné par défaut, laisse le temps de changer de masque ou de revenir plus tard.

| Masque et geste | Inscription | Ce que constate la voyageuse |
|---|---|---|
| Garde-Cloche · **Sonner** | Le nom d’Éloi est gravé au pied du carillon. | Elle lit son nom et se rappelle la rue où elle se trouvait pendant l’alarme. |
| Corneille Voleuse · **Glisser le billet** | Les habitants gravent le nom au revers de la porte. | Restée dehors, elle demande encore qui a sonné. |

La fenêtre s’éclaire dans les deux cas. Dans le journal, la page du Guetteur indique d’abord où trouver la corde, puis qui connaît le nom d’Éloi. Revenir en Garde auprès de la Sentinelle ou en Corneille auprès de la Contrebandière permet d’entendre leur réaction. La faveur de quatre éclats de la Contrebandière et le coffre de la Corneille restent indépendants de la quête. Celle-ci ne verse aucun éclat supplémentaire et laisse le total de l’Atlas à **37 étapes**. Les trois conclusions restent accessibles, même si le joueur repart sans se décider.

### Les trois conclusions

Les trois décisions sont proposées après la défaite du Conservateur, quels que soient les souvenirs, les éveils et le visage porté. Une fermeture entre la victoire et le choix rouvre la décision à la reprise. La sauvegarde enregistre ensuite une seule conclusion. La Tisseuse et le Trône muet en donnent les conséquences. Les quatre fins évoquées dans une proposition historique restent hors du contrat courant.

| Décision | Valeur de sauvegarde | Conséquence racontée |
|---|---|---|
| Libérer | `libre` | Les souvenirs reviennent aux vivants. Chacun choisit son visage. |
| Briser | `sans_masque` | Les artefacts disparaissent. Les talents doivent se réapprendre. L’Atelier conserve les échos jouables pour poursuivre l’exploration. |
| Garder | `gardien` | L’Anonyme prend le trône. Le premier décret donne aux masques le droit de refuser sa main. |

Une fois l’inscription choisie, examiner à nouveau la porte de la treizième maison après le Palais. Dans **Libérer**, deux volontaires se relaient. Dans **Briser**, la voyageuse apprend à lever le loquet et montre le geste à un enfant. Dans **Garder**, le masque refuse le garde et la Sentinelle ouvre pour entendre son appel. Chacune de ces scènes tient compte de ce que la voyageuse sait d’Éloi. Changer la conclusion au Palais conserve le lieu de l’inscription.

### Les Lendemains

Après avoir choisi un dénouement, retournez à l’Atelier. Lise a trouvé un ordre près du métier. Pourquoi attacher les masques de sorte que seule une autre main puisse les retirer ? Il faut le lire en Garde, puis défaire le nœud en Anonyme. L’apprentie crée une attache dont chacun peut se libérer. Le premier refuge est né.

Chaque région a son chantier, son habitant et son bâtiment. Sur une partie, 21 gestes ouvrent sept refuges. Leur compteur dans l’Atlas reste indépendant des 37 étapes de campagne. La Cité attend la décision pour Éloi. Cette décision détermine l’adresse de la loge et le signe des sept maisons. La fin détermine les gestes de la relève, les histoires des habitants et les emblèmes des refuges. En Forêt, le choix du passage fixe le tracé du pont. Aux Archives, on décide du sort du premier livre. Chaque habitant change de place une fois son métier retrouvé.

Les actions sauvegardées ne se règlent qu’une fois. Chaque bâtiment rend un éclat à l’ouverture. S’y reposer restaure vie et stabilité, guérit le poison et fixe le point de réveil. Quatre passages restent ouverts et la galerie du Palais donne accès à un portail de retour. La Tisseuse attend alors le joueur pour refermer l’histoire. Le [cahier de Velmora](VELMORA.md) donne le parcours détaillé et les choix locaux.

### Sous les rues de Velmora

Les [six caveaux](CAVEAUX.md) sont les passages que les habitants utilisaient pour circuler sans déclarer de métier. Chaque région conserve sa propre manière d’en ouvrir les défenses. La cloche demande de compter, la forêt de voir une chaîne de causes, le marais de partager l’eau, la forge de rétablir un mécanisme, les Archives de suivre un ordre et le Palais de diriger deux reflets. L’indice reste accessible et chaque erreur peut se défaire. Les deux éclats et la confidence finale récompensent la première résolution dans cette partie.

### Le Théâtre des échos

Le livre de l’Atelier garde les paroles que le registre a omises. La première scène prépare le choix final. Les autres s’ouvrent après le Maréchal, la décision sur Éloi, le Prince des Archives, la conclusion, le dernier caveau, le fil des Lendemains et l’entrée en Éclipse. Les mots du billet et du premier matin varient avec les actes du joueur. Rejouer une scène ne change ni l’inventaire ni les choix.

Quatre interprètes partagent seize poses peintes. Les changements d’expression et les particules s’arrêtent avec le mouvement réduit. Le texte reste affiché jusqu’à validation. Les [voix françaises](VOIX.md) de ces scènes ont été synthétisées à l’avance avec Piper. Pour les répliques absentes de la banque, le navigateur peut lire le texte avec une voix française locale disponible. Le réglage des voix reste distinct du son général, qui coupe les deux.

### Recommencer sans effacer

Une décision finale enregistrée autorise la première des [trois Éclipses](CYCLES.md). Chacune garde la trace de la conclusion précédente. Les formes sont à retrouver. Les éveils attendent le retour de leur porteur. Les six gardiens ont une nouvelle attaque et un aspect final propre aux Éclipses. Chacun abandonne un fil. Le miroir de l’Atelier donne un sens à la collection complète. Il reste toujours possible de retourner dans la campagne initiale. Les talents hérités s’appliquent à mesure que le joueur retrouve les visages. Les tournées, les liens avec les compagnons et les couronnes d’arène se gagnent à nouveau dans chaque Éclipse.

### Les Sentiers oubliés

À Velmora, un visage perdu peut laisser une trace dans la matière. Une lampe se rallume à contretemps, un bac revient sans passeur, une page refuse de rester à sa place. Chacune des sept rosaces donne accès à l’une de ces traces. Le ciel suggère un premier geste. Le joueur peut le défaire, obtenir un indice ou partir sans perdre son travail. Chaque résolution dévoile une histoire et rend un médaillon au lieu. Le septième complète la collection. Les sept énigmes et leurs récompenses sont facultatives.

Les [Sentiers](SENTIERS.md) suivent une règle de lecture commune aux rencontres et aux dialogues. Le paysage situe la scène, le visage révèle une intention, le geste annonce ce qui va changer. Les six gardiens ont chacun trois plans. Les neuf élites livrent une histoire et une parade dans le bestiaire. Les quatre compagnons ont désormais une gamme de réactions peintes, jusque dans le choix de leur serment.

## 6. Combat et conception des zones

### Franchir la garde

Après une esquive parfaite, le voyageur dispose de 1,2 seconde pour lancer une attaque de riposte. Un ennemi ordinaire très affaibli peut être achevé. Le gardien conserve ses phases, ses avertissements et sa résistance. Quand un compagnon accompagne le voyageur, un coup sous un premier masque appelle une réponse sous un autre dans les trois secondes. Le compagnon saisit cette ouverture pour exercer son métier. Ysée vise le point faible, Baran sonne l’ennemi, Lin renoue la stabilité et Quatre libère une esquive. Ce relais peut accompagner les duos appris au métier à tisser.

### Les deux mains

Un [duo](EQUIPEMENT.md) naît quand l’attaque suit le don dans la fenêtre indiquée. La paire détermine l’effet commun. Le premier visage garde son geste propre. Le joueur choisit donc entre deux amorces pour chacun des 28 duos. Une broche module la dépense, le risque ou le rythme. Les tenues, traces et masques de cérémonie servent à reconnaître sa silhouette et ses choix, sans coût en éclats.

Les ennemis combinent projectiles et effets d’état. Les six boss constituent les jalons majeurs. Une attaque dangereuse doit être annoncée et posséder une réponse disponible au moment de la rencontre. Un boss ne doit pas exiger une forme que le parcours n’a pas encore donnée.

Une bonne zone introduit une capacité, la met en pratique, propose un détour, puis reconnecte un lieu connu. La carte et les objectifs doivent conserver le but actuel sans révéler tous les secrets. Les retours doivent rester intéressants grâce aux accès nouvellement ouverts, aux dialogues de masque et aux améliorations.

Le Palais reprend les sept gestes, dans l’ordre suivant. Présenter le Garde à la porte, franchir la herse en ruée avec la Corneille, survoler le vide avec la Phalène, nager avec le Crapaud, ouvrir la brèche avec le Colosse, restaurer le pont avec l’Horloger et traverser la cloison avec le Spectre. L’arène vient ensuite. Le Conservateur vise un point au sol. Le joueur doit pouvoir quitter ce point avant l’impact.

Les neuf familles d’ennemis ordinaires ont des portées et cadences distinctes. Les créatures invoquées ne paient aucun éclat. Un ennemi placé sur la carte en verse à sa première défaite. Le sommeil et le gel d’un gardien sont limités par une résistance temporaire. Le joueur doit donc savoir esquiver entre deux contrôles.

Une attaque de mêlée ordinaire dessine sa zone 380 ms avant l’impact, celle d’un gardien 460 ms avant. Quitter cette zone suffit à éviter le coup. Un gel qui interrompt le geste retire le signal. Une alerte de projectile suit seulement un tir ennemi qui menace la position actuelle du voyageur avec une trajectoire dégagée. Les attaques de zone conservent leurs propres cercles quand le bandeau donne priorité à un risque plus immédiat.

La visée se verrouille avant le départ du coup. Les projectiles simples laissent 360 ms, les salves 420 ms. Le premier coup évité dans les 120 premières millisecondes d’une esquive (170 avec le talent Pas léger de l’Anonyme) rapporte jusqu’à 12 de stabilité et réduit de moitié le délai d’esquive restant. Un sol dangereux ou une invulnérabilité préexistante ne rapporte rien. La frappe suivante peut être préparée 140 ms avant la fin d’une récupération. L’ouverture d’un menu efface cette intention.

### Ce que perd un gardien

À l’entrée, chaque gardien présente une première pose et un indice tactique pendant 2,9 secondes. On peut passer cette introduction. Aux deux tiers puis au tiers de vie, la nouvelle silhouette remplace la précédente en 1,28 seconde. Le joueur reste libre de bouger et de frapper. Les nouvelles attaques reviennent après trois motifs ordinaires. Les marques au sol et le bandeau donnent la direction à prendre.

| Gardien | Forme II | Forme III | Réponse |
|---|---|---|---|
| Maréchal | Le carillon lance six puis sept tirs décalés | La treizième cloche réoriente la seconde volée | Traverser un intervalle, puis se déplacer encore |
| Biche | Les bois d’orage posent une ligne de foudre | La foudre croisée reprend la dernière position sur l’autre axe | Changer d’axe après le premier éclair |
| Chœur | Le duo des noyés frappe deux fois | Les trois souffles suivent trois positions successives | Avancer sans repasser sur ses traces |
| Mère | Les marteaux frappent de part et d’autre | Le cœur du four vise ensuite le centre | Quitter le milieu après l’impact des flancs |
| Prince | Le double échange sa place avec le Prince | Le nom usurpé lance le reflet à la charge | Regarder d’où part la seconde attaque |
| Conservateur | La sentence dresse une rangée de lames | Le visage unique referme le passage | Traverser puis changer de côté. Les lames et éclats de dernière phase retirent huit points de stabilité sur impact |

Dans les [six arènes](COLOSSES.md), deux files de trois socles laissent le passage libre. Un socle peut intercepter un projectile du gardien. Les attaques, les charges et les transformations peuvent briser les socles. Le losange dégagé reste au sol jusqu’au passage du héros ou à la fin de la tentative. Son effet dépend du lieu. Dans les Marais, par exemple, une conque soigne et dissipe le poison. La garder pour la troisième phase peut valoir davantage que la ramasser aussitôt.

La troisième puis la sixième récolte rendent jusqu’à 30 points de stabilité chacune. Une victoire après au moins trois récoltes dans la même tentative inscrit une couronne à l’Atlas et ajoute trois points de stabilité maximale, dans la limite de 400. La victoire seule suffit toujours à la progression. Sortir à pied du cercle ne reconstruit aucun socle.

La défaite ou une reprise avant la victoire renvoie au dernier point de couture ou au seuil. Le gardien recommence sous sa première forme et les six socles sont restaurés. Une victoire enregistrée reste acquise. Les [tests des gardiens](../tests/guardian-phases.test.mjs) couvrent les transitions et des trajectoires d’évitement en conditions contrôlées.

## 7. Direction visuelle, son et interface

La direction historique proposée reprend les codes d’un théâtre gothique où les masques sont expressifs, les costumes identifiables et les lieux marqués par leur fonction. Le rendu actuel reste celui d’un jeu 2D. Une future version 3D serait un chantier distinct.

**Lumières de Velmora.** Les ombres des objets donnent l’heure au sol. À la nuit, la lumière portée par l’Anonyme se détache dans le bleu des pierres. La Forêt laisse passer un filet de lumière verte sous les feuilles. Le Crapaud soulève une gerbe en entrant dans l’eau et les braises de la Forge rebondissent sur la dalle. Ces détails ne révèlent aucune zone secrète et ne changent aucune collision. Le [rendu des matières](LUMIERES.md) maintient les avertissements de combat devant le décor. Le mode classique doit donner accès aux mêmes itinéraires et aux mêmes fins.

**Critères artistiques proposés.** Chaque forme doit se distinguer par sa silhouette et sa gestuelle. La stabilité doit rester lisible et les portes identitaires reconnaissables. Un effet de transformation doit laisser voir les projectiles.

Les huit formes ont chacune 27 poses dessinées. Le moteur distingue huit directions avec cinq angles peints et trois directions en miroir. Les pas dépendent de la distance parcourue. La frappe garde la direction choisie au départ. L’esquive marque le départ et la réception. Le changement de visage conserve un temps l’ancien masque puis le fil se resserre autour du nouveau. Une flèche indique la visée et les marques au sol restent prioritaires.

La direction de la lumière et la longueur des ombres suivent le cadran. Le jour, la période et le cycle déterminent la météo locale. Des filaments traversent l’Atelier, la pluie tombe sur la Cité, les feuilles quittent la Forêt, la brume couvre les Marais. La Forge rejette des braises, les Archives perdent des feuillets et des pétales tombent au Palais. Les roseaux et les branches suivent le vent. Le terrain mouillé reflète les silhouettes, les pas troublent l’eau. Les projectiles éclairent le sol. Les effets atmosphériques s’atténuent pendant les dangers et le temps s’apaise après chaque reconstruction. L’automate de l’Atelier reprend vie sur le cadran et pendant le rituel de transformation. Ses ailes, ses bras et son balancier pivotent autour d’articulations en 2D.

Le journal associe à chaque souvenir une des [cinq peintures](../assets/journal.webp), de la corde du Guetteur au livre du Prince. Chaque tableau montre un geste. Le texte en donne le contexte et le témoignage facultatif en révèle une conséquence. Les [493 éléments répartis sur 36 fichiers WebP](PROGRESSION.md#inventaire-artistique) comprennent ces cinq scènes et les 216 poses.

Le moteur Web Audio synthétise les pas, attaques, impacts, dons et signaux d’interface. L’ambiance sonore évolue selon la région. Dans la Cité, le carillon résonne quand le Garde sonne et le billet de la Corneille produit un froissement. Le dialogue décrit les deux gestes même si le son est coupé. Chaque don possède un timbre propre, obtenu en combinant une onde et un bruit filtré. La reconnaissance des huit sons à l’aveugle reste à tester. Le choix de couper le son est local et persistant. L’[inventaire](ILLUSTRATIONS.md) précise comment les poses forment les animations.

### La matière des transformations

Chaque passage d’un visage à l’autre lève des fragments du masque sur les deux plans de la silhouette. Les plumes de la Corneille partent dans le sillage de la course, les ailettes de la Phalène s’ouvrent de part et d’autre du corps et les douze marques de l’Horloger suivent un cadran. Une rupture de stabilité renverse le mouvement et laisse retomber la porcelaine. L’appui reste à sa place pendant l’oscillation d’un impact. Le manteau se soulève lors des déplacements verticaux.

### Lire et entendre les dons

La matière d’un visage annonce sa fonction. Le Garde fait sonner le métal et ferme un anneau. L’Horloger interrompt le mouvement en trois crans. Le Crapaud soulève trois bulles tandis que le Spectre aspire le souffle qui l’entoure. La trace du don, sa durée et son prix donnent la même information avec le son coupé. Avec le mouvement réduit, les repères statiques et les délais restent prioritaires. Le jeu d’écoute décrit dans [Les Sept Gestes](GESTES.md) permet de retrouver les huit signatures.

## 8. Contrôles et persistance

Par défaut, les touches 1 à 8 donnent un accès direct aux formes acquises. La molette, les boutons d’épaule de la manette et les commandes tactiles de visage permettent de les parcourir. Sur téléphone, le jeu privilégie le paysage. Une interface textuelle expose les actions des menus et le statut du joueur. La navigation spatiale et les performances sur appareils physiques demandent des essais dédiés.

Depuis le titre ou la pause, **Commandes** permet d’agrandir le texte, de réduire les mouvements et de réattribuer séparément les touches d’action et les huit visages. Le sélecteur tactile permet aussi de définir les touches. Un conflit laisse le réglage précédent en place. Le retour aux affectations par défaut demande une confirmation. Les préférences sont conservées dans `veilbound_controls_v1`, indépendamment de la campagne et du son.

La sauvegarde automatique intervient après changements de zone, masques, améliorations, objets importants et boss. Le schéma 2 utilise `veilbound_save_v2` et sa copie `veilbound_save_v2_backup`. Le jeu peut migrer une partie `veilbound_save_v1`. Il restaure le point de couture valide de la zone ou son entrée, les formes acquises, les modifications de terrain et les récompenses obtenues. Une introduction interrompue reprend sur la diapositive enregistrée. La progression reste liée au navigateur, au profil et à l’origine du jeu.

La quête de la Cité utilise le même schéma. Les conditions sont `flags.boss_city`, `collected.city_mem_1` et `flags.echo_city`. Seule la confirmation écrit `flags.house13_public` ou `flags.house13_private`, avant la dernière réplique. La décision est définitive pour cette partie. En l’absence des deux indicateurs, y compris dans une ancienne sauvegarde après le Palais, la quête reste ouverte. Une reprise avant confirmation permet de réexaminer la corde ou la porte.

La sauvegarde conserve aussi l’heure, les plis en cours et remis, les talents attribués, les affinités, les serments et les couronnes. Une ancienne partie reprend à l’aube avec un point par visage déjà acquis et sans compagnon actif. Lors d’un échec d’enregistrement, garder la partie ouverte et réessayer depuis la pause avant de quitter.

## 9. Production et validation

La documentation relie chaque forme à ses obstacles et cartographie les sept zones et les retours. Toute modification d’un gardien, d’un Sceau ou d’une fin doit aussi préciser ses effets à la reprise d’une sauvegarde.

Les [tests de campagne](../tests/campaign-runtime.test.mjs) sollicitent le moteur avec des entrées contrôlées. Ils couvrent notamment les transitions entre régions, la réparation du pont, la rupture près des obstacles, la reprise après victoire et les trois conclusions. Le jeu prend en compte la préférence de mouvement réduit pour limiter les secousses et le voile rouge de dégâts. Les [tests d’accessibilité](../tests/accessibility.test.mjs) vérifient les commandes et les préférences. Les [tests de reconstruction](../tests/aftermath.test.mjs) suivent les décisions et la reprise aux refuges.

Les [tests de la treizième maison](../tests/house.test.mjs) couvrent les deux ordres de découverte, l’attente, une sauvegarde pendant le choix, la reprise après confirmation et les six combinaisons entre inscription et conclusion. Ils vérifient aussi que la faveur de la Contrebandière reste unique et que l’Atlas garde ses 37 étapes.

Le [registre de progression](PROGRESSION.md) mesure les critères couverts, indique les contrôles complémentaires et garde les extensions hors du calcul. Les essais physiques et la validation de la publication ont leurs propres preuves.

## Sources

- [S1 — Présentation, formes, zones et règles](https://github.com/darknigthmare/veilbound-les-visages-du-monde-brise/blob/main/README.txt).
- [S2 — Provenance de la reconstruction](https://github.com/darknigthmare/veilbound-les-visages-du-monde-brise/blob/main/SOURCE_PROVENANCE.md).
- Le brief de transformation vient des échanges du 22 août 2026. La proposition associée fournit le cadre narratif.

