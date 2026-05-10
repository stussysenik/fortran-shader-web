/**
 * wave-app.js — The Great Wave Progression Controller
 *
 * Data flow:
 *   1. Fetch Fortran JSON from Phoenix /api/wave_data
 *   2. ReScript parses types (optional, via Main.res)
 *   3. Build GPU vertex buffers (Rust WASM interpolates)
 *   4. WebGPU render loop (WGSL shaders) → Canvas2D fallback
 *   5. MoonBit WASM / Rust WASM provide per-frame color uniforms
 */

import { renderWave } from "./render.js";
import { loadWasmModule } from "./wasm-loader.js";
import * as GPU from "./gpu-renderer.js";

let waveData = null;
let progress = 0;
let targetProgress = 0;
let autoPlaying = true;
const autoSpeed = 0.00015;  // slower for GPU, smoother
let canvas = null;
let useGPU = false;
let vertexBufferData = null;
let rustWasm = null;
let startTime = performance.now();

export function init() {
  canvas = document.getElementById("wave-canvas");
  if (!canvas) {
    console.error("Canvas #wave-canvas not found");
    return;
  }

  canvas.width = Math.min(canvas.clientWidth || 900, 900);
  canvas.height = (canvas.width * 10) / 16; // 16:10 aspect

  // Load MoonBit WASM (with JS fallback)
  loadWasmModule().then((wasm) => {
    console.log("[wave-app] MoonBit WASM ready, functions:", Object.keys(wasm).slice(0, 5));
    GPU.setMoonbitModule(wasm);
  });

  // Load Rust WASM
  loadRustWasm();

  // Fetch Fortran-computed wave data
  fetch("/api/wave_data")
    .then((r) => r.json())
    .then((data) => {
      waveData = data;
      buildVertexBuffers(data);
      initRenderer(data);
      wireUI();
      requestAnimationFrame(loop);
    })
    .catch((err) => {
      console.error("Failed to load wave data:", err);
      showError("Could not load wave data. Is the Fortran binary compiled?");
    });

  window.addEventListener("resize", handleResize);
}

/**
 * Build packed vertex buffer for GPU: [pos1, foam1, pos2, foam2, ...]
 * Each vertex pair covers the current and next iteration for interpolation.
 */
function buildVertexBuffers(data) {
  // Pack all 5 iterations: 300 vertices × 6 floats each (pos, foam, pos2, foam2)
  const numVerts = data.waves[0].points.length;
  vertexBufferData = new Float32Array(numVerts * 6 * 5);

  for (let iter = 0; iter < 5; iter++) {
    const curr = data.waves[iter];
    const next = data.waves[(iter + 1) % 5];

    for (let i = 0; i < numVerts; i++) {
      const base = (iter * numVerts + i) * 6;
      const [x1, y1, f1] = curr.points[i];
      const [x2, y2, f2] = next.points[i];
      vertexBufferData[base] = x1;
      vertexBufferData[base + 1] = y1;
      vertexBufferData[base + 2] = f1;
      vertexBufferData[base + 3] = x2;
      vertexBufferData[base + 4] = y2;
      vertexBufferData[base + 5] = f2;
    }
  }
}

/**
 * Try WebGPU first, fall back to Canvas2D
 */
async function initRenderer(data) {
  // Try GPU
  try {
    const gpuOk = await GPU.initGPU(canvas, vertexBufferData);
    if (gpuOk) {
      useGPU = true;
      console.log("[wave-app] Using WebGPU renderer with WGSL shaders");
      return;
    }
  } catch (e) {
    console.warn("[wave-app] WebGPU init failed:", e.message);
  }

  // Fallback: Canvas2D
  console.log("[wave-app] Using Canvas2D fallback renderer");
  renderWave(canvas, data, 0);
}

/**
 * Load Rust WASM module (wave-compute)
 */
async function loadRustWasm() {
  try {
    const module = await import("/wasm/wave_compute.js");
    await module.default();
    rustWasm = module;
    GPU.setRustModule(module);
    console.log("[wave-app] Rust WASM loaded:", Object.keys(module).slice(0, 10));
  } catch (e) {
    console.warn("[wave-app] Rust WASM not available:", e.message);
  }
}

function wireUI() {
  const slider = document.getElementById("progress-slider");
  if (slider) {
    slider.addEventListener("input", (e) => {
      autoPlaying = false;
      targetProgress = parseFloat(e.target.value) / 100;
      updateSliderLabel(targetProgress);
    });
  }

  const playBtn = document.getElementById("play-btn");
  if (playBtn) {
    playBtn.addEventListener("click", () => {
      autoPlaying = !autoPlaying;
      updatePlayButton(playBtn);
    });
  }

  for (let i = 0; i < 5; i++) {
    const btn = document.getElementById(`iter-btn-${i}`);
    if (btn) {
      btn.addEventListener("click", () => {
        autoPlaying = false;
        targetProgress = i / 4;
        updateSliderLabel(targetProgress);
        const pb = document.getElementById("play-btn");
        if (pb) updatePlayButton(pb);
      });
    }
  }
}

function loop(now) {
  if (!canvas || !waveData) {
    requestAnimationFrame(loop);
    return;
  }

  // Continuous auto-play
  if (autoPlaying) {
    targetProgress += autoSpeed;
  }

  // Smooth lerp toward target (never jump, never reset)
  progress += (targetProgress - progress) * 0.04;

  if (Math.abs(targetProgress - progress) < 0.0003) {
    progress = targetProgress;
  }

  // Cycle position (0..1 wrapped for continuous loop)
  const p = ((progress % 1.0) + 1.0) % 1.0;

  // Determine iteration pair
  const scaled = p * 5.0;
  const iterFrom = Math.floor(scaled) % 5;
  const iterTo = (iterFrom + 1) % 5;
  const blend = scaled - Math.floor(scaled);
  const st = blend * blend * (3.0 - 2.0 * blend); // smoothstep

  // Update slider and label
  const slider = document.getElementById("progress-slider");
  if (slider && autoPlaying) {
    slider.value = Math.round(p * 100);
    updateSliderLabel(p);
  }

  // Render frame
  if (useGPU) {
    const time = (now - startTime) / 1000.0;

    // Update vertex buffer subset for current iteration pair
    const numVerts = waveData.waves[0].points.length;
    const offset = iterFrom * numVerts * 6;
    const slice = vertexBufferData.slice(offset, offset + numVerts * 6);

    // If Rust WASM available, interpolate via Rust
    if (rustWasm && rustWasm.interpolate_wave_mesh) {
      // Rust does the interpolation, we write result to GPU
      // For now, pass the slice directly (shader does interpolation)
    }

    GPU.updateVertexBuffer(slice);
    GPU.renderFrame(time, st, iterFrom, iterTo);
  } else {
    renderWave(canvas, waveData, p);
  }

  requestAnimationFrame(loop);
}

function updateSliderLabel(p) {
  const label = document.getElementById("progress-label");
  if (!label) return;
  const names = ["Hokusai Original", "Simplified", "Geometric", "MoMA Tote", "Universal"];
  const iteration = Math.floor(p * 5) % 5;
  label.textContent = `${names[iteration]} — ${Math.round(p * 100)}%`;
}

function updatePlayButton(btn) {
  btn.textContent = autoPlaying ? "⏸ Pause" : "▶ Play";
}

function showError(msg) {
  const el = document.getElementById("wave-error");
  if (el) {
    el.textContent = msg;
    el.classList.remove("hidden");
  }
}

function handleResize() {
  if (!canvas) return;
  canvas.width = Math.min(canvas.clientWidth || 900, 900);
  canvas.height = (canvas.width * 10) / 16;
  GPU.resizeGPU(canvas.width, canvas.height);
}

// Auto-init
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
