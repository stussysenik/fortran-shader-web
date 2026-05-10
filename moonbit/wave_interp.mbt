// MoonBit WASM module for wave interpolation and color mapping
// Takes wave points from two iterations and interpolates between them

/// Linear interpolation between two doubles
fn lerp(a : Double, b : Double, t : Double) -> Double {
  a + (b - a) * t
}

/// Smooth step function for easing
fn smooth(t : Double) -> Double {
  t * t * (3.0 - 2.0 * t)
}

/// Clamp an integer between min and max
fn clamp_int(v : Int, lo : Int, hi : Int) -> Int {
  if v < lo { lo } else if v > hi { hi } else { v }
}

/// Clamp a double between min and max
fn clamp_double(v : Double, lo : Double, hi : Double) -> Double {
  if v < lo { lo } else if v > hi { hi } else { v }
}

/// Interpolate a single wave point between two iterations
/// Returns array [x, y, foam]
pub fn interp_point(
  x1 : Double, y1 : Double, f1 : Double,
  x2 : Double, y2 : Double, f2 : Double,
  t : Double
) -> Array[Double] {
  let st = smooth(t)
  let x = lerp(x1, x2, st)
  let y = lerp(y1, y2, st)
  let f = lerp(f1, f2, st)
  [x, y, f]
}

/// Compute wave color based on position and iteration blend
/// Returns [r, g, b] in 0..255 range
pub fn wave_color(
  _x : Double,
  y : Double,
  t : Double,
  _iteration : Int
) -> Array[Int] {
  let base_r = lerp(0.02, 0.0, t)
  let base_g = lerp(0.15, 0.35, t)
  let base_b = lerp(0.45, 0.65, t)

  let brightness = 1.0 + y * 0.5

  let foam_r = lerp(0.95, 0.98, t)
  let foam_g = lerp(0.92, 0.97, t)
  let foam_b = lerp(0.85, 0.95, t)

  let foam_mix = clamp_double(y + 0.3, 0.0, 0.6) / 0.6

  let r = clamp_int((lerp(base_r, foam_r, foam_mix) * brightness * 255.0).to_int(), 0, 255)
  let g = clamp_int((lerp(base_g, foam_g, foam_mix) * brightness * 255.0).to_int(), 0, 255)
  let b = clamp_int((lerp(base_b, foam_b, foam_mix) * brightness * 255.0).to_int(), 0, 255)

  [r, g, b]
}

/// Background gradient color based on progress t (0=dawn, 1=noon)
pub fn bg_color(t : Double) -> Array[Int] {
  let r = clamp_int((lerp(0.98, 0.95, t) * 255.0).to_int(), 0, 255)
  let g = clamp_int((lerp(0.90, 0.97, t) * 255.0).to_int(), 0, 255)
  let b = clamp_int((lerp(0.82, 1.0, t) * 255.0).to_int(), 0, 255)
  [r, g, b]
}

/// Mount Fuji triangle opacity (fades away in later iterations)
pub fn fuji_opacity(t : Double) -> Double {
  if t < 0.4 {
    1.0
  } else if t < 0.7 {
    lerp(1.0, 0.0, (t - 0.4) / 0.3)
  } else {
    0.0
  }
}
