// Flight model: deliberately arcade, but with the pieces that make flying
// feel like flying — banked turns, energy traded between speed and height,
// a gentle stall, and a runway you can actually touch down on.

import { PLANE } from './config.js';
import { heightAt, RUNWAY } from './world.js';

export function newFlight() {
  return {
    x: RUNWAY.x, y: PLANE.startAltitude, z: RUNWAY.z + 780,
    yaw: 0,                // heading north, toward the runway and ring 1
    pitch: 0.02, bank: 0,
    speed: 74, throttle: 0.62,
    grounded: false, crashed: false, crashReason: '',
    propAngle: 0,
  };
}

// Forward unit vector from yaw/pitch. Yaw 0 = north (-z), growing clockwise
// seen from above, so heading degrees on the HUD are just yaw in degrees.
export function forwardOf(f) {
  const cp = Math.cos(f.pitch);
  return [Math.sin(f.yaw) * cp, Math.sin(f.pitch), -Math.cos(f.yaw) * cp];
}

export function headingDeg(f) {
  return ((f.yaw * 180 / Math.PI) % 360 + 360) % 360;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const approach = (v, target, rate, dt) =>
  v + clamp(target - v, -rate * dt, rate * dt);

// input: { pitch: -1..1 (up positive), roll: -1..1 (right positive),
//          throttleUp, throttleDown } booleans for the throttle keys.
export function stepFlight(f, input, dt) {
  if (f.crashed) return;
  if (input.throttleUp) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) f.throttle = clamp(f.throttle - dt * 0.7, 0, 1);

  // Roll commands a bank angle; releasing the key eases back toward level,
  // which is what makes the plane feel stable instead of twitchy.
  const targetBank = input.roll * PLANE.maxBank;
  f.bank = approach(f.bank, targetBank, PLANE.rollRate, dt);

  const stalled = !f.grounded && f.speed < PLANE.stallSpeed;
  const pitchCmd = input.pitch * PLANE.maxPitch * (stalled ? 0.35 : 1);
  f.pitch = approach(f.pitch, pitchCmd + (stalled ? -0.34 : 0), PLANE.pitchRate, dt);
  f.stalled = stalled;

  // Banked turn: yaw rate grows with tan(bank) and shrinks with speed.
  if (!f.grounded) {
    f.yaw += Math.tan(f.bank) * 9.81 / Math.max(30, f.speed) * dt * 2.1;
  } else {
    f.yaw += input.roll * 0.5 * dt; // nose-wheel steering on the strip
  }

  // Energy: throttle sets the cruise speed, climbing bleeds it, diving gains.
  const cruise = PLANE.minSpeed + f.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  f.speed = approach(f.speed, cruise, 16, dt);
  if (!f.grounded) f.speed = clamp(f.speed - Math.sin(f.pitch) * 21 * dt, 16, 155);

  const [fx, fy, fz] = forwardOf(f);
  f.x += fx * f.speed * dt;
  f.z += fz * f.speed * dt;
  f.y += (f.grounded ? 0 : fy * f.speed) * dt;
  f.y = Math.min(f.y, 1500); // soft ceiling; the island is the game
  f.propAngle += dt * (14 + f.throttle * 46);

  // Ground contact: a gentle, roughly-aligned touchdown on the runway rolls;
  // anything else that meets terrain or sea is a crash.
  const ground = heightAt(f.x, f.z);
  const onRunway =
    Math.abs(f.x - RUNWAY.x) < RUNWAY.width / 2 + 6 &&
    Math.abs(f.z - RUNWAY.z) < RUNWAY.length / 2;
  if (f.y <= ground + 3.2) {
    const gentle = fy * f.speed > -9 && Math.abs(f.bank) < 0.35;
    if (onRunway && gentle && ground > 2) {
      f.y = ground + 3.2;
      f.grounded = true;
      f.pitch = approach(f.pitch, 0, 2, dt);
      if (f.throttle > 0.72 && f.speed > 52) { f.grounded = false; f.y += 1.5; }
      if (f.throttle < 0.1) f.speed = approach(f.speed, 0, 22, dt);
    } else if (!f.grounded) {
      f.crashed = true;
      f.crashReason = ground <= 1 ? 'You ditched in the sea.' : 'You flew into the island.';
      f.y = Math.max(ground + 2, 2);
    }
  } else if (f.y > ground + 9) {
    f.grounded = false;
  }
}
