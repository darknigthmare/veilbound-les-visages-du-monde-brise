# Engine adapters
Detect actual engine/version from manifests, lockfiles, project settings and source; distinguish installed dependencies from active runtime. Consult official version-specific docs before enabling features.
| Engine | Detection | Candidate native features | Fallback |
|---|---|---|---|
| Unreal | .uproject, Build.cs | World Partition, Nanite, Lumen, VSM, Niagara, Mass, Chaos, PSO precache | conventional LOD, baked lighting, scalability tiers |
| Unity | ProjectSettings/ProjectVersion.txt, Packages/manifest.json | URP/HDRP, SRP Batcher, GPU instancing, Addressables, Burst/Jobs, Entities | compatible pipeline, conventional batching |
| Godot | project.godot | Forward+, Mobile, Compatibility, MultiMesh, visibility ranges, occlusion, threaded loading | compatibility renderer and baked lighting |
| Three.js | package.json + imports | InstancedMesh, LOD, compressed textures, WebGPU renderer where supported | WebGL renderer, simpler materials |
| Babylon.js | package.json + imports | thin instances, LOD, scene optimizer, WebGPU, asset containers | WebGL and lower quality tiers |
| Custom | build files, renderer initialization | GPU profiling, resource lifetime, spatial indices, jobs, render graph | existing stable backend |
| 2D | renderer and asset pipeline | atlases, batching, tile chunks, sprite animation, light masks | simple sprites and baked effects |
Do not migrate render pipelines or engines without explicit approval. Check actual feature support on target hardware. Inspect shader compilation, asset import settings, runtime activation and representative captures.
