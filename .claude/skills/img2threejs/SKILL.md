---
name: img2threejs
description: Use img2threejs for authorized image-to-model tasks, editable Three.js props, textured GLB assets and requested 3D sources for sprite renders.
---

# img2threejs · 2.6.1

Use the [pinned skill](https://github.com/img2threejs/img2threejs/blob/16a211aee2b0466888be6700e42deb4794ce770b/SKILL.md) and its relative contracts. This adapter does not change the renderer or install providers. Skip for ordinary 2D edits and for tasks without a 3D deliverable or source asset.

1. Check the project's art rules, permitted reference, format, unit scale, geometry and texture budgets. Reuse an existing checkout at the pinned revision when available.
2. For local tools, keep the full upstream tree outside the game. With network access, use a fresh temporary directory and run the following there.

```sh
git init img2threejs
git -C img2threejs fetch --depth 1 https://github.com/img2threejs/img2threejs.git 16a211aee2b0466888be6700e42deb4794ce770b
git -C img2threejs checkout --detach 16a211aee2b0466888be6700e42deb4794ce770b
git -C img2threejs rev-parse HEAD
```

3. Stop on failure or a revision mismatch. Read `SKILL.md` and `docs/INSTALL.md` there and follow the task-specific preflight. Resume existing state with the same domain and permissions. Review scripts and dependencies first. Do not send images to providers, install plugins or spend credits without authorization.
4. Save outputs separately. Verify orientation, scale, geometry, material and texture cost, then inspect an import in the actual engine. For pre-rendered sprites, also verify pivots, alpha and frame alignment. Keep intermediate models out of the shipped game when only sprites are required.
