// The Great Wave — Fragment Shader (WGSL)
// Hokusai-style ocean gradients, foam highlights, Mount Fuji silhouette

struct ColorUniforms {
    u_waveDeep: vec3<f32>,
    u_waveMid: vec3<f32>,
    u_waveShallow: vec3<f32>,
    u_foamColor: vec3<f32>,
    u_bgTop: vec3<f32>,
    u_bgBottom: vec3<f32>,
    u_foamOpacity: f32,
    u_fujiOpacity: f32,
    u_time: f32,
    _padding: f32,
};

struct FragmentInput {
    @location(0) v_foam: f32,
    @location(1) v_height: f32,
    @location(2) v_x: f32,
    @location(3) v_iterBlend: f32,
};

@group(0) @binding(1) var<uniform> c: ColorUniforms;

// Hash for noise
fn hash(p: vec2<f32>) -> f32 {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

fn noise(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let ff = f * f * (3.0 - 2.0 * f);

    let a = hash(i);
    let b = hash(i + vec2(1.0, 0.0));
    let c = hash(i + vec2(0.0, 1.0));
    let d = hash(i + vec2(1.0, 1.0));

    return mix(mix(a, b, ff.x), mix(c, d, ff.x), ff.y);
}

// Mount Fuji distance field
fn fujiSDF(uv: vec2<f32>) -> f32 {
    let baseY = -0.25;
    let peakX = 0.62;
    let peakY = 0.55;
    let halfWidth = 0.12;

    let distToCenter = abs(uv.x - peakX);
    let slopeHeight = peakY - (distToCenter / halfWidth) * (peakY - baseY);
    return uv.y - slopeHeight;
}

@fragment
fn main(in: FragmentInput) -> @location(0) vec4<f32> {
    // Background gradient (sky)
    let bgGrad = 1.0 - in.v_x * 0.3; // simplified: use v_x for vertical grad
    var bg = mix(c.u_bgTop, c.u_bgBottom, bgGrad);

    // Mount Fuji silhouette
    let uv = vec2(in.v_x, in.v_height * 0.7 + 0.3);
    let fujiDist = fujiSDF(uv);
    let fujiAlpha = smoothstep(0.0, 0.008, -fujiDist) * c.u_fujiOpacity * 0.5;
    bg = mix(bg, vec3(0.72, 0.68, 0.62), fujiAlpha);

    // Wave body gradient
    let heightNorm = in.v_height * 0.5 + 0.5;
    var waveColor = mix(c.u_waveDeep, c.u_waveMid, heightNorm);
    waveColor = mix(waveColor, c.u_waveShallow, pow(heightNorm, 3.0));

    // Foam at crest
    let foamNoise = noise(vec2(in.v_x * 30.0 + c.u_time * 0.3, in.v_height * 15.0));
    var foamIntensity = smoothstep(0.0, 0.06, in.v_foam) * (0.6 + foamNoise * 0.4);
    foamIntensity *= c.u_foamOpacity;

    // Foam claw pattern
    let clawX = fract(in.v_x * 3.5 + sin(in.v_x * 12.0 + c.u_time * 0.2) * 0.1);
    let clawPattern = smoothstep(0.2, 0.5, clawX) * smoothstep(0.8, 0.5, clawX);
    foamIntensity += clawPattern * 0.15 * smoothstep(0.0, 0.02, in.v_foam);

    // Mix wave with foam
    var finalColor = mix(waveColor, c.u_foamColor, clamp(foamIntensity, 0.0, 1.0));

    // Crest highlight line
    let crestLine = smoothstep(0.0, 0.005, in.v_foam) * smoothstep(0.015, 0.01, in.v_foam);
    finalColor = mix(finalColor, vec3(1.0), crestLine * 0.3);

    // Blend over background
    let waveAlpha = smoothstep(-0.01, 0.0, in.v_height);
    finalColor = mix(bg, finalColor, waveAlpha);

    return vec4(finalColor, 1.0);
}
