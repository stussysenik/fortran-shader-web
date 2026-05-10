// render.js - Canvas rendering for the Great Wave progression
// Called from ReScript after Fortran data + MoonBit WASM interpolation
import { getWasmModule } from "./wasm-loader.js";

export function renderWave(canvas, waveData, progress) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width || 800;
  const h = canvas.height || 500;
  const margin = 40;

  ctx.clearRect(0, 0, w, h);

  // Continuous loop: progress grows forever, modulo for cycle position
  const p = progress % 1.0;

  // Background: warm paper tone → bright modern white, driven by cycle position
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  const warm = lerpColor([0.98, 0.94, 0.85], [0.97, 0.99, 1.0], p);
  bgGrad.addColorStop(0, rgb(warm));
  bgGrad.addColorStop(1, "#f5f0e8");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Progress through 5 iterations with wrapping (4→0 seamlessly)
  const totalGaps = 5;
  const scaled = p * totalGaps;
  const currentIter = Math.floor(scaled) % 5;
  const blend = scaled - Math.floor(scaled);

  const wave1 = waveData.waves[currentIter];
  const wave2 = waveData.waves[(currentIter + 1) % 5];

  if (!wave1 || !wave2) return;

  const st = blend * blend * (3 - 2 * blend); // smoothstep

  // Mount Fuji - fades in first quarter of cycle
  if (currentIter <= 1) {
    const fujiOpacity = p < 0.2 ? 0.35 : p < 0.4 ? 0.35 * (1 - (p - 0.2) / 0.2) : 0;
    if (fujiOpacity > 0.01) {
      drawFuji(ctx, w, h, margin, fujiOpacity, p);
    }
  }

  // Interpolate wave points
  const body = [];
  const foam = [];
  const n = Math.min(wave1.points.length, wave2.points.length);

  for (let i = 0; i < n; i++) {
    const [x1, y1, f1] = wave1.points[i];
    const [x2, y2, f2] = wave2.points[i];

    const x = x1 + (x2 - x1) * st;
    const y = y1 + (y2 - y1) * st;
    const f = f1 + (f2 - f1) * st;

    const sx = margin + x * (w - 2 * margin);
    const sy = h * 0.42 - y * h * 0.75;
    body.push([sx, sy]);
    foam.push([sx, sy - f * h * 0.75]);
  }

  // Draw wave body
  drawWaveBody(ctx, w, h, margin, body, p);

  // Draw foam crest
  drawFoam(ctx, body, foam, p);

  // Draw crest outline
  drawCrestLine(ctx, body, p);

  // Draw boats in early iterations
  if (currentIter === 0) {
    drawBoats(ctx, w, h, margin, body, p);
  }
}

// --- Drawing helpers ---

function drawFuji(ctx, w, h, margin, opacity, t) {
  const fujiX = w * 0.65;
  const baseY = h - margin - 5;
  const height = lerp(100, 0, t);

  ctx.beginPath();
  ctx.moveTo(fujiX - 45, baseY);
  ctx.lineTo(fujiX, baseY - height);
  ctx.lineTo(fujiX + 45, baseY);
  ctx.closePath();
  ctx.fillStyle = `rgba(190,170,160,${opacity})`;
  ctx.fill();
}

function drawWaveBody(ctx, w, h, margin, body, t) {
  if (body.length < 2) return;

  const wasm = getWasmModule();

  ctx.beginPath();
  ctx.moveTo(body[0][0], h - margin);

  for (let i = 0; i < body.length; i++) {
    ctx.lineTo(body[i][0], body[i][1]);
  }

  const lastX = body[body.length - 1][0];
  ctx.lineTo(lastX, h - margin);
  ctx.closePath();

  // Use MoonBit WASM for color computation if available
  let topColor, midColor;
  try {
    const topRgb = wasm.wave_color ? wasm.wave_color(0.5, 0.8, t, 0) : null;
    const midRgb = wasm.wave_color ? wasm.wave_color(0.5, -0.2, t, 0) : null;
    if (topRgb && midRgb && Array.isArray(topRgb)) {
      topColor = topRgb.map(c => c / 255);
      midColor = midRgb.map(c => c / 255);
    } else {
      topColor = [0.08, 0.18, 0.35];
      midColor = [0.15, 0.38, 0.52];
    }
  } catch (e) {
    topColor = [0.08, 0.18, 0.35];
    midColor = [0.15, 0.38, 0.52];
  }

  const grad = ctx.createLinearGradient(0, h * 0.1, 0, h);
  grad.addColorStop(0, rgb(topColor));
  grad.addColorStop(0.5, rgb(midColor));
  grad.addColorStop(1, "#1a3a5c");
  ctx.fillStyle = grad;
  ctx.fill();

  // Body outline
  ctx.strokeStyle = "#0a1a2e";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawFoam(ctx, body, foam, t) {
  const foamOpacity = 1.0 - t * 0.6; // foam fades in later iterations
  ctx.strokeStyle = `rgba(255,255,255,${foamOpacity * 0.7})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();

  for (let i = 2; i < body.length - 2; i++) {
    const [, by] = body[i];
    const [, fy] = foam[i];
    const fyAdj = fy;
    if (by - fyAdj > 1) {
      ctx.moveTo(body[i][0], by);
      ctx.lineTo(body[i][0], fyAdj);
    }
  }
  ctx.stroke();
}

function drawCrestLine(ctx, body, t) {
  ctx.beginPath();
  ctx.strokeStyle = "#f0f0f0";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (let i = 0; i < body.length; i++) {
    if (i === 0) ctx.moveTo(body[i][0], body[i][1]);
    else ctx.lineTo(body[i][0], body[i][1]);
  }
  ctx.stroke();
}

function drawBoats(ctx, w, h, margin, body, t) {
  // Find wave trough area for boat placement
  for (let i = 50; i < body.length - 50; i += 40) {
    const x = body[i][0];
    const y = body[i][1];
    if (y > h * 0.5 && i < 150) {
      drawSingleBoat(ctx, x, y + 12, t);
      break;
    }
  }
}

function drawSingleBoat(ctx, x, y, t) {
  const opacity = 0.4 * (1 - t);
  ctx.strokeStyle = `rgba(60,40,20,${opacity})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 20, y);
  ctx.lineTo(x + 20, y);
  ctx.stroke();

  // Bow curve
  ctx.beginPath();
  ctx.moveTo(x - 20, y);
  ctx.quadraticCurveTo(x - 25, y - 8, x - 22, y - 14);
  ctx.stroke();
}

// --- Utility ---

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpColor(c1, c2, t) {
  return [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t),
  ];
}

function rgb(c) {
  const r = Math.min(255, Math.max(0, Math.round(c[0] * 255)));
  const g = Math.min(255, Math.max(0, Math.round(c[1] * 255)));
  const b = Math.min(255, Math.max(0, Math.round(c[2] * 255)));
  return `rgb(${r},${g},${b})`;
}
