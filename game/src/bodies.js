// Rigid bodies: what a part is, how heavy it is, and how it spins.
// A body is either a box (half extents hw/hh) or a circle (radius r).

import { MATERIALS } from './config.js';

let nextId = 1;

function baseBody(kind, materialId, x, y) {
  const material = MATERIALS[materialId] || MATERIALS.wood;
  return {
    id: nextId++,
    kind, // 'box' | 'circle'
    part: 'box', // gameplay flavour: box, plank, ball, wheel, rocket, bomb, wall
    material: materialId,
    pos: { x, y },
    vel: { x: 0, y: 0 },
    angle: 0,
    angVel: 0,
    force: { x: 0, y: 0 },
    torque: 0,
    mass: 1,
    invMass: 1,
    inertia: 1,
    invInertia: 1,
    friction: material.friction,
    restitution: material.restitution,
    density: material.density,
    asleep: false,
    sleepTimer: 0,
    frozen: false, // player-frozen: treated as static until unfrozen
    isStatic: false,
    // gameplay extras, set by the world when the part needs them
    motor: false, // wheel driven by A/D
    motorSpeed: 16, // rad/s the motor aims for
    rocket: false, // thrusts along its local up while firing
    firing: false,
    bomb: false,
    fuse: 0, // seconds until a lit bomb goes off; 0 = unlit
    golden: false, // challenge target crate
    hueShift: 0, // small per-body tint so stacks do not look cloned
  };
}

function finishMass(body, area, inertiaForMass) {
  if (body.isStatic || body.frozen) {
    body.invMass = 0;
    body.invInertia = 0;
    return body;
  }
  body.mass = Math.max(0.05, (area / 1000) * body.density);
  body.invMass = 1 / body.mass;
  body.inertia = Math.max(1, inertiaForMass(body.mass));
  body.invInertia = 1 / body.inertia;
  return body;
}

export function makeBox(x, y, w, h, materialId = 'wood', part = 'box') {
  const body = baseBody('box', materialId, x, y);
  body.part = part;
  body.hw = w / 2;
  body.hh = h / 2;
  body.w = w;
  body.h = h;
  return finishMass(body, w * h, (m) => (m * (w * w + h * h)) / 12);
}

export function makeCircle(x, y, r, materialId = 'wood', part = 'ball') {
  const body = baseBody('circle', materialId, x, y);
  body.part = part;
  body.r = r;
  return finishMass(body, Math.PI * r * r, (m) => 0.5 * m * r * r);
}

export function makeStaticBox(x, y, w, h) {
  const body = makeBox(x, y, w, h, 'steel', 'wall');
  body.isStatic = true;
  body.invMass = 0;
  body.invInertia = 0;
  body.friction = 0.7;
  body.restitution = 0.1;
  return body;
}

// Freeze/unfreeze keeps the original mass so unfreezing restores the part.
export function setFrozen(body, frozen) {
  if (body.isStatic) return;
  body.frozen = frozen;
  if (frozen) {
    body.invMass = 0;
    body.invInertia = 0;
    body.vel.x = 0;
    body.vel.y = 0;
    body.angVel = 0;
  } else {
    body.invMass = 1 / body.mass;
    body.invInertia = 1 / body.inertia;
    body.asleep = false;
    body.sleepTimer = 0;
  }
}

export function wake(body) {
  if (body.isStatic || body.frozen) return;
  body.asleep = false;
  body.sleepTimer = 0;
}

// World-space corners of a box body, in order.
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const { hw, hh, pos } = body;
  const local = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return local.map(([lx, ly]) => ({
    x: pos.x + lx * c - ly * s,
    y: pos.y + lx * s + ly * c,
  }));
}

// Local axes of a box body: u along its width, v along its height.
export function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return {
    u: { x: c, y: s },
    v: { x: -s, y: c },
  };
}

export function toLocal(body, point) {
  const dx = point.x - body.pos.x;
  const dy = point.y - body.pos.y;
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

export function toWorld(body, local) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return {
    x: body.pos.x + local.x * c - local.y * s,
    y: body.pos.y + local.x * s + local.y * c,
  };
}

// Broad-phase radius: the farthest point of the body from its centre.
export function boundRadius(body) {
  if (body.kind === 'circle') return body.r;
  return Math.hypot(body.hw, body.hh);
}
