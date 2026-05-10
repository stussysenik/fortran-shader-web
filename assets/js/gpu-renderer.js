/**
 * gpu-renderer.js — WebGPU render pipeline for The Great Wave
 *
 * Architecture:
 *   Fortran (server) → JSON wave data
 *   ReScript → type-safe parsing
 *   Rust WASM → vertex interpolation + uniform computation
 *   MoonBit WASM → color parameter functions
 *   WGSL shaders → GPU vertex/fragment processing
 *   This module → WebGPU pipeline lifecycle + per-frame orchestration
 */

// Will be set after WASM modules load
let rustModule = null;
let moonbitModule = null;

// WebGPU state
let device = null;
let queue = null;
let pipeline = null;
let vertexBuffer = null;
let uniformBindGroup = null;
let waveUniformBuffer = null;
let colorUniformBuffer = null;
let canvas = null;
let context = null;
let presentationFormat = null;

/**
 * Initialize WebGPU device and pipeline
 * @param {HTMLCanvasElement} canvasEl
 * @param {Float32Array} vertexData - packed [x1,y1,foam1, x2,y2,foam2, ...]
 */
export async function initGPU(canvasEl, vertexData) {
  canvas = canvasEl;

  if (!navigator.gpu) {
    console.warn("[gpu-renderer] WebGPU not available, falling back to Canvas2D");
    return false;
  }

  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    console.warn("[gpu-renderer] No GPU adapter found");
    return false;
  }

  device = await adapter.requestDevice();
  queue = device.queue;

  // Configure canvas
  presentationFormat = navigator.gpu.getPreferredCanvasFormat();
  context = canvas.getContext("webgpu");
  context.configure({
    device,
    format: presentationFormat,
    alphaMode: "premultiplied",
  });

  // --- Create vertex buffer ---
  vertexBuffer = device.createBuffer({
    size: vertexData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    mappedAtCreation: true,
  });
  new Float32Array(vertexBuffer.getMappedRange()).set(vertexData);
  vertexBuffer.unmap();

  // --- Create uniform buffers ---
  // Wave uniforms: time, blend, aspectRatio, padding
  waveUniformBuffer = device.createBuffer({
    size: 16, // 4 × f32
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  // Color uniforms: 3×vec3 + vec3 + vec3 + foamOpacity + fujiOpacity + time + padding
  colorUniformBuffer = device.createBuffer({
    size: 64, // 16 × f32
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  // --- Load shaders ---
  const vertResponse = await fetch("/assets/shaders/wave.wgsl.vert");
  const fragResponse = await fetch("/assets/shaders/wave.wgsl.frag");
  const vertCode = await vertResponse.text();
  const fragCode = await fragResponse.text();

  const vertModule = device.createShaderModule({ code: vertCode });
  const fragModule = device.createShaderModule({ code: fragCode });

  // --- Bind group layout ---
  const bindGroupLayout = device.createBindGroupLayout({
    entries: [
      { // binding 0: wave uniforms
        binding: 0,
        visibility: GPUShaderStage.VERTEX,
        buffer: { type: "uniform" },
      },
      { // binding 1: color uniforms
        binding: 1,
        visibility: GPUShaderStage.FRAGMENT,
        buffer: { type: "uniform" },
      },
    ],
  });

  // --- Pipeline layout ---
  const pipelineLayout = device.createPipelineLayout({
    bindGroupLayouts: [bindGroupLayout],
  });

  // --- Vertex buffer layout ---
  const vertexBufferLayout = {
    arrayStride: 24, // 6 floats × 4 bytes: pos(2) + foam(1) + pos2(2) + foam2(1)
    attributes: [
      { shaderLocation: 0, offset: 0,  format: "float32x2" }, // a_position
      { shaderLocation: 1, offset: 8,  format: "float32" },   // a_foam
      { shaderLocation: 2, offset: 12, format: "float32x2" }, // a_position2
      { shaderLocation: 3, offset: 20, format: "float32" },   // a_foam2
    ],
  };

  // --- Render pipeline ---
  pipeline = device.createRenderPipeline({
    layout: pipelineLayout,
    vertex: {
      module: vertModule,
      entryPoint: "main",
      buffers: [vertexBufferLayout],
    },
    fragment: {
      module: fragModule,
      entryPoint: "main",
      targets: [{ format: presentationFormat }],
    },
    primitive: {
      topology: "triangle-strip",
    },
  });

  // --- Create bind group ---
  uniformBindGroup = device.createBindGroup({
    layout: bindGroupLayout,
    entries: [
      { binding: 0, resource: { buffer: waveUniformBuffer } },
      { binding: 1, resource: { buffer: colorUniformBuffer } },
    ],
  });

  console.log("[gpu-renderer] WebGPU pipeline initialized");
  return true;
}

/**
 * Render a single frame
 * @param {number} time - elapsed time in seconds
 * @param {number} blend - interpolation blend 0..1
 * @param {number} iterFrom - current iteration index 0..4
 * @param {number} iterTo - next iteration index 0..4
 */
export function renderFrame(time, blend, iterFrom, iterTo) {
  if (!device || !pipeline) return false;

  const aspectRatio = canvas.width / canvas.height;

  // Update wave uniforms
  const waveUniforms = new Float32Array([
    time,        // u_time
    blend,       // u_blend
    aspectRatio, // u_aspectRatio
    0.0,         // _padding
  ]);
  queue.writeBuffer(waveUniformBuffer, 0, waveUniforms);

  // Compute colors using Rust or MoonBit WASM, or fallback
  let waveDeep, waveMid, waveShallow, foamColor, bgTop, bgBottom;
  let foamOpacity = 1.0 - blend * 0.5;
  let fujiOpacity = 0.0;

  // Try Rust WASM
  if (rustModule && rustModule.wave_gradient_color) {
    const deep = rustModule.wave_gradient_color(-0.25, blend, iterFrom);
    const mid = rustModule.wave_gradient_color(0.0, blend, iterFrom);
    const shallow = rustModule.wave_gradient_color(0.25, blend, iterFrom);
    waveDeep = deep; waveMid = mid; waveShallow = shallow;
    foamColor = [0.95, 0.92, 0.85];
    const sky = rustModule.sky_color(blend);
    bgTop = sky; bgBottom = [0.96, 0.93, 0.83];
    fujiOpacity = rustModule.fuji_opacity(blend);
  } else {
    // Fallback colors
    waveDeep = [0.04, 0.12, 0.28];
    waveMid = [0.10, 0.28, 0.44];
    waveShallow = [0.18, 0.42, 0.52];
    foamColor = [0.95, 0.92, 0.85];
    bgTop = [0.98, 0.94, 0.85];
    bgBottom = [0.96, 0.93, 0.83];
  }

  const colorUniforms = new Float32Array([
    waveDeep[0], waveDeep[1], waveDeep[2], 0.0,
    waveMid[0], waveMid[1], waveMid[2], 0.0,
    waveShallow[0], waveShallow[1], waveShallow[2], 0.0,
    foamColor[0], foamColor[1], foamColor[2], 0.0,
    bgTop[0], bgTop[1], bgTop[2], foamOpacity,
    bgBottom[0], bgBottom[1], bgBottom[2], fujiOpacity,
    time, 0.0, 0.0, 0.0,
  ]);
  queue.writeBuffer(colorUniformBuffer, 0, colorUniforms);

  // --- Render pass ---
  const commandEncoder = device.createCommandEncoder();
  const textureView = context.getCurrentTexture().createView();

  const renderPass = commandEncoder.beginRenderPass({
    colorAttachments: [{
      view: textureView,
      clearValue: { r: 0.98, g: 0.94, b: 0.85, a: 1.0 },
      loadOp: "clear",
      storeOp: "store",
    }],
  });

  renderPass.setPipeline(pipeline);
  renderPass.setVertexBuffer(0, vertexBuffer);
  renderPass.setBindGroup(0, uniformBindGroup);
  renderPass.draw(300, 1, 0, 0); // 300 vertices, triangle-strip
  renderPass.end();

  queue.submit([commandEncoder.finish()]);
  return true;
}

/**
 * Update vertex buffer with new interpolated data
 */
export function updateVertexBuffer(data) {
  if (!device || !vertexBuffer) return;
  queue.writeBuffer(vertexBuffer, 0, data);
}

/**
 * Handle canvas resize
 */
export function resizeGPU(width, height) {
  if (!canvas) return;
  canvas.width = width;
  canvas.height = height;
}

/**
 * Set WASM module references
 */
export function setRustModule(mod) { rustModule = mod; }
export function setMoonbitModule(mod) { moonbitModule = mod; }

/**
 * Check if GPU renderer is ready
 */
export function isGPUReady() {
  return !!(device && pipeline);
}

/**
 * Clean up GPU resources
 */
export function cleanupGPU() {
  pipeline = null;
  vertexBuffer = null;
  waveUniformBuffer = null;
  colorUniformBuffer = null;
  uniformBindGroup = null;
  device = null;
  queue = null;
}
