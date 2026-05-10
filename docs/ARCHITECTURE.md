# The Great Wave Shader — System Architecture Proposal

## Problem

Build a WebGPU-accelerated visualization of Hokusai's Great Wave evolving through 5 cultural iterations (original → simplified → geometric → MoMA tote → universal symbol), using a 6-technology stack where each tech does what it's best at.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        PHOENIX SERVER                           │
│  FortranShaders.WaveRunner (GenServer)                          │
│  ┌──────────┐     ┌──────────────┐     ┌──────────────────┐    │
│  │ FORTRAN  │────▶│ JSON cache   │────▶│ /api/wave_data   │    │
│  │ binary   │     │ (5 iters)    │     │ (200 OK)         │    │
│  └──────────┘     └──────────────┘     └──────────────────┘    │
│                         │                      │                │
│  /wave (LiveView) ─────┘                      │                │
│    serves HTML canvas + JS bundles             │                │
└─────────────────────────────────────────────────┘───────────────┘
                         │ HTTP GET                │ HTTP GET
                         ▼                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                         BROWSER                                  │
│                                                                  │
│  ┌──────────────┐   typed data   ┌──────────────────────────┐   │
│  │  RESCRIPT    │◀──────────────▶│   Fortran JSON → types   │   │
│  │  type layer  │                │   {waves: [{name, pts}]} │   │
│  └──────────────┘                └──────────────────────────┘   │
│         │                                                       │
│         │ wave data (Float32Array)                               │
│         ▼                                                       │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              RUST WebGPU WASM (gpu-renderer)              │   │
│  │                                                           │   │
│  │  1. Create GPUDevice from canvas                          │   │
│  │  2. Build vertex buffer from wave points                  │   │
│  │  3. Compile GLSL shaders → GPUShaderModule               │   │
│  │  4. Create render pipeline (blend, depth)                 │   │
│  │  5. Per-frame: update uniform buffer, submit draw call    │   │
│  │  6. Manage buffer lifecycle (resize, cleanup)             │   │
│  └──────────────────────────────────────────────────────────┘   │
│         │                                                       │
│    ┌────┴────┐                                                  │
│    ▼         ▼                                                  │
│  ┌──────┐ ┌──────┐                                              │
│  │ VERT │ │ FRAG │  GLSL Shaders                                │
│  │ .vert│ │ .frag│  ────────────                                │
│  │      │ │      │  Vert: wave mesh transform + foam offset     │
│  │      │ │      │  Frag: Hokusai indigo gradient + foam white  │
│  └──────┘ └──────┘                                              │
│         │                                                       │
│    ┌────┴────┐                                                  │
│    ▼         ▼                                                  │
│  ┌──────────────────────────────┐                               │
│  │     MOONBIT WASM (params)    │                               │
│  │  ─────────────────────────── │                               │
│  │  wave_color(x,y,t,iter)→[r,g,b]                             │
│  │  bg_color(t)→[r,g,b]        │                               │
│  │  interp_point(x1..x2,t)→[x,y,f]                              │
│  │  fuji_opacity(t)→float      │                               │
│  │                              │                               │
│  │  These feed uniform buffers  │                               │
│  │  for the fragment shader     │                               │
│  └──────────────────────────────┘                               │
│                                                                  │
│  ┌──────────────────────────────┐                               │
│  │     WAVE-APP.JS (orchestrator)│                              │
│  │  Slider → progress → GPU frame│                              │
│  │  Auto-play loop (60fps)      │                               │
│  └──────────────────────────────┘                               │
└─────────────────────────────────────────────────────────────────┘
```

## Component Specifications

### 1. Fortran — Wave Mesh Generator
**File:** `fortran/wave.f90`
**Role:** Server-side numerical computation
**Why Fortran:** Array processing, parametric math, scientific computing heritage
**Output:** JSON with 5 iterations × 300 points (x, y, foam)
**Interface:** CLI binary called by Phoenix GenServer, stdout → JSON

### 2. GLSL Shaders — Visual Rendering
**Files:** `assets/shaders/wave.vert`, `assets/shaders/wave.frag`
**Role:** GPU-accelerated wave visualization
**Why GLSL:** Direct GPU programming, per-vertex/per-fragment parallelism

#### Vertex Shader (`wave.vert`)
- Input: `position` (vec2 from Fortran data), `foam` (float)
- Uniforms: `u_time` (float), `u_iteration` (int), `u_blend` (float)
- Transforms wave height by interpolating between iterations
- Passes foam value to fragment shader
- Output: `gl_Position`, `v_foam`, `v_height`, `v_x`

#### Fragment Shader (`wave.frag`)
- Input: `v_foam`, `v_height`, `v_x`
- Uniforms: `u_waveColorLow` (vec3), `u_waveColorHigh` (vec3), `u_foamColor` (vec3), `u_bgColor` (vec3)
- Hokusai deep indigo → ocean blue gradient based on wave height
- White/cream foam at crest peaks
- Mount Fuji silhouette as a distance field
- Output: `gl_FragColor`

### 3. Rust WebGPU WASM — GPU Pipeline Manager
**Files:** `rust-gpu/src/lib.rs`, `rust-gpu/Cargo.toml`
**Role:** WebGPU device + pipeline lifecycle management
**Why Rust:** Memory safety for GPU resources, zero-cost abstractions, excellent wasm-bindgen support
**Exports:**
- `init(canvas_id: &str, vertex_data: &[f32])` — Initialize WebGPU device, create pipeline, populate vertex buffer
- `render(t: f32, iteration: u32, blend: f32)` — Update uniforms, submit draw call
- `update_vertices(data: &[f32])` — Hot-reload vertex buffer
- `resize(width: u32, height: u32)` — Handle canvas resize
- `cleanup()` — Free GPU resources

### 4. MoonBit WASM — Parameter Computation
**File:** `moonbit/wave_interp.mbt`
**Role:** Per-frame interpolation math
**Why MoonBit:** First-class WASM exports, clean syntax, compact output
**Exports:**
- `wave_color(x, y, t, iteration) → [r, g, b]`
- `bg_color(t) → [r, g, b]`
- `interp_point(x1, y1, f1, x2, y2, f2, t) → [x, y, f]`
- `fuji_opacity(t) → float`

### 5. ReScript — Type-Safe Data Layer
**File:** `assets/rescript/src/Main.res`
**Role:** Type-safe bridge between Fortran JSON and GPU pipeline
**Why ReScript:** Algebraic data types, exhaustive pattern matching, zero-runtime-cost types
**Types:**
```rescript
type point = (float, float, float)  // (x, y, foam)
type wave = {name: string, points: array<point>}
type wave_data = {waves: array<wave>}
```
**Exports:** `parseWaveData(JSON.t) → option<wave_data>`

### 6. Phoenix LiveView — Server + UI Shell
**Files:** `lib/fortran_shader_web/`, `lib/fortran_shader_web_web/`
**Role:** HTTP server, LiveView UI, Fortran binary orchestration
**Why Phoenix:** Real-time WebSocket, LiveView for reactive UI, excellent Elixir concurrency
**Routes:**
- `GET /` — Landing page
- `GET /wave` — LiveView with canvas + controls
- `GET /api/wave_data` — JSON endpoint (cached Fortran output)

## Data Flow (Per Frame)

```
1. wave-app.js loop (requestAnimationFrame)
   progress += speed

2. MoonBit WASM computes uniforms:
   colors = wave_color(x, y, progress, iter)
   bg = bg_color(progress)

3. Rust WASM render():
   - Update uniform buffer with MoonBit values
   - beginRenderPass()
   - setPipeline(wavePipeline)
   - setVertexBuffer(waveVertices)
   - setBindGroup(uniforms)
   - draw(vertexCount)
   - endRenderPass()

4. GLSL fragment shader executes per pixel:
   - Ocean gradient from uniforms
   - Foam highlights based on v_foam
   - Output to canvas
```

## Build Pipeline

```
fortran/           gfortran → _build/wave_generator (native binary)
moonbit/           moon build --target wasm → wave_interp.wasm
rust-gpu/          wasm-pack build → pkg/gpu_renderer.js + .wasm
assets/rescript/   npx rescript build → lib/js/Main.js
assets/js/         esbuild bundles all JS
priv/static/       Phoenix serves static assets
```

## Test Plan

1. **Fortran:** `./fortran/_build/wave_generator | jq` → valid JSON, 5 waves, 300 pts each
2. **MoonBit:** `moon build --target wasm` → 5KB .wasm, exports verified
3. **Rust:** `wasm-pack test` → GPU pipeline init + render test
4. **ReScript:** `npx rescript build` → no type errors
5. **Phoenix:** `mix test` → all endpoints 200
6. **Integration:** Dev-browser screenshots at each iteration

## Success Criteria

- [ ] Fortran binary generates valid wave JSON (5 iterations, 300 pts each)
- [ ] MoonBit WASM exports 4 interpolation functions
- [ ] Rust WASM initializes WebGPU on canvas
- [ ] GLSL shaders render Hokusai-style wave with gradient + foam
- [ ] ReScript parses Fortran JSON with type safety
- [ ] Phoenix serves page, API, and all static assets
- [ ] Slider smoothly interpolates through all 5 iterations
- [ ] Continuous loop wraps iteration 4 → iteration 0 seamlessly
- [ ] Canvas handles resize without artifacts
- [ ] All tests pass (`mix precommit`)
