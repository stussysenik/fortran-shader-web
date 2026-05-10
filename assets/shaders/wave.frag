#version 450

// The Great Wave — Fragment Shader
// Hokusai-style ocean gradients, foam highlights, Mount Fuji silhouette
// Colors driven by MoonBit WASM via uniform buffers

precision highp float;

// Inputs from vertex shader
layout(location = 0) in float v_foam;
layout(location = 1) in float v_height;
layout(location = 2) in float v_x;
layout(location = 3) in float v_iterBlend;

// Uniform colors (computed by MoonBit WASM per frame)
layout(binding = 1) uniform ColorUniforms {
    vec3 u_waveDeep;    // deep ocean blue
    vec3 u_waveMid;     // mid ocean blue
    vec3 u_waveShallow; // shallow water
    vec3 u_foamColor;   // white/cream foam
    vec3 u_bgTop;       // sky top
    vec3 u_bgBottom;    // sky bottom
    float u_foamOpacity;
    float u_fujiOpacity;
    float u_time;
    float u_padding;
} colors;

layout(location = 0) out vec4 fragColor;

// Simplex-like noise for foam detail
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Mount Fuji distance field
float fujiSDF(vec2 uv) {
    float baseY = -0.25;
    float peakX = 0.62;
    float peakY = 0.55;
    float halfWidth = 0.12;

    // Triangle from base to peak
    float distToCenter = abs(uv.x - peakX);
    float slopeHeight = peakY - (distToCenter / halfWidth) * (peakY - baseY);
    float triDist = uv.y - slopeHeight;

    // Snow cap (smaller triangle on top)
    float snowBaseY = peakY - 0.06;
    float snowDist = uv.y - (snowBaseY + (1.0 - distToCenter / (halfWidth * 0.5)) * 0.04);

    return min(triDist, snowDist);
}

void main() {
    // Background gradient (sky)
    float bgGrad = 1.0 - gl_FragCoord.y / 800.0; // normalized Y
    vec3 bg = mix(colors.u_bgTop, colors.u_bgBottom, bgGrad);

    // Mount Fuji silhouette (fades in later iterations)
    vec2 uv = vec2(v_x, v_height * 0.7 + 0.3);
    float fujiDist = fujiSDF(uv);
    float fujiAlpha = smoothstep(0.0, 0.008, -fujiDist) * colors.u_fujiOpacity * 0.5;
    bg = mix(bg, vec3(0.72, 0.68, 0.62), fujiAlpha);

    // Wave body gradient: deep blue at base → lighter at crest
    float heightNorm = v_height * 0.5 + 0.5; // normalize to 0..1
    vec3 waveColor = mix(colors.u_waveDeep, colors.u_waveMid, heightNorm);
    waveColor = mix(waveColor, colors.u_waveShallow, pow(heightNorm, 3.0));

    // Foam at wave crest
    float foamNoise = noise(vec2(v_x * 30.0 + colors.u_time * 0.3, v_height * 15.0));
    float foamIntensity = smoothstep(0.0, 0.06, v_foam) * (0.6 + foamNoise * 0.4);
    foamIntensity *= colors.u_foamOpacity;

    // Foam claws (finger-like projections at peak)
    float clawX = fract(v_x * 3.5 + sin(v_x * 12.0 + colors.u_time * 0.2) * 0.1);
    float clawPattern = smoothstep(0.2, 0.5, clawX) * smoothstep(0.8, 0.5, clawX);
    foamIntensity += clawPattern * 0.15 * smoothstep(0.0, 0.02, v_foam);

    // Mix wave body with foam
    vec3 finalColor = mix(waveColor, colors.u_foamColor, clamp(foamIntensity, 0.0, 1.0));

    // Subtle crest highlight line
    float crestLine = smoothstep(0.0, 0.005, v_foam) * smoothstep(0.015, 0.01, v_foam);
    finalColor = mix(finalColor, vec3(1.0), crestLine * 0.3);

    // Blend wave over background based on alpha from wave body
    float waveAlpha = smoothstep(-0.01, 0.0, v_height);  // fade below baseline
    finalColor = mix(bg, finalColor, waveAlpha);

    fragColor = vec4(finalColor, 1.0);
}
