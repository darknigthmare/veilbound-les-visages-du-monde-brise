# Mémoire de projet, développement et rédaction

Les deux dossiers de découverte, `.agents/skills/` et `.claude/skills/`, contiennent les mêmes trois fiches. Après ouverture d’une nouvelle session dans le dépôt, vérifier leur présence dans la liste des skills. Pour un appel explicite, utiliser par exemple `$ponytail` dans Codex ou `/ponytail` dans Claude Code. Les noms sont `ponytail`, `caveman` et `claude-mem`.

Ponytail et Caveman fonctionnent à partir du texte local. Le dépôt ne lance aucun binaire et ne modifie aucun réglage personnel. Les autres commandes, variantes et hooks des extensions complètes dépendent du client.

## Mémoire persistante

Le point d’entrée Claude-Mem reprend le guide amont `mem-search` sous le nom `claude-mem`, avec une limite au projet courant et une solution de repli hors ligne. Vérifier la connexion au service et les outils de recherche, de chronologie et de lecture avant de les invoquer. Ne jamais déposer de base mémoire, de transcription ou de secret dans Git.

Sur une machine de développement sans service configuré, la commande officielle pour Codex CLI est `npx claude-mem@17.9.0 install --ide codex-cli`. Pour choisir les clients, dont Claude Code, utiliser `npx claude-mem@17.9.0 install --setup browser`. Cette installation locale concerne la machine et peut enregistrer les activités des sessions. Examiner le périmètre et les hooks proposés dans le client, puis rouvrir la session. Une installation existante peut être réutilisée entre les dépôts. Ne pas exécuter ces commandes dans le jeu, dans le build ou dans la CI.

## Révisions et licences

- [claude-mem 17.9.0](https://github.com/thedotmack/claude-mem/blob/75e39933b510eae08c4c5bac3a0b9927fd01007b/plugin/skills/mem-search/SKILL.md) · `75e39933b510eae08c4c5bac3a0b9927fd01007b`
- [ponytail 5.4.0](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail/SKILL.md) · `c01848810e995f356b91dfcf5d1d24fa8c5dda67`
- [caveman 5.1.0](https://github.com/JuliusBrussee/caveman/blob/c5fea1e0b4f1a619f1c92f0ca5faa78d746bff97/skills/caveman/SKILL.md) · `c5fea1e0b4f1a619f1c92f0ca5faa78d746bff97`

Les licences et avis amont se trouvent dans les sous-dossiers portant le nom des projets. Les deux fiches Ponytail et Caveman sont reproduites sans modification.
