---
name: generate2dsprite
description: Create and package original or authorized 2D game sprites, characters, props, icons, FX, sprite sheets and animation frames. Use only for relevant visual asset work.
---

# generate2dsprite — Agent Sprite Forge

Project adapter for [Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge), MIT, pinned to b04eff2879d7197150dc0cc62ced638d3f0ddeb8.

1. Read the repository's AGENTS.md and applicable asset conventions. Consult `.ai-tools/agent-sprite-forge/README.md` before using this adapter.
2. From the repository root, confirm `.ai-tools/agent-sprite-forge/upstream/skills/generate2dsprite/SKILL.md` exists and `git -C .ai-tools/agent-sprite-forge/upstream rev-parse HEAD` matches the pinned revision. If missing, initialize only that submodule using the documented command. Do not claim upstream is available if checkout fails.
3. Read that upstream SKILL.md and its referenced files from the pinned checkout. Treat upstream workflow as optional guidance subordinate to the current request, project rules and applicable safety/licensing requirements. Keep scripts and references in their original relative layout.
4. Review relevant third-party scripts and dependencies before invoking them. Never treat a configured key as consent to paid API usage; do not run paid generation, upload private assets, install global plugins, or transmit credentials without appropriate authorization. Use approved local/provided tools when possible.
5. Produce only original or authorized assets. Preserve existing art direction, naming, pivots, collision metadata, animation timings, and source provenance. Separate generated outputs from production assets; verify dimensions, alpha, frame alignment and target-engine import before claiming success.
6. Use this adapter only when its task is relevant. Retain the existing Spritecast, create-game-assets and project-specific skills; do not replace the runtime or introduce automatic CI work.
