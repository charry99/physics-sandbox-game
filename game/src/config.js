// World constants and the material table. One place to tune how the sandbox
// feels: gravity, solver effort, and what each material is made of.

// Pixels per second squared. Tuned so a crate dropped across the screen
// lands with weight but still reads clearly.
export const GRAVITY = 1500;

export const STEP = 1 / 60; // fixed simulation step, seconds
export const SUBSTEPS = 4; // physics substeps per frame step
export const ITERATIONS = 8; // impulse iterations per substep

export const SLOP = 0.6; // penetration allowed before correction pushes back
export const BAUMGARTE = 0.22; // fraction of penetration fixed per step
export const MAX_CORRECTION = 260; // cap on positional bias velocity, px/s

export const SLEEP_LINEAR = 9; // px/s below which a body may sleep
export const SLEEP_ANGULAR = 0.14; // rad/s below which a body may sleep
export const SLEEP_TIME = 0.55; // seconds of stillness before sleeping

export const MAX_BODIES = 420; // hard cap so a spammy player cannot melt the tab

// density: mass per 1000 px^2 of area. friction/restitution are surface values;
// a contact mixes the two bodies' values (friction: geometric mean,
// restitution: max).
export const MATERIALS = {
  wood: {
    name: 'Wood',
    density: 0.55,
    friction: 0.62,
    restitution: 0.18,
    base: '#b57e42',
    dark: '#7c5226',
    light: '#d9a55f',
  },
  steel: {
    name: 'Steel',
    density: 2.4,
    friction: 0.34,
    restitution: 0.08,
    base: '#93a7bd',
    dark: '#5d7189',
    light: '#c3d2e2',
  },
  rubber: {
    name: 'Rubber',
    density: 0.8,
    friction: 0.95,
    restitution: 0.72,
    base: '#454b58',
    dark: '#2b2f38',
    light: '#6a7284',
  },
  foam: {
    name: 'Foam',
    density: 0.12,
    friction: 0.5,
    restitution: 0.42,
    base: '#ff9d8a',
    dark: '#d96a55',
    light: '#ffc4b3',
  },
  ice: {
    name: 'Ice',
    density: 0.45,
    friction: 0.05,
    restitution: 0.22,
    base: '#bfe9f4',
    dark: '#7fb8cc',
    light: '#e8f8fd',
  },
  gold: {
    name: 'Gold',
    density: 3.2,
    friction: 0.4,
    restitution: 0.12,
    base: '#f2c94c',
    dark: '#b98a1e',
    light: '#ffe08a',
  },
};

export const MATERIAL_ORDER = ['wood', 'steel', 'rubber', 'foam', 'ice'];

// Part kinds the player can spawn, with the sizes a plain click makes.
export const PARTS = {
  box: { label: 'Box', w: 56, h: 56 },
  plank: { label: 'Plank', w: 150, h: 22 },
  ball: { label: 'Ball', r: 26 },
  wheel: { label: 'Wheel', r: 30 },
  rocket: { label: 'Rocket', w: 24, h: 64 },
  bomb: { label: 'Bomb', r: 24 },
};
