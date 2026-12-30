# Agent Sprite Forge — intégration optionnelle

Source : https://github.com/0x0funky/agent-sprite-forge
Révision verrouillée : `b04eff2879d7197150dc0cc62ced638d3f0ddeb8` (MIT, licence et THIRD_PARTY_NOTICES.md dans le sous-module).

Cinq adaptateurs détectables par Codex et Claude Code : generate2dsprite, video2dsprite, generate2dmap, generate2dmedia, codeart2d. Ils chargent le catalogue amont complet uniquement lorsque nécessaire. Ce n'est pas une installation globale des plugins, dépendances ou clés.

Depuis la racine du dépôt, initialiser le sous-module sur demande :

```sh
git submodule update --init .ai-tools/agent-sprite-forge/upstream
git -C .ai-tools/agent-sprite-forge/upstream rev-parse HEAD
```

La révision doit correspondre au verrou ci-dessus. Lire le SKILL.md amont demandé, ses références, la licence, les notices et les instructions de dépendances. Les outils Python amont peuvent demander numpy, Pillow, scipy ; les clips peuvent demander ffmpeg, certains travaux HD-2D Blender. Installer uniquement les dépendances nécessaires dans un environnement isolé après revue. Aucun téléchargement, appel externe ou script n'est déclenché par les adaptateurs eux-mêmes. Ne pas considérer une clé configurée comme une autorisation de dépenses. Aucune clé ne doit être committée.

Pour les jeux 2.5D/3D, utiliser seulement lorsque les visuels 2D (HUD, icônes, billboards, FX, textures, prototypes) sont pertinents ; conserver l'architecture et le moteur. Pour les jeux 2D, employer selon les besoins du pipeline. Respecter les ressources originales ou autorisées et le registre de provenance. Ne jamais écraser les assets ou compétences existants.

Vérifier après initialisation les cinq fichiers `skills/<nom>/SKILL.md` et leurs dépendances. Tester un exemple original isolé, puis l'import et les contrôles du projet. Si le sous-module ou un fournisseur n'est pas accessible, documenter la limite plutôt que présenter un asset comme produit.
