// Software 3D renderer on a 2D canvas: painter's-algorithm polygons with a
// near-plane clip. No WebGL, no library — the island, town, rings and plane
// are all projected by hand, which keeps the whole game a few static files.

import { WORLD, PLANE, COLOURS } from './config.js';
import { RUNWAY, makeRng } from './world.js';
import { forwardOf } from './plane.js';

const SUN = (() => {
  const a = WORLD.sunAzimuth, e = WORLD.sunElevation;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
})();

// --- colour helpers -------------------------------------------------------
function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, f) {
  const [r, g, b] = rgb(hex);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  const hex = (v) => Math.round(v).toString(16).padStart(2, '0');
  return '#' + A.map((v, i) => hex(v + (B[i] - v) * t)).join('');
}

// --- camera ---------------------------------------------------------------
// Chase camera: behind and above the plane, horizon tilting with part of
// the bank so a turn leans the world without making the player seasick.
export function chaseCamera(f) {
  const [fx, fy, fz] = forwardOf(f);
  const back = PLANE.chaseDistance;
  const pos = [f.x - fx * back, f.y - fy * back * 0.55 + PLANE.chaseHeight, f.z - fz * back];
  const look = [f.x + fx * 90, f.y + fy * 90 + 2, f.z + fz * 90];
  return makeCamera(pos, look, -f.bank * 0.45);
}

// Slow orbit for the title screen: island, town and runway in one sweep.
export function orbitCamera(t) {
  const a = t * 0.05 + 2.4;
  const pos = [Math.cos(a) * 2050, 640, Math.sin(a) * 2050 + 500];
  return makeCamera(pos, [0, 120, 350], 0);
}

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function makeCamera(pos, look, roll) {
  const fwd = norm([look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]]);
  let right = norm(cross(fwd, [0, 1, 0]));
  let up = cross(right, fwd);
  if (roll) {
    const c = Math.cos(roll), s = Math.sin(roll);
    const r2 = right.map((v, i) => v * c + up[i] * s);
    const u2 = up.map((v, i) => up[i] * c - right[i] * s);
    right = r2; up = u2;
  }
  return { pos, fwd, right, up };
}

// Projector bound to one frame: world point -> [screenX, screenY, depth],
// or null when behind the near plane.
export function projector(cam, w, h) {
  const focal = h * 0.92;
  const cx = w / 2, cy = h / 2;
  const toView = (p) => {
    const dx = p[0] - cam.pos[0], dy = p[1] - cam.pos[1], dz = p[2] - cam.pos[2];
    return [
      dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2],
      dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2],
      dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2],
    ];
  };
  const project = (p) => {
    const v = toView(p);
    if (v[2] < 2) return null;
    return [cx + v[0] / v[2] * focal, cy - v[1] / v[2] * focal, v[2]];
  };
  return { toView, project, focal, cx, cy };
}

// Fill a world-space polygon, clipping against the near plane in view space
// so terrain sweeping under the camera never wraps across the screen.
function poly(ctx, proj, pts, fill, stroke) {
  let view = pts.map(proj.toView);
  const clipped = [];
  for (let i = 0; i < view.length; i++) {
    const a = view[i], b = view[(i + 1) % view.length];
    const ain = a[2] >= 3, bin = b[2] >= 3;
    if (ain) clipped.push(a);
    if (ain !== bin) {
      const t = (3 - a[2]) / (b[2] - a[2]);
      clipped.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 3]);
    }
  }
  if (clipped.length < 3) return;
  ctx.beginPath();
  clipped.forEach((v, i) => {
    const x = proj.cx + v[0] / v[2] * proj.focal;
    const y = proj.cy - v[1] / v[2] * proj.focal;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}

function faceShade(pts) {
  const u = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]];
  const v = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]];
  const n = norm(cross(u, v));
  const d = Math.abs(n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
  return 0.62 + d * 0.5;
}

// --- sky, sea -------------------------------------------------------------
export function drawSky(ctx, proj, w, h, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, COLOURS.skyTop);
  grad.addColorStop(0.55, '#7db8dd');
  grad.addColorStop(0.78, COLOURS.skyHorizon);
  grad.addColorStop(1, '#e8f3e9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun disc + halo, placed by projecting a far point along the sun vector.
  const cam = proj.camPos;
  const sunPt = [cam[0] + SUN[0] * 9000, cam[1] + SUN[1] * 9000, cam[2] + SUN[2] * 9000];
  const s = proj.project(sunPt);
  if (s) {
    const halo = ctx.createRadialGradient(s[0], s[1], 4, s[0], s[1], 190);
    halo.addColorStop(0, 'rgba(255,244,200,0.95)');
    halo.addColorStop(0.18, 'rgba(255,226,150,0.55)');
    halo.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(s[0] - 200, s[1] - 200, 400, 400);
    ctx.fillStyle = '#fff7d6';
    ctx.beginPath(); ctx.arc(s[0], s[1], 30, 0, Math.PI * 2); ctx.fill();
  }
  void t;
}

const GLINTS = (() => {
  const rng = makeRng(777);
  const pts = [];
  for (let i = 0; i < 900; i++) {
    const a = rng() * Math.PI * 2;
    const d = 1900 + rng() * 4200;
    pts.push([Math.cos(a) * d, Math.sin(a) * d, rng()]);
  }
  return pts;
})();

export function drawSea(ctx, proj, t) {
  const R = 15000;
  poly(ctx, proj, [[-R, -1.2, -R], [R, -1.2, -R], [R, -1.2, R], [-R, -1.2, R]], COLOURS.seaDeep);
  // Shallow turquoise shelf around the island, an octagon hugging the shore.
  const shelf = [];
  for (let i = 0; i < 56; i++) {
    const a = i / 56 * Math.PI * 2;
    const r = 2720 + Math.sin(a * 3 + 0.8) * 210 + Math.cos(a * 7) * 110;
    shelf.push([Math.cos(a) * r, -0.7, Math.sin(a) * r]);
  }
  poly(ctx, proj, shelf, COLOURS.seaShallow);
  // Sun glints: short bright dashes that twinkle with time.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const [x, z, seed] of GLINTS) {
    if (Math.sin(t * 1.7 + seed * 40) < 0.55) continue;
    const a = proj.project([x, 0, z]);
    if (!a || a[2] > 5200) continue;
    const len = Math.max(2, 900 / a[2]);
    ctx.moveTo(a[0] - len, a[1]);
    ctx.lineTo(a[0] + len, a[1]);
  }
  ctx.stroke();
}

// --- terrain --------------------------------------------------------------
function terrainColour(q) {
  const h = q.mid, slope = q.slope;
  let base;
  if (h < 2.5) base = COLOURS.sand;
  else if (h < 120) base = mix(COLOURS.grassLow, COLOURS.grassHigh, h / 120);
  else if (h < 300) base = mix(COLOURS.grassHigh, '#5c6e4e', (h - 120) / 180);
  else if (h < 470) base = mix('#5c6e4e', COLOURS.rock, (h - 300) / 170);
  else base = mix(COLOURS.rock, COLOURS.snow, Math.min(1, (h - 470) / 130));
  if (slope > 0.55 && h > 6) base = mix(base, COLOURS.rock, Math.min(0.8, slope - 0.4));
  return base;
}

export function drawTerrain(ctx, proj, quads, camPos) {
  const visible = [];
  for (const q of quads) {
    const dx = q.cx - camPos[0], dz = q.cz - camPos[2];
    const d2 = dx * dx + dz * dz;
    if (d2 > WORLD.viewDistance * WORLD.viewDistance) continue;
    visible.push([d2, q]);
  }
  visible.sort((a, b) => b[0] - a[0]);
  for (const [, q] of visible) {
    const f = faceShade(q.pts) * (0.94 + q.tone * 0.12);
    const base = terrainColour(q);
    poly(ctx, proj, q.pts, shade(base, f));
  }
}

// --- runway ---------------------------------------------------------------
export function drawRunway(ctx, proj, t) {
  const y = 14.7;
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
  const x = RUNWAY.x, z = RUNWAY.z;
  // Apron + strip.
  poly(ctx, proj, [[x - hw - 26, y - 0.25, z - hl - 30], [x + hw + 26, y - 0.25, z - hl - 30],
    [x + hw + 26, y - 0.25, z + hl + 30], [x - hw - 26, y - 0.25, z + hl + 30]], '#9aa0a3');
  poly(ctx, proj, [[x - hw, y, z - hl], [x + hw, y, z - hl], [x + hw, y, z + hl], [x - hw, y, z + hl]], '#3c4147');
  // Threshold piano keys at both ends.
  for (const end of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const bx = x - hw + 4 + i * ((RUNWAY.width - 8) / 6);
      const bz = z + end * (hl - 26);
      poly(ctx, proj, [[bx, y + 0.15, bz], [bx + 4.6, y + 0.15, bz],
        [bx + 4.6, y + 0.15, bz + end * 20], [bx, y + 0.15, bz + end * 20]], '#f2f4f6');
    }
  }
  // Centreline dashes.
  for (let dz = -hl + 55; dz < hl - 55; dz += 44) {
    poly(ctx, proj, [[x - 1.1, y + 0.15, z + dz], [x + 1.1, y + 0.15, z + dz],
      [x + 1.1, y + 0.15, z + dz + 24], [x - 1.1, y + 0.15, z + dz + 24]], '#f7f9fa');
  }
  // Edge lights, glowing amber; approach strobes chase toward the threshold.
  for (let dz = -hl; dz <= hl; dz += 46) {
    for (const side of [-1, 1]) {
      const p = proj.project([x + side * (hw + 3), y + 1.2, z + dz]);
      if (!p) continue;
      const r = Math.max(1.4, 260 / p[2]);
      ctx.fillStyle = 'rgba(255,190,70,0.35)';
      ctx.beginPath(); ctx.arc(p[0], p[1], r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = 0; i < 5; i++) {
    const phase = (t * 1.4 + i / 5) % 1;
    const p = proj.project([x, y + 1, z + hl + 130 - phase * 120]);
    if (!p) continue;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + phase * 0.75})`;
    ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1.6, 300 / p[2]), 0, Math.PI * 2); ctx.fill();
  }
  // Small terminal + hangar beside the strip.
  drawBox(ctx, proj, x + 105, 14, z + 60, 74, 52, 26, '#e8e2d4', '#7d8a96');
  drawBox(ctx, proj, x + 105, 14, z - 70, 60, 44, 20, '#d8dde2', '#b5523c');
  drawBox(ctx, proj, x - 95, 14, z - 130, 16, 16, 58, '#f0f0ee', '#33506b'); // tower
}

// Axis-aligned box with shaded walls, roof, and lit windows on the two
// faces turned toward the camera.
export function drawBox(ctx, proj, x, base, z, w, d, h, wall, roof, seed = 0) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const top = base + h;
  const faces = [
    { pts: [[x0, base, z1], [x1, base, z1], [x1, top, z1], [x0, top, z1]], dir: [0, 0, 1] },
    { pts: [[x1, base, z0], [x0, base, z0], [x0, top, z0], [x1, top, z0]], dir: [0, 0, -1] },
    { pts: [[x1, base, z1], [x1, base, z0], [x1, top, z0], [x1, top, z1]], dir: [1, 0, 0] },
    { pts: [[x0, base, z0], [x0, base, z1], [x0, top, z1], [x0, top, z0]], dir: [-1, 0, 0] },
  ];
  const cam = proj.camPos;
  for (const face of faces) {
    const toCam = [cam[0] - x, 0, cam[2] - z];
    if (face.dir[0] * toCam[0] + face.dir[2] * toCam[2] <= 0) continue;
    poly(ctx, proj, face.pts, shade(wall, faceShade(face.pts)));
    drawWindows(ctx, proj, face, seed);
  }
  poly(ctx, proj, [[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], shade(roof, 1.02));
}

function drawWindows(ctx, proj, face, seed) {
  const [a, b, c] = face.pts; // bottom-left, bottom-right, top-right
  const width = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const height = c[1] - a[1];
  const cols = Math.max(2, Math.floor(width / 13));
  const rows = Math.max(1, Math.floor(height / 15));
  const centre = proj.project([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]);
  if (!centre || centre[2] > 2100) return;
  const rng = makeRng(1000 + Math.floor(seed * 99991) + cols * 7 + rows);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const u = (col + 0.5) / cols, v = (r + 0.55) / rows;
      const lit = rng() > 0.42;
      const px = a[0] + (b[0] - a[0]) * u;
      const pz = a[2] + (b[2] - a[2]) * u;
      const py = a[1] + height * v;
      const p = proj.project([px, py, pz]);
      if (!p) continue;
      const s = Math.max(1.1, 620 / p[2]);
      ctx.fillStyle = lit ? 'rgba(255,214,120,0.95)' : 'rgba(38,64,88,0.85)';
      ctx.fillRect(p[0] - s / 2, p[1] - s * 0.7, s, s * 1.4);
    }
  }
}

export function drawTown(ctx, proj, buildings) {
  const cam = proj.camPos;
  const sorted = [...buildings].sort((a, b) =>
    (Math.hypot(b.x - cam[0], b.z - cam[2])) - (Math.hypot(a.x - cam[0], a.z - cam[2])));
  for (const b of sorted) {
    if (Math.hypot(b.x - cam[0], b.z - cam[2]) > 4200) continue;
    if (b.lighthouse) {
      const band = b.h / 4;
      for (let i = 0; i < 4; i++) {
        drawBox(ctx, proj, b.x, b.base + i * band, b.z, b.w - i * 1.6, b.d - i * 1.6, band,
          i % 2 ? '#c0392b' : '#f5f5f2', i === 3 ? '#333' : (i % 2 ? '#c0392b' : '#f5f5f2'), b.seed);
      }
      const lamp = proj.project([b.x, b.base + b.h + 4, b.z]);
      if (lamp) {
        ctx.fillStyle = 'rgba(255,240,170,0.5)';
        ctx.beginPath(); ctx.arc(lamp[0], lamp[1], Math.max(4, 1600 / lamp[2]), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath(); ctx.arc(lamp[0], lamp[1], Math.max(2, 700 / lamp[2]), 0, Math.PI * 2); ctx.fill();
      }
    } else {
      drawBox(ctx, proj, b.x, b.base - 2, b.z, b.w, b.d, b.h, b.wall, b.roof, b.seed);
    }
  }
}

export function drawTrees(ctx, proj, trees, camRight) {
  const cam = proj.camPos;
  const near = [];
  for (const tr of trees) {
    const d = Math.hypot(tr.x - cam[0], tr.z - cam[2]);
    if (d < 2400) near.push([d, tr]);
  }
  near.sort((a, b) => b[0] - a[0]);
  for (const [, tr] of near) {
    const s = tr.size;
    const rx = camRight[0] * s * 0.42, rz = camRight[2] * s * 0.42;
    const green = tr.tone > 0.5 ? '#2f6b3a' : '#3a7d44';
    poly(ctx, proj, [
      [tr.x - rx, tr.base + s * 0.18, tr.z - rz],
      [tr.x + rx, tr.base + s * 0.18, tr.z + rz],
      [tr.x, tr.base + s, tr.z],
    ], shade(green, 0.9 + tr.tone * 0.25));
    poly(ctx, proj, [
      [tr.x - rx * 0.7, tr.base + s * 0.52, tr.z - rz * 0.7],
      [tr.x + rx * 0.7, tr.base + s * 0.52, tr.z + rz * 0.7],
      [tr.x, tr.base + s * 1.28, tr.z],
    ], shade(green, 1.05 + tr.tone * 0.2));
  }
}

export function drawClouds(ctx, proj, clouds, t) {
  const cam = proj.camPos;
  const sorted = [...clouds].sort((a, b) =>
    Math.hypot(b.x - cam[0], b.z - cam[2]) - Math.hypot(a.x - cam[0], a.z - cam[2]));
  for (const cloud of sorted) {
    const drift = (t * 7 + cloud.seed * 13) % 900 - 450;
    const cx = cloud.x + drift;
    const centre = proj.project([cx, cloud.y, cloud.z]);
    if (!centre || centre[2] > 9000 || centre[2] < 420) continue;
    const rng = makeRng(Math.floor(cloud.seed * 1000) + 5);
    for (let i = 0; i < cloud.puffs; i++) {
      const ox = (rng() - 0.5) * cloud.scale * 1.5;
      const oy = (rng() - 0.5) * cloud.scale * 0.32;
      const r = cloud.scale * (0.34 + rng() * 0.3);
      const p = proj.project([cx + ox, cloud.y + oy, cloud.z + (rng() - 0.5) * 60]);
      if (!p) continue;
      const sr = r / p[2] * proj.focal;
      const grad = ctx.createRadialGradient(p[0], p[1] - sr * 0.25, sr * 0.1, p[0], p[1], sr);
      grad.addColorStop(0, 'rgba(255,255,255,0.82)');
      grad.addColorStop(0.7, 'rgba(244,249,253,0.42)');
      grad.addColorStop(1, 'rgba(240,247,252,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(p[0], p[1], sr, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// --- rings ----------------------------------------------------------------
export function drawRings(ctx, proj, course, nextIndex, t) {
  const cam = proj.camPos;
  const order = course.map((ring, i) => [Math.hypot(ring.x - cam[0], ring.y - cam[1], ring.z - cam[2]), i]);
  order.sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    const ring = course[i];
    const state = i < nextIndex ? 'done' : i === nextIndex ? 'next' : 'ahead';
    drawRing(ctx, proj, ring, state, t);
  }
}

function drawRing(ctx, proj, ring, state, t) {
  const f = [ring.fx, ring.fy, ring.fz];
  let u = norm(cross(f, [0, 1, 0]));
  if (Math.hypot(u[0], u[1], u[2]) < 0.1) u = [1, 0, 0];
  const v = cross(u, f);
  const colour = state === 'next' ? COLOURS.ringNext : state === 'done' ? COLOURS.ringDone : COLOURS.ringAhead;
  const pulse = state === 'next' ? 1 + Math.sin(t * 4.2) * 0.035 : 1;
  const R = ring.radius * pulse;
  const pts = [];
  const SEG = 36;
  for (let i = 0; i <= SEG; i++) {
    const a = i / SEG * Math.PI * 2;
    pts.push([
      ring.x + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * R,
      ring.y + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * R,
      ring.z + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * R,
    ]);
  }
  const centre = proj.project([ring.x, ring.y, ring.z]);
  if (!centre) return;
  // Beacon pillar so the target ring reads from across the island.
  if (state === 'next') {
    poly(ctx, proj, [
      [ring.x - 3.5, ring.y - R, ring.z], [ring.x + 3.5, ring.y - R, ring.z],
      [ring.x + 3.5, ring.y + 260, ring.z], [ring.x - 3.5, ring.y + 260, ring.z],
    ], 'rgba(255,201,60,0.13)');
    const disc = pts.slice(0, SEG);
    poly(ctx, proj, disc, 'rgba(255,201,60,0.10)');
  }
  const width = Math.max(2, 2600 / centre[2]) * (state === 'next' ? 1.5 : 1);
  for (const [wMul, alpha] of [[3.1, 0.16], [1.7, 0.35], [1, state === 'done' ? 0.55 : 0.95]]) {
    ctx.beginPath();
    let pen = false;
    for (const p of pts) {
      const s = proj.project(p);
      if (!s) { pen = false; continue; }
      if (!pen) { ctx.moveTo(s[0], s[1]); pen = true; } else ctx.lineTo(s[0], s[1]);
    }
    ctx.strokeStyle = colour;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width * wMul;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Number badge at the top of the ring.
  const top = proj.project([ring.x + v[0] * R, ring.y + v[1] * R, ring.z + v[2] * R]);
  if (top && centre[2] < 2600) {
    const r = Math.max(9, 5200 / centre[2]);
    ctx.fillStyle = 'rgba(8,24,40,0.82)';
    ctx.beginPath(); ctx.arc(top[0], top[1], r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = colour; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.round(r * 1.05)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(ring.index + 1), top[0], top[1] + 1);
  }
}

// --- the plane ------------------------------------------------------------
// Low-wing prop plane built from tapered boxes and an octagonal fuselage,
// transformed by yaw/pitch/bank. Local axes: x right, y up, nose toward -z.
function planeTransform(f) {
  const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw);
  const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
  const cb = Math.cos(f.bank), sb = Math.sin(f.bank);
  // Right, up, back basis in world space (bank rolls right/up together).
  const fwd = [sy * cp, sp, -cy * cp];
  let right = [cy, 0, sy];
  let up = cross(right, fwd);
  right = norm(right); up = norm(up);
  const r2 = right.map((v, i) => v * cb + up[i] * sb);
  const u2 = up.map((v, i) => up[i] * cb - right[i] * sb);
  return (p) => [
    f.x + r2[0] * p[0] + u2[0] * p[1] - fwd[0] * p[2],
    f.y + r2[1] * p[0] + u2[1] * p[1] - fwd[1] * p[2],
    f.z + r2[2] * p[0] + u2[2] * p[1] - fwd[2] * p[2],
  ];
}

export function drawPlane(ctx, proj, f, t) {
  const T = planeTransform(f);
  const faces = [];
  const add = (pts, colour) => {
    const world = pts.map(T);
    const c = world.reduce((s, p) => [s[0] + p[0] / world.length, s[1] + p[1] / world.length, s[2] + p[2] / world.length], [0, 0, 0]);
    const cam = proj.camPos;
    faces.push({ pts: world, colour, depth: Math.hypot(c[0] - cam[0], c[1] - cam[1], c[2] - cam[2]) });
  };
  const WHITE = '#f4f6f8', RED = '#d63a2f', DARK = '#2b3440', GLASS = '#7fd4f2';

  // Fuselage: octagon stations from spinner to tail cone.
  const stations = [
    { z: -6.4, r: 0.55, y: 0.1 }, { z: -5.2, r: 1.25, y: 0.1 },
    { z: -2.6, r: 1.55, y: 0.25 }, { z: 0.6, r: 1.6, y: 0.3 },
    { z: 3.4, r: 1.25, y: 0.45 }, { z: 5.8, r: 0.72, y: 0.75 },
    { z: 7.4, r: 0.3, y: 0.95 },
  ];
  const ringPts = stations.map((s) => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + Math.PI / 8;
      pts.push([Math.cos(a) * s.r, s.y + Math.sin(a) * s.r * 0.92, s.z]);
    }
    return pts;
  });
  for (let s = 0; s < stations.length - 1; s++) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const belly = i >= 4 && i <= 6;
      add([ringPts[s][i], ringPts[s][j], ringPts[s + 1][j], ringPts[s + 1][i]], belly ? RED : WHITE);
    }
  }
  // Canopy bubble.
  add([[-0.95, 1.15, -2.4], [0.95, 1.15, -2.4], [0.8, 2.05, -0.4], [-0.8, 2.05, -0.4]], GLASS);
  add([[-0.8, 2.05, -0.4], [0.8, 2.05, -0.4], [0.55, 1.5, 1.7], [-0.55, 1.5, 1.7]], GLASS);
  add([[-0.95, 1.15, -2.4], [-0.8, 2.05, -0.4], [-0.55, 1.5, 1.7], [-0.9, 1.1, 1.6]], GLASS);
  add([[0.95, 1.15, -2.4], [0.9, 1.1, 1.6], [0.55, 1.5, 1.7], [0.8, 2.05, -0.4]], GLASS);

  // Wings with dihedral and red tips; tailplane and fin to match.
  const wing = (side) => {
    const tipX = 11.4 * side, tipY = 0.55;
    add([[0.8 * side, -0.55, -1.9], [tipX, tipY, -1.1], [tipX, tipY, 1.15], [0.8 * side, -0.55, 1.7]], WHITE);
    add([[0.8 * side, -0.95, -1.9], [0.8 * side, -0.95, 1.7], [tipX, tipY - 0.34, 1.15], [tipX, tipY - 0.34, -1.1]], RED);
    add([[8.6 * side, 0.28, -1.28], [tipX, tipY, -1.1], [tipX, tipY, 1.15], [8.6 * side, 0.28, 1.34]], RED);
    add([[tipX, tipY, -1.1], [tipX, tipY - 0.34, -1.1], [tipX, tipY - 0.34, 1.15], [tipX, tipY, 1.15]], RED);
  };
  wing(1); wing(-1);
  add([[-4.1, 1.0, 6.1], [4.1, 1.0, 6.1], [4.1, 1.0, 7.7], [-4.1, 1.0, 7.7]], WHITE);
  add([[-4.1, 0.82, 6.1], [-4.1, 0.82, 7.7], [4.1, 0.82, 7.7], [4.1, 0.82, 6.1]], RED);
  add([[0, 1.0, 5.2], [0, 3.6, 6.6], [0, 3.6, 7.8], [0, 1.0, 7.8]], RED);
  // Wheel pants.
  for (const side of [-1, 1]) {
    add([[2.6 * side - 0.4, -2.5, -0.9], [2.6 * side + 0.4, -2.5, -0.9],
      [2.6 * side + 0.4, -1.5, 0.7], [2.6 * side - 0.4, -1.5, 0.7]], DARK);
  }

  // Propeller first, so the fuselage occludes the disc centre the way a
  // chase camera really sees it: a translucent halo around the nose.
  drawPropeller(ctx, proj, T, f, RED);

  faces.sort((a, b) => b.depth - a.depth);
  for (const face of faces) {
    poly(ctx, proj, face.pts, shade(face.colour, faceShade(face.pts)));
  }

  // Nav lights: red left, green right, white strobe blinking on the tail.
  const lights = [
    { p: [-11.4, 0.55, 0], c: '#ff4444' },
    { p: [11.4, 0.55, 0], c: '#44ff88' },
  ];
  if (Math.sin(t * 6) > 0.86) lights.push({ p: [0, 3.6, 7.8], c: '#ffffff' });
  for (const light of lights) {
    const s = proj.project(T(light.p));
    if (!s) continue;
    ctx.fillStyle = light.c;
    ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.arc(s[0], s[1], 7, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(s[0], s[1], 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

// Translucent prop disc + two blurred blades at the nose, spinning with RPM.
function drawPropeller(ctx, proj, T, f, spinnerColour) {
  const nose = proj.project(T([0, 0.1, -6.7]));
  if (!nose) return;
  const r = 3.1 / nose[2] * proj.focal;
  ctx.fillStyle = 'rgba(30,38,48,0.13)';
  ctx.beginPath(); ctx.arc(nose[0], nose[1], r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,38,48,0.35)';
  ctx.lineWidth = Math.max(1.5, r * 0.09);
  for (let i = 0; i < 2; i++) {
    const a = f.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(nose[0] - Math.cos(a) * r, nose[1] - Math.sin(a) * r);
    ctx.lineTo(nose[0] + Math.cos(a) * r, nose[1] + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = spinnerColour;
  ctx.beginPath(); ctx.arc(nose[0], nose[1], Math.max(2, r * 0.16), 0, Math.PI * 2); ctx.fill();
}
