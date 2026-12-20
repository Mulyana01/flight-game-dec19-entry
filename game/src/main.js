// Ringrunner Skies — game loop and state.
// Title -> fly the twelve-ring course around the island -> finish or crash.
// Deterministic screenshot poses live behind ?shot=title|flight|ring|finish.

import { buildTerrain, buildTown, buildTrees, buildClouds, buildCourse } from './world.js';
import { newFlight, stepFlight, forwardOf } from './plane.js';
import {
  chaseCamera, orbitCamera, projector, drawSky, drawSea, drawTerrain,
  drawRunway, drawTown, drawTrees, drawClouds, drawRings, drawPlane,
} from './render.js';
import { drawHud, drawTitle, drawPause, drawEnd } from './hud.js';
import { ensureAudio, engineSound, ringChime, finishFanfare, crashThud, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const terrain = buildTerrain();
const town = buildTown();
const trees = buildTrees();
const clouds = buildClouds();
const course = buildCourse();

const game = {
  mode: 'title', // title | flying | paused | finish | crashed
  flight: newFlight(),
  ringsDone: 0,
  score: 0,
  time: 0,
  message: '',
  messageAge: 99,
  particles: [],
  prevRingSide: null,
  rating: '—',
  titleTime: 0,
};

function resetFlight() {
  game.flight = newFlight();
  game.ringsDone = 0;
  game.score = 0;
  game.time = 0;
  game.message = 'RING 1 AHEAD — GOOD LUCK, PILOT';
  game.messageAge = 0;
  game.particles = [];
  game.prevRingSide = null;
  game.rating = '—';
}

function startFlying() {
  ensureAudio();
  resetFlight();
  game.mode = 'flying';
  statusEl.textContent = 'Takeoff. Fly through ring 1.';
}

// --- input ------------------------------------------------------------------
const keys = new Set();
let mouseSteer = null; // {x, y} in -1..1 once the mouse has moved
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  ensureAudio();
  if (k === 'enter' && game.mode !== 'flying' && game.mode !== 'paused') { startFlying(); return; }
  if (k === 'r' && game.mode !== 'title') { startFlying(); return; }
  if (k === 'p') {
    if (game.mode === 'flying') game.mode = 'paused';
    else if (game.mode === 'paused') game.mode = 'flying';
    return;
  }
  if (k === 'm') { game.message = toggleMute() ? 'SOUND OFF' : 'SOUND ON'; game.messageAge = 0; return; }
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointermove', (e) => {
  mouseSteer = {
    x: (e.clientX / innerWidth) * 2 - 1,
    y: (e.clientY / innerHeight) * 2 - 1,
  };
});
canvas.addEventListener('pointerdown', () => {
  ensureAudio();
  if (game.mode === 'title' || game.mode === 'finish' || game.mode === 'crashed') startFlying();
});

function readInput() {
  let roll = 0, pitch = 0;
  if (keys.has('arrowleft') || keys.has('a')) roll -= 1;
  if (keys.has('arrowright') || keys.has('d')) roll += 1;
  if (keys.has('arrowup') || keys.has('w')) pitch += 1;
  if (keys.has('arrowdown') || keys.has('s')) pitch -= 1;
  if (roll === 0 && pitch === 0 && mouseSteer) {
    roll = Math.abs(mouseSteer.x) > 0.12 ? mouseSteer.x : 0;
    pitch = Math.abs(mouseSteer.y) > 0.12 ? -mouseSteer.y : 0;
  }
  return {
    roll, pitch,
    throttleUp: keys.has('shift'),
    throttleDown: keys.has('control'),
  };
}

// --- course logic -------------------------------------------------------------
function checkRing() {
  const ring = course[game.ringsDone];
  if (!ring) return;
  const f = game.flight;
  const dx = f.x - ring.x, dy = f.y - ring.y, dz = f.z - ring.z;
  const side = dx * ring.fx + dy * ring.fy + dz * ring.fz;
  if (game.prevRingSide !== null && game.prevRingSide < 0 && side >= 0) {
    const radial = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - side * side));
    if (radial <= ring.radius) {
      const centreBonus = Math.round(50 * Math.max(0, 1 - radial / ring.radius));
      game.score += 100 + centreBonus;
      game.ringsDone += 1;
      burst(ring.x, ring.y, ring.z, centreBonus > 32);
      ringChime(centreBonus > 32);
      if (game.ringsDone >= course.length) {
        finishCourse();
      } else {
        game.message = centreBonus > 32
          ? `DEAD CENTRE! +${100 + centreBonus}`
          : `RING ${game.ringsDone} CLEARED +${100 + centreBonus}`;
        game.messageAge = 0;
        statusEl.textContent = `Ring ${game.ringsDone} cleared. Next ring ${game.ringsDone + 1}.`;
      }
      game.prevRingSide = null;
      return;
    }
    game.message = 'MISSED THE RING — LOOP BACK';
    game.messageAge = 0;
  }
  game.prevRingSide = side;
}

function finishCourse() {
  const timeBonus = Math.max(0, Math.round(900 - game.time * 2.2));
  game.score += timeBonus;
  game.mode = 'finish';
  game.rating = game.time < 170 ? 'S — Ringrunner'
    : game.time < 220 ? 'A — Sky Ace'
    : game.time < 300 ? 'B — Island Pilot' : 'C — Sunday Flyer';
  game.message = '';
  finishFanfare();
  statusEl.textContent = `Course complete in ${game.time.toFixed(1)} seconds. Score ${game.score}.`;
  for (let i = 0; i < 130; i++) {
    game.particles.push({
      x: game.flight.x + (Math.random() - 0.5) * 90,
      y: game.flight.y + 26 + Math.random() * 40,
      z: game.flight.z + (Math.random() - 0.5) * 90,
      vx: (Math.random() - 0.5) * 14, vy: -4 - Math.random() * 7, vz: (Math.random() - 0.5) * 14,
      life: 3.4, maxLife: 3.4,
      colour: ['#ffc93c', '#37d5e8', '#59e39a', '#ff7a66', '#ffffff'][i % 5],
      size: 2.6,
    });
  }
}

function burst(x, y, z, golden) {
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 12 + Math.random() * 30;
    game.particles.push({
      x, y, z,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 + 4, vz: (Math.random() - 0.5) * sp,
      life: 1.15, maxLife: 1.15,
      colour: golden ? '#ffd95e' : '#7fe8ff',
      size: 2.2,
    });
  }
}

function stepParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= 9 * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

// --- rendering ------------------------------------------------------------------
let viewW = innerWidth, viewH = innerHeight;
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  viewW = innerWidth; viewH = innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

function nextRingScreen(proj) {
  const ring = course[game.ringsDone];
  if (!ring) return null;
  const f = game.flight;
  const dist = Math.hypot(ring.x - f.x, ring.y - f.y, ring.z - f.z);
  const s = proj.project([ring.x, ring.y, ring.z]);
  if (s) return { x: s[0], y: s[1], behind: false, dist };
  // Behind the camera: project the mirrored point so the arrow still aims.
  const cam = proj.camPos;
  const mirror = [cam[0] * 2 - ring.x, ring.y, cam[2] * 2 - ring.z];
  const m = proj.project(mirror);
  return { x: m ? m[0] : viewW / 2, y: viewH * 0.72, behind: true, dist };
}

function drawParticles(proj) {
  for (const p of game.particles) {
    const s = proj.project([p.x, p.y, p.z]);
    if (!s) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.colour;
    const r = Math.max(1, p.size * 60 / s[2]);
    ctx.beginPath(); ctx.arc(s[0], s[1], r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function render(t) {
  const f = game.flight;
  const cam = game.mode === 'title' && !shotMode ? orbitCamera(game.titleTime) : chaseCamera(f);
  const proj = projector(cam, viewW, viewH);
  proj.camPos = cam.pos;

  drawSky(ctx, proj, viewW, viewH, t);
  drawSea(ctx, proj, t);
  drawTerrain(ctx, proj, terrain, cam.pos);
  drawRunway(ctx, proj, t);
  drawTown(ctx, proj, town);
  drawTrees(ctx, proj, trees, cam.right);
  drawRings(ctx, proj, course, game.ringsDone, t);
  drawClouds(ctx, proj, clouds, t);
  if (game.mode !== 'title' || shotMode) drawPlane(ctx, proj, f, t);
  drawParticles(proj);

  const hudState = {
    flight: f,
    score: game.score,
    ringsDone: game.ringsDone,
    ringsTotal: course.length,
    time: game.time,
    message: game.message,
    messageAge: game.messageAge,
    course,
    nextRingScreen: game.mode === 'flying' ? nextRingScreen(proj) : null,
    mode: game.mode,
    rating: game.rating,
  };
  if (game.mode === 'title') drawTitle(ctx, viewW, viewH, t);
  else {
    drawHud(ctx, viewW, viewH, hudState);
    if (game.mode === 'paused') drawPause(ctx, viewW, viewH);
    if (game.mode === 'finish' || game.mode === 'crashed') drawEnd(ctx, viewW, viewH, hudState);
  }
}

// --- deterministic screenshot poses ----------------------------------------------
const shotMode = new URLSearchParams(location.search).get('shot');
function poseShot(name) {
  const f = game.flight;
  if (name === 'title' || name === 'flight') {
    // On the approach line to ring 1, runway below-left, town to the east.
    const ring = course[0];
    const back = name === 'title' ? 430 : 470;
    Object.assign(f, {
      x: ring.x - ring.fx * back, y: ring.y - ring.fy * back + 6, z: ring.z - ring.fz * back,
      yaw: Math.atan2(ring.fx, -ring.fz), pitch: Math.asin(ring.fy), bank: -0.15,
      speed: 84, throttle: 0.68,
    });
    if (name === 'title') game.mode = 'title';
  }
  if (name === 'flight') {
    game.mode = 'flying';
    game.time = 23.6;
    game.message = 'RING 1 AHEAD — GOOD LUCK, PILOT';
    game.messageAge = 0.6;
  } else if (name === 'ring') {
    const ring = course[5];
    Object.assign(f, {
      x: ring.x - ring.fx * 168, y: ring.y - ring.fy * 168, z: ring.z - ring.fz * 168,
      yaw: Math.atan2(ring.fx, -ring.fz), pitch: Math.asin(ring.fy), bank: 0.24,
      speed: 96, throttle: 0.78,
    });
    game.ringsDone = 5;
    game.score = 735;
    game.time = 118.4;
    game.mode = 'flying';
    game.message = 'RING 6 — THREAD IT';
    game.messageAge = 0.6;
  } else if (name === 'finish') {
    Object.assign(f, { x: -60, y: 285, z: 1430, yaw: 1.12, pitch: 0.02, bank: 0.28, speed: 78, throttle: 0.55 });
    game.ringsDone = course.length;
    game.score = 2145;
    game.time = 186.4;
    game.rating = 'S — Ringrunner';
    game.mode = 'finish';
    // Frozen confetti around the plane for the celebration frame.
    const rngState = { s: 12345 };
    const rnd = () => (rngState.s = (rngState.s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      game.particles.push({
        x: f.x + (rnd() - 0.5) * 150, y: f.y + rnd() * 70 - 8, z: f.z + (rnd() - 0.5) * 150,
        vx: 0, vy: 0, vz: 0, life: 3, maxLife: 3.4,
        colour: ['#ffc93c', '#37d5e8', '#59e39a', '#ff7a66', '#ffffff'][i % 5], size: 2.6,
      });
    }
  }
}

// --- main loop ----------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  game.messageAge += dt;
  if (game.mode === 'title') {
    game.titleTime += dt;
  } else if (game.mode === 'flying') {
    game.time += dt;
    stepFlight(game.flight, readInput(), dt);
    checkRing();
    if (game.flight.crashed && game.mode === 'flying') {
      game.mode = 'crashed';
      game.rating = game.ringsDone >= 9 ? 'B — So Close' : game.ringsDone >= 5 ? 'C — Island Pilot' : 'D — Insurance Claim';
      crashThud();
      statusEl.textContent = `Crashed. ${game.flight.crashReason} Score ${game.score}.`;
    }
  }
  stepParticles(dt);
  engineSound(game.flight.throttle, game.flight.speed, game.mode === 'flying');
  render(t);
  requestAnimationFrame(frame);
}

if (shotMode) {
  poseShot(shotMode);
  game.flight.propAngle = 0.7;
  render(8.25); // one frozen, deterministic frame
  addEventListener('resize', () => render(8.25));
} else {
  requestAnimationFrame(frame);
}
