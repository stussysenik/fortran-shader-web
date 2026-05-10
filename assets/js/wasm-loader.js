/**
 * wasm-loader.js - Loads the MoonBit WASM module for wave interpolation
 * Provides fallback JS implementations if WASM fails to load
 */

let wasmModule = null;
let wasmReady = false;

// Fallback JS implementations (mirror MoonBit library)
const fallback = {
  interp_point(x1, y1, f1, x2, y2, f2, t) {
    const st = t * t * (3 - 2 * t);
    return [
      x1 + (x2 - x1) * st,
      y1 + (y2 - y1) * st,
      f1 + (f2 - f1) * st,
    ];
  },

  wave_color(x, y, t, iteration) {
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
    const base_r = lerp(0.02, 0.0, t);
    const base_g = lerp(0.15, 0.35, t);
    const base_b = lerp(0.45, 0.65, t);
    const brightness = 1.0 + y * 0.5;
    const foam_r = lerp(0.95, 0.98, t);
    const foam_g = lerp(0.92, 0.97, t);
    const foam_b = lerp(0.85, 0.95, t);
    const foam_mix = clamp(y + 0.3, 0.0, 0.6) / 0.6;
    return [
      clamp(Math.round(lerp(base_r, foam_r, foam_mix) * brightness * 255), 0, 255),
      clamp(Math.round(lerp(base_g, foam_g, foam_mix) * brightness * 255), 0, 255),
      clamp(Math.round(lerp(base_b, foam_b, foam_mix) * brightness * 255), 0, 255),
    ];
  },

  bg_color(t) {
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
    return [
      clamp(Math.round(lerp(0.98, 0.95, t) * 255), 0, 255),
      clamp(Math.round(lerp(0.90, 0.97, t) * 255), 0, 255),
      clamp(Math.round(lerp(0.82, 1.0, t) * 255), 0, 255),
    ];
  },

  fuji_opacity(t) {
    if (t < 0.4) return 1.0;
    if (t < 0.7) return 1.0 + (0.0 - 1.0) * ((t - 0.4) / 0.3);
    return 0.0;
  },
};

// Async load the MoonBit WASM module
export async function loadWasmModule() {
  if (wasmReady) return wasmModule;

  try {
    // MoonBit WASM uses the standard WebAssembly.instantiateStreaming
    const response = await fetch("/wasm/wave_interp.wasm");
    if (!response.ok) throw new Error("WASM fetch failed");

    const { instance } = await WebAssembly.instantiateStreaming(response, {
      spectest: {
        print_i32: (x) => console.log("[moonbit] i32:", x),
        print_f64: (x) => console.log("[moonbit] f64:", x),
      },
    });

    wasmModule = instance.exports;
    wasmReady = true;
    console.log("[wasm-loader] MoonBit WASM module loaded:", Object.keys(wasmModule));
  } catch (err) {
    console.warn("[wasm-loader] Failed to load WASM, using JS fallback:", err.message);
    wasmModule = fallback;
    wasmReady = true;
  }

  return wasmModule;
}

// Get the current module (loads lazily if needed)
export function getWasmModule() {
  return wasmModule || fallback;
}

export function isWasmLoaded() {
  return wasmReady;
}
