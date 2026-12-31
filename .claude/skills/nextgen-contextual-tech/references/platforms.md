# Platform profiles
Define target hardware and frame-time, memory, bandwidth and thermal budgets with the project owner or existing requirements. Unknown targets must be reported.
- Desktop: scalable quality tiers, GPU/CPU profiling, VRAM budgets, shader warmup; optional hardware RT only.
- Mobile: tile-friendly rendering, compressed textures, thermal soak, dynamic resolution, reduced overdraw and draw calls.
- Web: feature detection, WebGL2 fallback when supported, worker isolation, asset transfer budgets, context loss recovery, browser/device matrix.
- XR: stable headset-specific refresh, stereo correctness, motion comfort, foveation only where supported, test on device.
- Server: tick-time, memory, bandwidth, interest management, authoritative simulation; no client graphics dependencies.
- Handheld: battery and thermal constraints, input and readable UI, scalable resolution.
Never infer hardware support solely from a marketing label. Test fallback paths independently.
