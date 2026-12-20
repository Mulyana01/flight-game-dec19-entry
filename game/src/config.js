// Ringrunner Skies — shared tuning constants.
// One place for every number the flight model, renderer and HUD agree on,
// so a tweak here never leaves two files disagreeing about the world.

export const WORLD = {
  islandRadius: 2400,        // metres from centre to the shoreline falloff
  terrainExtent: 6200,       // heightfield is this wide (square, centred)
  terrainCells: 96,          // grid resolution of the heightfield
  seaLevel: 0,
  viewDistance: 3400,        // terrain quads farther than this are culled
  sunAzimuth: -0.65,         // radians; warm late-afternoon light
  sunElevation: 0.62,
};

export const PLANE = {
  startAltitude: 210,        // metres above sea level at spawn
  minSpeed: 26,              // m/s at idle throttle, still flying
  maxSpeed: 128,             // m/s flat out (~250 kt on the HUD)
  stallSpeed: 34,            // below this the nose drops on its own
  maxBank: 1.15,             // radians of roll either way
  maxPitch: 0.62,
  rollRate: 2.4,             // rad/s toward the commanded bank
  pitchRate: 1.15,
  chaseDistance: 34,         // camera metres behind the plane
  chaseHeight: 10.5,
};

export const COURSE = {
  ringRadius: 27,            // metres; generous, threading should feel good
  ringScore: 100,
  centreBonus: 50,           // extra for passing near the middle
};

export const COLOURS = {
  skyTop: '#2e6fb7',
  skyHorizon: '#cfe8f5',
  seaDeep: '#1668a0',
  seaShallow: '#2fa3c7',
  sand: '#e8d49a',
  grassLow: '#5da653',
  grassHigh: '#3e7d46',
  rock: '#7a7268',
  snow: '#f4f7fa',
  ringNext: '#ffc93c',
  ringAhead: '#37d5e8',
  ringDone: '#59e39a',
  hudInk: '#dff6ff',
  hudAccent: '#ffc93c',
  hudCyan: '#54e0ff',
  panel: 'rgba(8, 24, 40, 0.72)',
  panelEdge: 'rgba(120, 220, 255, 0.55)',
};
