/// Entry point for MoonBit WASM compilation of wave interpolation
/// All exported functions are defined in the library package
fn main {
  // WASM module entry - initialization only
  // The actual work is done via exported functions
  let _ = @wave_interp.wave_color(0.5, 0.3, 0.0, 0)
  let _ = @wave_interp.bg_color(0.5)
  let _ = @wave_interp.interp_point(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0)
  let _ = @wave_interp.fuji_opacity(0.5)
}
