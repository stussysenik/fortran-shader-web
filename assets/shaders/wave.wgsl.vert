// The Great Wave — Vertex Shader (WGSL)
// Transforms wave mesh vertices, interpolates between iterations

struct WaveUniforms {
    u_time: f32,
    u_blend: f32,
    u_aspectRatio: f32,
    _padding: f32,
};

struct VertexInput {
    @location(0) position: vec2<f32>,
    @location(1) foam: f32,
    @location(2) position2: vec2<f32>,
    @location(3) foam2: f32,
};

struct VertexOutput {
    @builtin(position) clip_position: vec4<f32>,
    @location(0) v_foam: f32,
    @location(1) v_height: f32,
    @location(2) v_x: f32,
    @location(3) v_iterBlend: f32,
};

@group(0) @binding(0) var<uniform> u: WaveUniforms;

@vertex
fn main(in: VertexInput) -> VertexOutput {
    var out: VertexOutput;

    // Smooth interpolation between iterations
    let st = u.u_blend * u.u_blend * (3.0 - 2.0 * u.u_blend);

    let pos = mix(in.position, in.position2, st);
    let foam = mix(in.foam, in.foam2, st);

    // Map to clip space
    var x = pos.x * 2.0 - 1.0;
    var y = pos.y * 1.2 - 0.3;

    // Aspect ratio correction
    x *= u.u_aspectRatio;

    // Subtle wave undulation from time (fades in later iterations)
    let waveOffset = sin(pos.x * 8.0 + u.u_time * 0.5) * 0.01;
    y += waveOffset * (1.0 - u.u_blend);

    out.clip_position = vec4(x, y, 0.0, 1.0);
    out.v_foam = foam;
    out.v_height = pos.y;
    out.v_x = pos.x;
    out.v_iterBlend = u.u_blend;

    return out;
}
