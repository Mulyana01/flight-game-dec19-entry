// Cockpit HUD and screens: glowing glass panels over the chase view —
// altitude / speed / heading readouts, compass tape, artificial horizon,
// throttle bar, island minimap, and the title / pause / finish overlays.

import { COLOURS } from './config.js';
import { headingDeg } from './plane.js';
import { RUNWAY, TOWN } from './world.js';

const FONT = 'system-ui, "Segoe UI", sans-serif';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = COLOURS.panel;
  ctx.fill();
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function label(ctx, text, x, y, size, colour, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

// Main flight HUD. state: { flight, score, ringsDone, ringsTotal, time,
// message, messageAge, nextRingScreen: {x,y,behind,dist} | null }
export function drawHud(ctx, w, h, state) {
  const f = state.flight;
  const altFt = Math.max(0, Math.round(f.y * 3.28084));
  const spdKt = Math.round(f.speed * 1.94384);
  const hdg = Math.round(headingDeg(f)) % 360;

  // --- top-left: the three numbers every pilot scans ----------------------
  panel(ctx, 18, 18, 252, 118);
  const rows = [
    ['ALT', `${altFt.toLocaleString('en-US')} ft`, COLOURS.hudCyan],
    ['SPD', `${spdKt} kt`, COLOURS.hudCyan],
    ['HDG', `${String(hdg).padStart(3, '0')}°`, COLOURS.hudAccent],
  ];
  rows.forEach(([name, value, colour], i) => {
    const y = 44 + i * 36;
    label(ctx, name, 36, y, 15, 'rgba(190,230,250,0.75)');
    ctx.shadowColor = colour;
    ctx.shadowBlur = 9;
    label(ctx, value, 252, y, 27, colour, 'right', 750);
    ctx.shadowBlur = 0;
  });

  // --- top-centre: compass tape -------------------------------------------
  const tapeW = 380, tapeX = w / 2 - tapeW / 2;
  panel(ctx, tapeX, 18, tapeW, 46, 10);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(tapeX + 4, 22, tapeW - 8, 38, 8);
  ctx.clip();
  const pxPerDeg = 3.4;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  const firstTick = Math.ceil((hdg - 70) / 5) * 5;
  for (let abs = firstTick; abs <= hdg + 70; abs += 5) {
    const deg = ((abs % 360) + 360) % 360;
    const x = w / 2 + (abs - hdg) * pxPerDeg;
    if (deg % 45 === 0) {
      label(ctx, names[deg], x, 41, 19, deg === 0 ? COLOURS.hudAccent : COLOURS.hudInk, 'center', 750);
    } else if (deg % 30 === 0) {
      ctx.fillStyle = 'rgba(200,235,255,0.8)';
      ctx.fillRect(x - 1, 30, 2, 12);
      label(ctx, String(deg / 10), x, 53, 11, 'rgba(190,230,250,0.7)', 'center');
    } else {
      ctx.fillStyle = 'rgba(200,235,255,0.4)';
      ctx.fillRect(x - 0.5, 34, 1, 7);
    }
  }
  ctx.restore();
  ctx.fillStyle = COLOURS.hudAccent;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, 16); ctx.lineTo(w / 2 + 8, 16); ctx.lineTo(w / 2, 27);
  ctx.closePath(); ctx.fill();

  // --- top-right: rings, score, clock --------------------------------------
  panel(ctx, w - 270, 18, 252, 118);
  label(ctx, 'RINGS', w - 252, 44, 15, 'rgba(190,230,250,0.75)');
  ctx.shadowColor = COLOURS.hudAccent; ctx.shadowBlur = 9;
  label(ctx, `${state.ringsDone} / ${state.ringsTotal}`, w - 36, 44, 27, COLOURS.hudAccent, 'right', 750);
  ctx.shadowBlur = 0;
  label(ctx, 'SCORE', w - 252, 80, 15, 'rgba(190,230,250,0.75)');
  label(ctx, state.score.toLocaleString('en-US'), w - 36, 80, 25, COLOURS.hudInk, 'right', 750);
  label(ctx, 'TIME', w - 252, 114, 15, 'rgba(190,230,250,0.75)');
  label(ctx, fmtTime(state.time), w - 36, 114, 25, COLOURS.hudCyan, 'right', 750);

  // --- bottom-left: artificial horizon + throttle --------------------------
  const hx = 18, hy = h - 168, hs = 150;
  panel(ctx, hx, hy, hs, hs, 14);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(hx + 7, hy + 7, hs - 14, hs - 14, 10);
  ctx.clip();
  ctx.translate(hx + hs / 2, hy + hs / 2);
  ctx.rotate(-f.bank);
  const pitchPx = f.pitch * 95;
  ctx.fillStyle = '#3d7dc4';
  ctx.fillRect(-hs, -hs + pitchPx, hs * 2, hs);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(-hs, pitchPx, hs * 2, hs);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-hs, pitchPx); ctx.lineTo(hs, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.4;
  for (const deg of [-20, -10, 10, 20]) {
    const y = pitchPx - deg * 1.66;
    ctx.beginPath(); ctx.moveTo(-26, y); ctx.lineTo(26, y); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol over the horizon ball.
  ctx.strokeStyle = COLOURS.hudAccent;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  const cx = hx + hs / 2, cy = hy + hs / 2;
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy); ctx.lineTo(cx - 15, cy); ctx.lineTo(cx - 15, cy + 9);
  ctx.moveTo(cx + 44, cy); ctx.lineTo(cx + 15, cy); ctx.lineTo(cx + 15, cy + 9);
  ctx.stroke();
  ctx.fillStyle = COLOURS.hudAccent;
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();

  const tx = hx + hs + 14, th = hs;
  panel(ctx, tx, hy, 54, th, 12);
  label(ctx, 'THR', tx + 27, hy + 20, 13, 'rgba(190,230,250,0.8)', 'center');
  const barH = th - 62;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(tx + 17, hy + 34, 20, barH, 6); ctx.fill();
  const fillH = barH * f.throttle;
  const grad = ctx.createLinearGradient(0, hy + 34 + barH, 0, hy + 34);
  grad.addColorStop(0, '#37d5e8'); grad.addColorStop(0.75, '#ffc93c'); grad.addColorStop(1, '#ff7a45');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(tx + 17, hy + 34 + barH - fillH, 20, Math.max(4, fillH), 6);
  ctx.fill();
  label(ctx, `${Math.round(f.throttle * 100)}%`, tx + 27, hy + th - 14, 14, COLOURS.hudInk, 'center', 700);

  // --- bottom-right: minimap ------------------------------------------------
  drawMinimap(ctx, w - 188, h - 188, 170, state);

  // --- centre reticle + stall warning ---------------------------------------
  ctx.strokeStyle = 'rgba(220,246,255,0.75)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 30, h / 2); ctx.lineTo(w / 2 - 21, h / 2);
  ctx.moveTo(w / 2 + 21, h / 2); ctx.lineTo(w / 2 + 30, h / 2);
  ctx.moveTo(w / 2, h / 2 - 30); ctx.lineTo(w / 2, h / 2 - 21);
  ctx.stroke();
  if (f.stalled) {
    const blink = Math.sin(performance.now() / 130) > -0.2;
    if (blink) {
      panel(ctx, w / 2 - 92, h / 2 + 52, 184, 42, 9);
      ctx.shadowColor = '#ff5545'; ctx.shadowBlur = 12;
      label(ctx, '⚠ STALL', w / 2, h / 2 + 74, 24, '#ff6a55', 'center', 800);
      ctx.shadowBlur = 0;
    }
  }

  // --- next-ring pointer -----------------------------------------------------
  const nr = state.nextRingScreen;
  if (nr) {
    const margin = 86;
    const off = nr.behind || nr.x < margin || nr.x > w - margin || nr.y < margin || nr.y > h - margin;
    if (off) {
      let dx = nr.x - w / 2, dy = nr.y - h / 2;
      if (nr.behind) { dx = -dx; dy = Math.abs(dy) + 40; }
      const ang = Math.atan2(dy, dx);
      const px = w / 2 + Math.cos(ang) * (Math.min(w, h) / 2 - 105);
      const py = h / 2 + Math.sin(ang) * (Math.min(w, h) / 2 - 105);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = COLOURS.hudAccent;
      ctx.shadowColor = COLOURS.hudAccent; ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      label(ctx, `${Math.round(nr.dist)} m`, px, py + 30, 15, COLOURS.hudAccent, 'center', 700);
    } else {
      label(ctx, `${Math.round(nr.dist)} m`, nr.x, nr.y + 64, 16, COLOURS.hudAccent, 'center', 700);
    }
  }

  // --- transient message ------------------------------------------------------
  if (state.message && state.messageAge < 2.4) {
    const alpha = state.messageAge < 0.18 ? state.messageAge / 0.18
      : state.messageAge > 1.9 ? (2.4 - state.messageAge) / 0.5 : 1;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `800 34px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,32,52,0.75)';
    ctx.strokeText(state.message, w / 2, 128);
    ctx.shadowColor = COLOURS.hudAccent; ctx.shadowBlur = 16;
    label(ctx, state.message, w / 2, 128, 34, '#fff3cf', 'center', 800);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // Controls reminder, quiet in the corner.
  label(ctx, '←→↑↓ / WASD fly · Shift/Ctrl throttle · P pause · R restart',
    w / 2, h - 20, 14, 'rgba(230,246,255,0.62)', 'center', 500);
}

function drawMinimap(ctx, x, y, size, state) {
  panel(ctx, x, y, size, size, 14);
  const scale = size / 5600;
  const mx = (wx) => x + size / 2 + wx * scale;
  const mz = (wz) => y + size / 2 + wz * scale;
  // Island blob + sea.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 6, size - 12, size - 12, 10);
  ctx.clip();
  ctx.fillStyle = '#14507e';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#4c9455';
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = i / 40 * Math.PI * 2;
    const r = 2050 + Math.sin(a * 3 + 1.2) * 240 + Math.cos(a * 5) * 130;
    const px = mx(Math.cos(a) * r), py = mz(Math.sin(a) * r);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a7a68';
  ctx.beginPath(); ctx.arc(mx(-520), mz(-620), 15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx(780), mz(-980), 12, 0, Math.PI * 2); ctx.fill();
  // Town + runway.
  ctx.fillStyle = '#e8d5b5';
  ctx.beginPath(); ctx.arc(mx(TOWN.x), mz(TOWN.z), 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f2f4f6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mx(RUNWAY.x), mz(RUNWAY.z - RUNWAY.length / 2));
  ctx.lineTo(mx(RUNWAY.x), mz(RUNWAY.z + RUNWAY.length / 2));
  ctx.stroke();
  // Rings: done green, next gold and pulsing, ahead cyan.
  state.course.forEach((ring, i) => {
    const px = mx(ring.x), py = mz(ring.z);
    ctx.fillStyle = i < state.ringsDone ? COLOURS.ringDone
      : i === state.ringsDone ? COLOURS.ringNext : COLOURS.ringAhead;
    ctx.beginPath();
    ctx.arc(px, py, i === state.ringsDone ? 5.5 : 3.6, 0, Math.PI * 2);
    ctx.fill();
  });
  // Plane arrow.
  const f = state.flight;
  ctx.save();
  ctx.translate(mx(f.x), mz(f.z));
  ctx.rotate(f.yaw);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#123';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  label(ctx, 'N', x + size - 16, y + 16, 13, COLOURS.hudAccent, 'center', 800);
}

// --- screens ----------------------------------------------------------------
function dim(ctx, w, h, alpha = 0.42) {
  ctx.fillStyle = `rgba(6, 20, 36, ${alpha})`;
  ctx.fillRect(0, 0, w, h);
}

export function drawTitle(ctx, w, h, t) {
  dim(ctx, w, h, 0.34);
  const bob = Math.sin(t * 1.6) * 5;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  label(ctx, 'RINGRUNNER', w / 2, h * 0.24 + bob, 92, '#ffffff', 'center', 850);
  ctx.shadowColor = COLOURS.hudAccent;
  ctx.shadowBlur = 22;
  label(ctx, 'S K I E S', w / 2, h * 0.24 + 82 + bob, 64, COLOURS.hudAccent, 'center', 850);
  ctx.shadowBlur = 0;
  label(ctx, 'Thread all 12 glowing rings around the island — fast and clean.',
    w / 2, h * 0.24 + 148, 23, '#eaf7ff', 'center', 550);

  const bw = 620, bx = w / 2 - bw / 2, by = h * 0.56;
  panel(ctx, bx, by, bw, 168, 16);
  const lines = [
    ['← →  or  A / D', 'roll into banked turns'],
    ['↑ ↓  or  W / S', 'pitch up / down  (mouse steers too)'],
    ['Shift / Ctrl', 'throttle up / down'],
    ['P / R / M', 'pause / restart / mute'],
  ];
  lines.forEach(([keys, what], i) => {
    const y = by + 34 + i * 38;
    label(ctx, keys, bx + 34, y, 20, COLOURS.hudCyan, 'left', 700);
    label(ctx, what, bx + bw - 34, y, 19, '#eaf7ff', 'right', 500);
  });

  const pulse = 0.72 + Math.sin(t * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  label(ctx, 'Press ENTER or click to take off', w / 2, by + 222, 27, '#ffffff', 'center', 800);
  ctx.globalAlpha = 1;
}

export function drawPause(ctx, w, h) {
  dim(ctx, w, h, 0.5);
  label(ctx, 'PAUSED', w / 2, h / 2 - 26, 58, '#ffffff', 'center', 850);
  label(ctx, 'Press P to keep flying · R to restart', w / 2, h / 2 + 34, 22, '#dff2ff', 'center', 550);
}

export function drawEnd(ctx, w, h, state) {
  dim(ctx, w, h, 0.38);
  const won = state.mode === 'finish';
  ctx.shadowColor = won ? COLOURS.hudAccent : '#ff5545';
  ctx.shadowBlur = 20;
  label(ctx, won ? 'COURSE COMPLETE!' : 'CRASHED', w / 2, h * 0.3, 66,
    won ? COLOURS.hudAccent : '#ff7a66', 'center', 850);
  ctx.shadowBlur = 0;
  label(ctx, won ? 'Every ring threaded. The island salutes you, pilot.' : state.flight.crashReason,
    w / 2, h * 0.3 + 58, 23, '#eaf7ff', 'center', 550);

  const bw = 460, bx = w / 2 - bw / 2, by = h * 0.445;
  panel(ctx, bx, by, bw, 196, 16);
  const rows = [
    ['Rings', `${state.ringsDone} / ${state.ringsTotal}`],
    ['Flight time', fmtTime(state.time)],
    ['Score', state.score.toLocaleString('en-US')],
    ['Rating', state.rating],
  ];
  rows.forEach(([name, value], i) => {
    const y = by + 36 + i * 44;
    label(ctx, name, bx + 36, y, 20, 'rgba(190,230,250,0.8)');
    label(ctx, value, bx + bw - 36, y, 24, i === 3 ? COLOURS.hudAccent : '#ffffff', 'right', 750);
  });
  label(ctx, 'Press R or ENTER to fly again', w / 2, by + 252, 25, '#ffffff', 'center', 800);
}
