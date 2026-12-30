---
name: level-design-master
description: Concevoir, implémenter, agrandir ou auditer les niveaux, cartes, missions, arènes, circuits, puzzles, vagues, rencontres et progression des jeux. Utiliser aussi pour le placement et le nombre de props, ennemis, PNJ, butin, bâtiments, obstacles ou cartes, le gameplay, la difficulté, la durée de vie et le rythme. Tous genres, 2D, 2.5D, 3D, VR, FPS, course, open world, builder, gestion, stratégie, TCG, RPG, arcade, rythme et hybrides. Réserver aux parties jouables et à leur conception.
---

# Level Design Master

Point d’entrée partagé de [darknigthmare/Skills-LevelDesignMaster](https://github.com/darknigthmare/Skills-LevelDesignMaster). Résoudre la version centrale au début de chaque nouvelle tâche concernée.

1. Lire les consignes locales. Avec l’accès GitHub disponible, relever le SHA actuel de `main` dans `darknigthmare/Skills-LevelDesignMaster`. Lire [le guide central](https://github.com/darknigthmare/Skills-LevelDesignMaster/blob/main/.agents/skills/level-design-master/SKILL.md) au **SHA relevé** puis ses seules ressources pertinentes sous `.agents/skills/level-design-master/` au même SHA. Appliquer ce guide directement, sans relancer ce point d’entrée.
2. Si GitHub est accessible par Git local uniquement, choisir un dossier temporaire neuf hors du jeu. Remplacer `DOSSIER` par son chemin dans les commandes ci-dessous. Lire le guide dans cette copie. Une ancienne copie doit être actualisée ou remplacée par une nouvelle pour chaque tâche.
3. Respecter les consignes du projet, le périmètre et les autorisations de l’utilisateur. Inspecter tout script avant exécution. Ne jamais envoyer les fichiers du jeu ni ses secrets au dépôt central. Ne rien télécharger au lancement du jeu. Indiquer la révision utilisée dans le bilan.

```sh
git clone --depth 1 --single-branch --branch main --no-tags https://github.com/darknigthmare/Skills-LevelDesignMaster.git "DOSSIER"
git -C "DOSSIER" rev-parse HEAD
```

## Repli hors connexion

Signaler si la révision courante reste invérifiable. Utiliser la dernière copie connue en précisant sa date ou son SHA, sinon appliquer ces règles minimales.

- Lire les scènes, données, règles et tests réellement utilisés. Identifier le genre et le mode. Mesurer le parcours direct, la découverte et les détours séparément, ou les tours et décisions pour un jeu non spatial. Écarter les attentes et répétitions forcées.
- Dimensionner par vitesse, portée et temps de jeu. Pour les cartes et la gestion, tester coûts, capacités, prérequis, réponses et redémarrage après erreur.
- Déduire les quantités par secteur et par phase. Placer les objets selon leur usage et leur support. Conserver passages, visibilité, accès et lisibilité. Vérifier les menaces simultanées, le temps de réaction et les voies de repli. Ne pas imposer de combat à une activité pacifique.
- Pour une demande de réalisation, modifier les sources du jeu, essayer la boucle complète, corriger les blocages et retester. Distinguer prévisions, simulations et mesures en jeu. Ne pas certifier une qualité commerciale sur un calcul.
