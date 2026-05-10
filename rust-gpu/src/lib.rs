//! wave-compute — Rust WASM module for wave mesh computation
//!
//! Handles CPU-side vertex interpolation and uniform preparation.
//! Fortran provides base wave data → Rust interpolates per-frame →
//! JavaScript feeds results to WebGPU pipeline → GLSL renders.
//!
//! Why Rust here:
//! - Safe, fast vertex interpolation across 5 iterations × 300 points
//! - Zero-copy WASM ↔ JS memory sharing via wasm-bindgen
//! - Matrix-free computation: pure f32 vector math

use wasm_bindgen::prelude::*;

#[wasm_bindgen(start)]
fn init() {
    console_error_panic_hook::set_once();
}

/// Interpolates between two wave iterations and writes results into a shared buffer.
/// Called per-frame by the render loop.
///
/// # Arguments
/// * `wave1` - current iteration vertex data: [x1, y1, foam1, x2, y2, foam2, ...]
/// * `wave2` - next iteration vertex data (same format)
/// * `blend` - interpolation factor 0..1 (smoothstepped before call)
/// * `out` - output buffer to write interpolated [x, y, foam] triples
/// * `count` - number of vertices (not floats)
#[wasm_bindgen]
pub fn interpolate_wave_mesh(
    wave1: &[f32],
    wave2: &[f32],
    blend: f32,
    out: &mut [f32],
    count: usize,
) {
    for i in 0..count {
        let idx = i * 3;
        out[idx] = wave1[idx] + (wave2[idx] - wave1[idx]) * blend;
        out[idx + 1] = wave1[idx + 1] + (wave2[idx + 1] - wave1[idx + 1]) * blend;
        out[idx + 2] = wave1[idx + 2] + (wave2[idx + 2] - wave1[idx + 2]) * blend;
    }
}

/// Computes wave body color gradient based on height and iteration progress.
/// Returns [r, g, b] normalized 0..1
#[wasm_bindgen]
pub fn wave_gradient_color(height: f32, t: f32, iteration: u32) -> Vec<f32> {
    let h_norm = height * 0.5 + 0.5; // normalize to 0..1

    // Deep Hokusai indigo → ocean blue → teal
    let deep = [0.04, 0.12, 0.28];
    let mid = [0.10, 0.28, 0.44];
    let shallow = [0.18, 0.42, 0.52];

    // Lerp between colors based on height
    let r = lerp3(deep[0], mid[0], shallow[0], h_norm);
    let g = lerp3(deep[1], mid[1], shallow[1], h_norm);
    let b = lerp3(deep[2], mid[2], shallow[2], h_norm);

    // Blend toward modern colors as iteration progresses
    let modern = [0.12, 0.48, 0.60];
    let iter_t = iteration as f32 / 4.0_f32;
    let t2 = smoothstep(t);

    vec![
        r + (modern[0] - r) * iter_t * t2,
        g + (modern[1] - g) * iter_t * t2,
        b + (modern[2] - b) * iter_t * t2,
    ]
}

/// Background sky color ([r, g, b] normalized)
#[wasm_bindgen]
pub fn sky_color(t: f32) -> Vec<f32> {
    // Warm Hokusai dawn → clean white
    vec![
        0.98 - t * 0.03,
        0.94 + t * 0.03,
        0.85 + t * 0.15,
    ]
}

/// Mount Fuji opacity (fades as iterations progress)
#[wasm_bindgen]
pub fn fuji_opacity(t: f32) -> f32 {
    if t < 0.4 {
        1.0
    } else if t < 0.6 {
        lerp(1.0, 0.0, (t - 0.4) / 0.2)
    } else {
        0.0
    }
}

/// Smoothstep interpolation
#[wasm_bindgen]
pub fn smoothstep(t: f32) -> f32 {
    t * t * (3.0 - 2.0 * t)
}

/// Linear interpolation
#[wasm_bindgen]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

/// 3-way lerp: interpolate between a→b→c based on t in 0..1
fn lerp3(a: f32, b: f32, c: f32, t: f32) -> f32 {
    if t < 0.5 {
        lerp(a, b, t * 2.0)
    } else {
        lerp(b, c, (t - 0.5) * 2.0)
    }
}

/// Creates a Float32Array from packed wave data.
/// Converts Fortran's [[x,y,foam], ...] JSON into a flat Float32Array for GPU upload.
/// Returns the flat array length for allocation.
#[wasm_bindgen]
pub fn pack_wave_data(points_per_iter: usize, num_iters: usize) -> usize {
    points_per_iter * num_iters * 3 // x, y, foam per point
}

/// Apply time-based wave animation offset to vertex positions.
/// Adds subtle sinusoidal movement to wave crest based on time.
#[wasm_bindgen]
pub fn animate_wave(time: f32, vertices: &mut [f32], count: usize) {
    for i in 0..count {
        let idx = i * 3;
        let x = vertices[idx];

        // Subtle crest undulation
        let offset = f32::sin(x * 8.0 + time * 0.6) * 0.008
            + f32::sin(x * 15.0 + time * 1.1) * 0.004;

        // Only animate the crest (where y is highest)
        if vertices[idx + 1] > 0.05 {
            vertices[idx + 1] += offset;
            vertices[idx + 2] += offset * 0.3; // foam follows
        }
    }
}
