# Nouvelle partie + · Les Éclipses

Après votre première fin enregistrée, ouvrez **Nouvelle partie +** au titre. Sélectionnez **Éclipse I** puis **Commencer**. Le choix initial est **Annuler**. Vous pouvez revenir avec Échap ou le bouton de retour de la manette. Les flèches et Entrée, la croix directionnelle et la validation ou un appui tactile permettent de choisir une partie.

Le jeu propose quatre emplacements indépendants. **Continuer** reprend le dernier utilisé. Dans **Nouvelle partie +**, choisissez **Campagne** pour retrouver la partie d’origine, y compris les chantiers encore ouverts. Sélectionner une Éclipse déjà créée reprend son histoire. **Nouvelle partie** permet de recommencer la campagne initiale après confirmation et conserve les Éclipses.

## Un autre destin

Une fois le Conservateur vaincu, enregistrez une des trois décisions de fin. Cela suffit à ouvrir le cycle suivant, même si vous cherchez encore des secrets. La Tisseuse se souvient du précédent choix. Vous commencez à l’Atelier avec 10 points de vie, 5 éclats et l’Anonyme. Les choix de personnalisation sont transmis et les éveils reviennent quand vous retrouvez leurs masques. Un don lié demande encore ses deux masques.

Les décisions, sceaux, coffres, refuges, caveaux et fils se jouent dans chaque partie. Le décompte de base reste de 37 étapes. Les fils et leur scène au miroir sont facultatifs. L’Atlas permet aussi de repérer les caveaux aux portes cerclées d’or.

| Partie | Vie des gardiens | Vie des autres ennemis | Vitesse des ennemis | Délai des autres ennemis entre attaques | Motifs entre deux rituels en phase III |
| --- | ---: | ---: | ---: | ---: | ---: |
| Campagne | référence | référence | référence | référence | 3 |
| Éclipse I | +12 % | +8 % | +4 % | −4,5 % | 3 |
| Éclipse II | +24 % | +16 % | +8 % | −9 % | 2 |
| Éclipse III | +36 % | +24 % | +12 % | −13,5 % | 1 |

Les écarts sont calculés sur la campagne initiale. La difficulté plafonne à l’Éclipse III. Le premier rituel de chaque phase conserve le temps d’observation habituel. En phase III, les gardiens changent d’apparence et ajoutent une dernière frappe à leur rituel. Les repères se figent pendant 0,88 seconde avant cette frappe. Gardez une échappée vers le centre de l’arène.

## Les six fils de l’ombre

Chaque gardien vaincu révèle un fil dans sa région. L’emblème indique le masque à porter. Interagissez pour entendre un souvenir et gagner **3 points de stabilité maximale**. Lisez de nouveau un fil marqué d’une coche pour réécouter son histoire. L’Atlas affiche les indices des fils région par région après chaque victoire. La pause indique le total. Après la fin, la Tisseuse peut vous indiquer les fils manquants.

<details>
<summary>Formes finales, esquives et emplacements des fils</summary>

| Région | Forme finale et esquive | Fil | Masque |
| --- | --- | --- | --- |
| Cité des Cloches | La cloche noire marque une colonne. Partez à gauche ou à droite. | Faubourg nord-ouest | Garde-Cloche |
| Forêt Renversée | La couronne d’hiver dessine un X. Sortez entre les diagonales. | Bosquet nord-ouest | Phalène Lunaire |
| Marais aux Mille Reflets | Les voix de l’envers frappent votre position initiale et votre dernière trace. Évitez les deux. | Hutte sud-ouest | Crapaud des Profondeurs |
| Forge des Géants | L’enclume du couchant vise une ligne horizontale. Montez ou descendez. | Atelier nord-ouest | Colosse de Cendre |
| Archives des Noms Morts | Le faussaire de noms frappe ses deux positions. Gardez vos distances après l’échange. | Rayon sud-ouest | Spectre des Archives |
| Palais du Visage Unique | Le dernier métier brode trois marques à partir de votre position initiale et une autre sous vos pas. Fuyez de côté. | Alcôve sud après le pont | Horloger Fendu |

</details>

Apportez les six fils **au miroir de l’Atelier**. La Tisseuse confie un secret différent dans chacune des trois Éclipses. La couture rend 2 points de vie maximale supplémentaires. Chaque récompense est accordée une seule fois par partie.

## Sauvegardes locales

Les parties dépendent du navigateur, du profil et de l’adresse du jeu. Avant de changer de partie, utilisez la sauvegarde du menu de pause. Si elle échoue, gardez la partie ouverte, libérez de la place sans effacer les données du jeu et réessayez.

- La campagne utilise `veilbound_save_v2`. Les sauvegardes antérieures sans champ `cycle` correspondent à la campagne.
- Les trois Éclipses utilisent `veilbound_save_v2_cycle_1`, `veilbound_save_v2_cycle_2` et `veilbound_save_v2_cycle_3`. La clé `veilbound_cycle_v2` retient la dernière sélection.
- Quand le stockage le permet, une copie de la sauvegarde précédente porte le suffixe `_backup`. La lecture vérifie que le cycle correspond à l’emplacement. En cas de copie primaire illisible, le jeu tente la copie de secours du même cycle.
- Si les deux copies d’une Éclipse sont illisibles, le jeu protège les données présentes et refuse de les écraser. Si le premier enregistrement échoue, l’Éclipse ne démarre pas. Si seule la dernière sélection échoue, retrouvez la partie par **Nouvelle partie +**.

## Vérification

Exécuter `node --test tests/cycle.test.mjs` depuis la racine du dépôt. Les scénarios automatisés utilisent des fins préparées et des duels isolés. Ils vérifient le déverrouillage, l’héritage, la séparation des emplacements, les erreurs de stockage, les six fils, le miroir et les trois niveaux des six rituels. Le test d’esquive marche avec l’Anonyme depuis un point fixe de l’arène. Les pièges et projectiles d’un duel complet peuvent réduire les issues disponibles.

Pour vérifier la reprise dans un navigateur, terminer une campagne, recharger le titre puis créer une Éclipse. Recharger de nouveau, vérifier le nom affiché par **Continuer**, reprendre la partie, enregistrer puis revenir au titre. Choisir **Nouvelle partie +** puis **Campagne** et vérifier que la fin initiale et les sceaux sont intacts.
