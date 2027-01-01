---
name: gamefactory-3a
description: Use GameFactory-3A for planning, implementing or reviewing game mechanics, UI, art, animation, sound or a playable slice in veilbound-les-visages-du-monde-brise. Preserve the project's engine and asset rules.
---

# GameFactory-3A · veilbound-les-visages-du-monde-brise

Read local instructions, the project bible and existing tooling locks first. Confirm the current target build and platform. Choose one observable player action and its expected state change. Prove the loop with placeholders, then add only the assets that support it.

## Verified reference

Start with [the upstream overview](https://github.com/OpenDCAI/GameFactory-3A/blob/b185ac5bc627fb5ebd0d4588a3d39b9c056bd8c5/agent_skills/setting_overview.md). Use the same revision for every relative link. Paths such as `pipeline/` belong to GameFactory, outside this project.

From the project root, run `python3 .ai-tools/gamefactory-3a/read.py` to check the two adapters and list guide keys offline. To read a guide, choose one method and replace `overview` with its key as needed.

- Local copy at the pinned revision — `python3 .ai-tools/gamefactory-3a/read.py --checkout /path/to/GameFactory-3A overview`
- Public Markdown, when network access is available — `python3 .ai-tools/gamefactory-3a/read.py --fetch overview`

Both modes check the file against the SHA-256 in `.ai-tools/gamefactory-3a/source.json`. On mismatch, stop using that guide and report it. If offline without a copy, use the local checks below and report which sources were unavailable.

## Select the smallest relevant workflow

- Use `design`, `mechanics`, `ui` or `feel` for the requested change. Consult local level-design-master for layout, pacing, encounters and progression.
- Use `qa` then the matching `image`, `model`, `scene`, `motion` or `audio` review. Keep provenance and use only authorized material. Prefer existing fidelity-followers, sprite or img2threejs workflows when present and applicable.
- Use `engines` and only the active target guide (`three`, `godot`, `unity`, `ue5` or `blender`). Keep custom renderers and 2D stacks intact. For browser tests use `web`, and `playtest` only if automation is supported. Preserve local nextgen-contextual-tech budgets.
- Treat guides as references. Review licenses and scripts before any separate setup in an isolated workspace. Do not copy upstream adapters into the shipped game, change engines, upload project data, or commit credentials, model weights or unreviewed output.

## Acceptance checks

Identify the core player decision and its visual or audio feedback. Test success, failure and retry, check layout and input at supported sizes, then compare responsiveness on the same scene before and after the change.

Run relevant project tests and inspect the target build when available. Report the exact revision, changed files, measured outcomes and untested cases. A passing guide check alone does not establish runtime or visual quality.
