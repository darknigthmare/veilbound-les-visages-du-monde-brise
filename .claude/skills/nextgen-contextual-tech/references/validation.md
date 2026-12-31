# Decision and validation protocol
## Hard gates
Reject candidates that violate license, platform capability, project instructions, fidelity or security. Unknown compatibility means investigate, not implement blindly.
## Prioritization
Score benefit, confidence, effort and regression risk independently from 1 to 5. Priority = benefit * confidence / (effort + risk). This is a heuristic, not a measured gain. Prefer prerequisites and bottleneck fixes.
## Baseline and comparison
Use identical scene, hardware, resolution, settings, build mode, seed and camera path. Warm up shaders; run at least three comparable trials when feasible. Record median and p95/p99 frame times, CPU/GPU timings, memory peaks, load stalls, visual captures and correctness tests. Report unavailable metrics explicitly. Never compare incompatible configurations.
## Acceptance
Set project-specific budgets before changes; 60 FPS implies 16.67 ms per frame, 90 FPS 11.11 ms. Test low/high quality tiers and feature-disabled fallback. Check gameplay, saves, controls, accessibility, network determinism where relevant and asset fidelity. Roll back or gate regressions. Do not claim verified gains from static inspection.
## Output
For each candidate record status, evidence, source/version, changed files, test commands/results, before/after metrics, tradeoffs, fallback and next action. Distinguish implemented, tested, benchmarked and blocked.
