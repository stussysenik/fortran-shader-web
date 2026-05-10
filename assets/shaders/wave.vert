#version 450

// The Great Wave — Vertex Shader
// Transforms wave mesh vertices from Fortran data
// Interpolates between iterations, passes foam data to fragment shader

layout(location = 0) in vec2 a_position;   // (x, y) from Fortran wave data
layout(location = 1) in float a_foam;       // foam height from Fortran
layout(location = 2) in vec2 a_position2;   // next iteration's position
layout(location = 3) in float a_foam2;      // next iteration's foam

// Uniforms (updated per frame by Rust WASM)
layout(binding = 0) uniform WaveUniforms {
    float u_time;          // animation time
    float u_blend;         // interpolation blend 0..1
    float u_aspectRatio;   // canvas width/height
    float u_padding;       // reserved
} uniforms;

// Outputs to fragment shader
layout(location = 0) out float v_foam;       // interpolated foam
layout(location = 1) out float v_height;     // normalized wave height
layout(location = 2) out float v_x;          // horizontal position 0..1
layout(location = 3) out float v_iterBlend;  // blend factor for fragment

void main() {
    // Smooth interpolation between iterations
    float st = uniforms.u_blend * uniforms.u_blend * (3.0 - 2.0 * uniforms.u_blend);

    vec2 pos = mix(a_position, a_position2, st);
    float foam = mix(a_foam, a_foam2, st);

    // Map to clip space: x in [-1, 1], y with wave height
    float x = pos.x * 2.0 - 1.0;
    float y = pos.y * 1.2 - 0.3;  // center wave vertically

    // Apply aspect ratio correction
    x *= uniforms.u_aspectRatio;

    // Micro-animation: subtle wave undulation from time
    float waveOffset = sin(pos.x * 8.0 + uniforms.u_time * 0.5) * 0.01;
    y += waveOffset * (1.0 - uniforms.u_blend);  // fades in later iterations

    gl_Position = vec4(x, y, 0.0, 1.0);

    // Pass to fragment shader
    v_foam = foam;
    v_height = pos.y;
    v_x = pos.x;
    v_iterBlend = uniforms.u_blend;
}
