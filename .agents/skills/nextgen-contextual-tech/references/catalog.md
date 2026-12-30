# Technology discovery catalog
Use this as a seed, not a closed checklist. For every candidate record engine/version, hardware/API requirements, maturity, source, fallback and test.
| Domain | Candidates | Applicability / caveat |
|---|---|---|
| Geometry | meshlets, GPU indirect draws, HLOD, impostors, virtual geometry | Dense 3D scenes; check GPU and engine support |
| Visibility | frustum, occlusion, portal, backface culling, Hi-Z | Measure CPU overhead and false culls |
| Lighting | baked GI, probes, DDGI, radiance cascades, ray tracing, ReSTIR | Compare dynamic scene needs and GPU cost |
| Shadows | cascades, virtual shadow maps, contact shadows | Check temporal stability and memory |
| Materials | PBR, layered materials, decals, virtual textures, parallax | Preserve art direction |
| Reconstruction | TAA, TSR, FSR, DLSS, XeSS, dynamic resolution | Verify supported SDK, motion vectors and ghosting |
| Streaming | async IO, predictive chunks, texture mip streaming, compression, origin rebasing | Large worlds; bound memory and stalls |
| Atmosphere | volumetric fog/clouds, weather, scattering | Offer lower-cost tiers |
| Water | FFT waves, buoyancy, flow maps, reflections | Match water scale and gameplay |
| Animation | IK, motion matching, motion warping, inertialization, retargeting | Requires appropriate rigs and data |
| Simulation | ECS, jobs, spatial partitioning, XPBD, destruction, offscreen simulation | Preserve determinism where required |
| AI | GOAP, utility AI, behavior trees, hierarchical navigation, crowd avoidance | Bound update frequency and validate behavior |
| 2D | atlases, batching, skeletal sprites, normal maps, pixel-perfect cameras | Preserve sprite fidelity |
| Audio | HRTF, occlusion, propagation, adaptive mixing | Test intelligibility and accessibility |
| Network | rollback, prediction, reconciliation, interest management | Choose by genre and authority model |
| XR | foveation, multiview, late latching | Prioritize comfort and stable frame time |
| Web | WebGPU, WebGL2 fallback, WASM, workers, KTX2, glTF | Feature detect; test browser limits |
| Geospatial | tiled terrain, geodesy, floating origin, vector tiles | Reuse authorized shared Earth infrastructure |
| Emerging | Gaussian splatting, neural rendering, neural compression | Experimental until validated; verify licensing |
| UX | diegetic HUD, input remapping, scalable text, reduced motion | Never sacrifice usability for appearance |
| Production | shader warmup, asset validation, profiling, visual regression, CI | Establish repeatable evidence |
Discover omissions by checking official engine release notes, API feature tables, research and authorized sibling projects. Do not equate research prototypes with production readiness.
