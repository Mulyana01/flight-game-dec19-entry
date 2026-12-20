// The island: a deterministic heightfield with two mountain peaks, a coastal
// town, a runway on the south plain, pine forest, drifting clouds and the
// twelve-ring course that loops around it all. Everything is generated from
// one seed, so every load (and every screenshot) sees the same island.

import { WORLD, COURSE } from './config.js';

// Small fast seeded RNG (mulberry32) — the whole island hangs off this.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Value noise on an integer lattice, smoothstep-interpolated, fbm-stacked.
function lattice(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function smooth(t) { return t * t * (3 - 2 * t); }
function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = lattice(ix, iz), b = lattice(ix + 1, iz);
  const c = lattice(ix, iz + 1), d = lattice(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function fbm(x, z, octaves) {
  let sum = 0, amp = 0.55, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq) * amp;
    norm += amp; amp *= 0.5; freq *= 2.1;
  }
  return sum / norm;
}

// Landmarks the rest of the game cares about, in world metres (x east, z south).
export const RUNWAY = { x: -350, z: 1500, heading: 0, length: 460, width: 44 };
export const TOWN = { x: 620, z: 1250, radius: 330 };
const PEAKS = [
  { x: -520, z: -620, height: 560, radius: 1050 },
  { x: 780, z: -980, height: 430, radius: 820 },
  { x: 150, z: 250, height: 125, radius: 900 },
];

function flattenToward(h, x, z, cx, cz, radius, target) {
  const d = Math.hypot(x - cx, z - cz);
  if (d >= radius) return h;
  const t = smooth(1 - d / radius);
  return h + (target - h) * t;
}

// Ground height anywhere. Sea floor sits below zero; the island rises out of
// it with a radial falloff, fbm hills and three gaussian peaks, then the
// runway plain and the town shelf are ironed flat so buildings sit level.
export function heightAt(x, z) {
  const d = Math.hypot(x, z);
  const fall = Math.max(0, 1 - d / WORLD.islandRadius);
  let h = -26 + Math.pow(fall, 1.35) * 152;
  h += (fbm(x / 780 + 7.3, z / 780 - 2.1, 4) - 0.5) * 240 * Math.min(1, fall * 2.2);
  h += (fbm(x / 210 - 3.7, z / 210 + 5.9, 3) - 0.5) * 34 * Math.min(1, fall * 3);
  for (const p of PEAKS) {
    const pd = Math.hypot(x - p.x, z - p.z);
    h += p.height * Math.exp(-(pd * pd) / (p.radius * p.radius * 0.42));
  }
  h = flattenToward(h, x, z, RUNWAY.x, RUNWAY.z, 560, 14);
  h = flattenToward(h, x, z, TOWN.x, TOWN.z, 520, 16);
  return h;
}

// Pre-built terrain quads: corner heights sampled once, colour chosen from
// height and slope. The renderer just projects and depth-sorts these.
export function buildTerrain() {
  const cells = WORLD.terrainCells;
  const ext = WORLD.terrainExtent;
  const step = ext / cells;
  const heights = new Float32Array((cells + 1) * (cells + 1));
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      heights[j * (cells + 1) + i] = heightAt(-ext / 2 + i * step, -ext / 2 + j * step);
    }
  }
  const quads = [];
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const x0 = -ext / 2 + i * step, z0 = -ext / 2 + j * step;
      const h00 = heights[j * (cells + 1) + i];
      const h10 = heights[j * (cells + 1) + i + 1];
      const h01 = heights[(j + 1) * (cells + 1) + i];
      const h11 = heights[(j + 1) * (cells + 1) + i + 1];
      const mid = (h00 + h10 + h01 + h11) / 4;
      if (mid < -14) continue; // deep sea floor: the sea plane covers it
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      quads.push({
        pts: [
          [x0, h00, z0], [x0 + step, h10, z0],
          [x0 + step, h11, z0 + step], [x0, h01, z0 + step],
        ],
        cx: x0 + step / 2, cz: z0 + step / 2, mid, slope,
        tone: lattice(i * 3 + 11, j * 5 + 7), // per-quad variation, stable
      });
    }
  }
  return quads;
}

// Town: a few dozen flat-roofed blocks on the south-east shelf, taller near
// the middle, each with a roof colour and a window grid the renderer lights.
export function buildTown() {
  const rng = makeRng(20261220);
  const roofs = ['#b5523c', '#c96f4a', '#8a5a44', '#a03d34', '#cf8455'];
  const walls = ['#f2e3c8', '#e8d5b5', '#f7ecd9', '#e2cfae', '#efe0cd'];
  const buildings = [];
  for (let n = 0; n < 90 && buildings.length < 64; n++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * TOWN.radius;
    const x = TOWN.x + Math.cos(ang) * dist;
    const z = TOWN.z + Math.sin(ang) * dist * 0.78;
    const base = heightAt(x, z);
    if (base < 4) continue;
    const w = 26 + rng() * 34, d = 26 + rng() * 34;
    const tall = 1 - dist / TOWN.radius;
    const h = 16 + rng() * 30 + tall * tall * 95;
    buildings.push({
      x, z, base, w, d, h,
      wall: walls[(rng() * walls.length) | 0],
      roof: roofs[(rng() * roofs.length) | 0],
      seed: rng(),
    });
  }
  // One little lighthouse on the point west of town — a landmark to steer by.
  buildings.push({ x: 130, z: 1690, base: heightAt(130, 1690), w: 17, d: 17, h: 74, wall: '#f5f5f2', roof: '#c0392b', seed: 0.5, lighthouse: true });
  return buildings;
}

// Pines scattered over the grass band, kept clear of town and runway.
export function buildTrees() {
  const rng = makeRng(987123);
  const trees = [];
  for (let n = 0; n < 2600 && trees.length < 420; n++) {
    const x = (rng() - 0.5) * 4400;
    const z = (rng() - 0.5) * 4400;
    const h = heightAt(x, z);
    if (h < 9 || h > 265) continue;
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.radius + 90) continue;
    if (Math.abs(x - RUNWAY.x) < 190 && Math.abs(z - RUNWAY.z) < 420) continue;
    trees.push({ x, z, base: h, size: 13 + rng() * 15, tone: rng() });
  }
  return trees;
}

// Puffy low clouds: clusters of spheres the renderer draws as soft billboards.
export function buildClouds() {
  const rng = makeRng(4451);
  const clouds = [];
  for (let n = 0; n < 34; n++) {
    const ang = rng() * Math.PI * 2;
    const dist = 500 + rng() * 3300;
    clouds.push({
      x: Math.cos(ang) * dist,
      z: Math.sin(ang) * dist,
      y: 640 + rng() * 340,
      scale: 105 + rng() * 175,
      puffs: 4 + ((rng() * 4) | 0),
      seed: rng() * 100,
    });
  }
  return clouds;
}

// The course: twelve rings looping counter-clockwise around the island —
// out over the sea, along the cliffs, between the peaks, home over town.
// Each ring faces the previous one, so the line through them always reads.
export function buildCourse() {
  const spots = [
    [-380, 240, 720], [-1020, 275, 420], [-1540, 330, -160], [-1300, 440, -840],
    [-430, 565, -1190], [430, 525, -1090], [1190, 425, -770], [1570, 335, -70],
    [1340, 285, 630], [770, 255, 1070], [140, 230, 1250], [-170, 222, 1080],
  ];
  return spots.map(([x, y, z], i) => {
    const [px, py, pz] = spots[(i + spots.length - 1) % spots.length];
    const [nx, ny, nz] = spots[(i + 1) % spots.length];
    // Face along the course direction (prev -> next) for a clean approach.
    let fx = nx - px, fy = ny - py, fz = nz - pz;
    const len = Math.hypot(fx, fy, fz) || 1;
    fx /= len; fy /= len; fz /= len;
    return { x, y, z, fx, fy, fz, radius: COURSE.ringRadius, index: i };
  });
}
