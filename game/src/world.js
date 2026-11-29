// The world: every body and pin, the fixed-step simulation loop, spawning,
// explosions, motors, rockets, bombs, and the three built-in challenges.

import { GRAVITY, ITERATIONS, MAX_BODIES, SLEEP_ANGULAR, SLEEP_LINEAR, SLEEP_TIME, STEP, SUBSTEPS } from './config.js';
import { boundRadius, makeBox, makeCircle, makeStaticBox, toLocal, wake } from './bodies.js';
import { collide } from './collide.js';
import { makePin, prepareContacts, preparePins, solveContacts, solvePins, storeWarm, wakeOnImpact } from './solver.js';

export function createWorld(width, height) {
  const world = {
    width,
    height,
    bodies: [],
    pins: [],
    bounds: [],
    warm: new Map(),
    events: [], // one-frame notices for the renderer: impacts, explosions, wins
    gravity: GRAVITY,
    gravityDir: 1, // 1 = down, -1 = up, 0 = off
    time: 0,
    challenge: null,
    nextChallengeCheck: 0,
  };
  setWorldSize(world, width, height);
  return world;
}

export function setWorldSize(world, width, height) {
  world.width = width;
  world.height = height;
  for (const b of world.bounds) removeBody(world, b, true);
  world.bounds = [];
  const t = 80; // wall thickness, mostly off-screen
  const floor = makeStaticBox(width / 2, height + t / 2 - 6, width + 2 * t, t);
  floor.part = 'floor';
  const left = makeStaticBox(-t / 2 + 2, height / 2, t, height * 3);
  const right = makeStaticBox(width + t / 2 - 2, height / 2, t, height * 3);
  world.bounds = [floor, left, right];
  for (const b of world.bounds) world.bodies.push(b);
  world.floorY = height - 6;
}

export function addBody(world, body) {
  if (world.bodies.length >= MAX_BODIES) {
    // Drop the oldest loose dynamic body to stay under the cap.
    const idx = world.bodies.findIndex((b) => !b.isStatic && !b.golden);
    if (idx >= 0) removeBody(world, world.bodies[idx]);
  }
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body, silent = false) {
  const idx = world.bodies.indexOf(body);
  if (idx >= 0) world.bodies.splice(idx, 1);
  world.pins = world.pins.filter((p) => p.a !== body && p.b !== body);
  if (!silent) world.events.push({ type: 'remove', x: body.pos.x, y: body.pos.y });
}

export function clearDynamic(world) {
  world.bodies = world.bodies.filter((b) => world.bounds.includes(b));
  world.pins = [];
  world.warm.clear();
}

export function pinBodies(world, a, b, worldAnchor) {
  const pin = makePin(a, b, worldAnchor);
  pin.anchorA = toLocal(a, worldAnchor);
  pin.anchorB = toLocal(b, worldAnchor);
  world.pins.push(pin);
  wake(a);
  wake(b);
  return pin;
}

export function bodyAt(world, x, y) {
  // Topmost dynamic body whose shape contains the point.
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (world.bounds.includes(b)) continue;
    if (b.kind === 'circle') {
      if (Math.hypot(x - b.pos.x, y - b.pos.y) <= b.r) return b;
    } else {
      const local = toLocal(b, { x, y });
      if (Math.abs(local.x) <= b.hw && Math.abs(local.y) <= b.hh) return b;
    }
  }
  return null;
}

// ---- Spawning ----------------------------------------------------------

export function spawnBox(world, x, y, w, h, material, angle = 0) {
  const body = makeBox(x, y, w, h, material, 'box');
  body.angle = angle;
  return addBody(world, body);
}

export function spawnPlank(world, x, y, w, h, material, angle = 0) {
  const body = makeBox(x, y, w, h, material, 'plank');
  body.angle = angle;
  return addBody(world, body);
}

export function spawnBall(world, x, y, r, material) {
  return addBody(world, makeCircle(x, y, r, material, 'ball'));
}

export function spawnWheel(world, x, y, r, material) {
  const body = makeCircle(x, y, r, material, 'wheel');
  body.motor = true;
  body.friction = Math.max(body.friction, 0.9);
  return addBody(world, body);
}

export function spawnRocket(world, x, y, material) {
  const body = makeBox(x, y, 24, 64, material, 'rocket');
  body.rocket = true;
  return addBody(world, body);
}

export function spawnBomb(world, x, y) {
  const body = makeCircle(x, y, 24, 'steel', 'bomb');
  body.bomb = true;
  body.fuse = 0;
  return addBody(world, body);
}

// ---- Explosions --------------------------------------------------------

export function explode(world, x, y, radius = 240, power = 950) {
  world.events.push({ type: 'explosion', x, y, radius });
  for (const b of world.bodies) {
    if (b.isStatic || b.frozen) continue;
    const dx = b.pos.x - x;
    const dy = b.pos.y - y;
    const dist = Math.hypot(dx, dy);
    const reach = radius + boundRadius(b);
    if (dist > reach) continue;
    wake(b);
    const falloff = Math.max(0, 1 - dist / reach);
    const nx = dist > 0.01 ? dx / dist : 0;
    const ny = dist > 0.01 ? dy / dist : -1;
    const kick = power * falloff;
    b.vel.x += nx * kick;
    b.vel.y += ny * kick - 160 * falloff; // a little lift reads as blast
    b.angVel += (Math.random() - 0.5) * 6 * falloff;
    if (b.bomb && b.fuse === 0) b.fuse = 0.15; // chain reaction
  }
}

// ---- Simulation --------------------------------------------------------

function integrateForces(world, dt, input) {
  const g = world.gravity * world.gravityDir;
  for (const b of world.bodies) {
    if (b.isStatic || b.frozen || b.asleep) continue;
    b.vel.y += g * dt;
    if (b.rocket && b.firing) {
      const thrust = 2700; // px/s^2 along local up
      b.vel.x += Math.sin(b.angle) * thrust * dt;
      b.vel.y += -Math.cos(b.angle) * thrust * dt;
    }
    if (b.motor && input.drive !== 0) {
      const target = input.drive * b.motorSpeed;
      const maxStep = 90 * dt; // angular acceleration cap, rad/s^2
      const delta = Math.max(-maxStep, Math.min(maxStep, target - b.angVel));
      b.angVel += delta;
    }
    // Gentle air drag keeps chaos fair without feeling like soup.
    b.vel.x *= 1 - 0.06 * dt;
    b.vel.y *= 1 - 0.02 * dt;
    b.angVel *= 1 - 0.12 * dt;
  }
}

function integratePositions(world, dt) {
  for (const b of world.bodies) {
    if (b.isStatic || b.frozen || b.asleep) continue;
    b.pos.x += b.vel.x * dt;
    b.pos.y += b.vel.y * dt;
    b.angle += b.angVel * dt;
  }
}

function broadphasePairs(world) {
  const pairs = [];
  const bodies = world.bodies;
  // Pinned partners never collide with each other: the pin already holds
  // them, and contact impulses would only fight the joint.
  const pinned = new Set();
  for (const pin of world.pins) {
    pinned.add(pin.a.id < pin.b.id ? `${pin.a.id}:${pin.b.id}` : `${pin.b.id}:${pin.a.id}`);
  }
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    const ra = boundRadius(a);
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (a.isStatic && b.isStatic) continue;
      if (a.asleep && b.asleep) continue;
      if (pinned.has(a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`)) continue;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const reach = ra + boundRadius(b);
      if (dx * dx + dy * dy <= reach * reach) pairs.push([a, b]);
    }
  }
  return pairs;
}

function updateSleep(world, dt) {
  for (const b of world.bodies) {
    if (b.isStatic || b.frozen) continue;
    const speed = Math.hypot(b.vel.x, b.vel.y);
    if (speed < SLEEP_LINEAR && Math.abs(b.angVel) < SLEEP_ANGULAR) {
      b.sleepTimer += dt;
      if (b.sleepTimer >= SLEEP_TIME) {
        b.asleep = true;
        b.vel.x = 0;
        b.vel.y = 0;
        b.angVel = 0;
      }
    } else {
      b.sleepTimer = 0;
      b.asleep = false;
    }
  }
}

function tickBombs(world, dt) {
  const lit = world.bodies.filter((b) => b.bomb && b.fuse > 0);
  for (const b of lit) {
    b.fuse -= dt;
    if (b.fuse <= 0) {
      const { x, y } = b.pos;
      removeBody(world, b, true);
      explode(world, x, y);
    }
  }
}

// One fixed step. input = {drive: -1|0|1, fireRockets: bool}
export function stepWorld(world, input = { drive: 0, fireRockets: false }) {
  world.events.length = 0;
  for (const b of world.bodies) {
    if (b.rocket) b.firing = input.fireRockets;
  }
  const dt = STEP / SUBSTEPS;
  for (let s = 0; s < SUBSTEPS; s++) {
    integrateForces(world, dt, input);
    const pairs = broadphasePairs(world);
    const manifolds = [];
    for (const [a, b] of pairs) {
      const m = collide(a, b);
      if (!m) continue;
      m.a = a;
      m.b = b;
      manifolds.push(m);
      const approach = -(b.vel.x - a.vel.x) * m.normal.x - (b.vel.y - a.vel.y) * m.normal.y;
      wakeOnImpact(a, b, approach);
    }
    const contacts = prepareContacts(manifolds, world.warm, dt);
    preparePins(world.pins, dt);
    solveContacts(contacts, ITERATIONS);
    solvePins(world.pins, ITERATIONS);
    integratePositions(world, dt);
    storeWarm(contacts, world.warm);
    if (s === SUBSTEPS - 1) {
      for (const c of contacts) {
        if (c.impact > 260) {
          world.events.push({
            type: 'impact',
            x: c.point.x,
            y: c.point.y,
            amount: Math.min(1, c.impact / 2600),
          });
        }
      }
    }
  }
  updateSleep(world, STEP);
  tickBombs(world, STEP);
  world.time += STEP;
  checkChallenge(world);
}

// ---- Challenges --------------------------------------------------------

export const CHALLENGES = {
  topple: {
    title: 'Topple the Tower',
    hint: 'Knock the golden crate off the tower and onto the ground.',
  },
  sink: {
    title: 'Sink the Ball',
    hint: 'Get any ball into the glowing bin and let it settle.',
  },
  launch: {
    title: 'Over the Wall',
    hint: 'Get any crate over the wall into the target zone.',
  },
};

export function loadChallenge(world, id) {
  clearDynamic(world);
  world.challenge = { id, won: false, startedAt: world.time, bodiesUsed: 0 };
  const W = world.width;
  const floorY = world.floorY;
  if (id === 'topple') {
    const x = W * 0.68;
    const s = 52;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        spawnBox(world, x + (col - 1) * (s + 2), floorY - s / 2 - row * (s + 2), s, s, row % 2 ? 'steel' : 'wood');
      }
    }
    const gold = spawnBox(world, x, floorY - s / 2 - 5 * (s + 2), s, s, 'gold');
    gold.golden = true;
    world.challenge.goldId = gold.id;
    // A ramp and a heavy ball to start the fun.
    const ramp = spawnPlank(world, W * 0.3, floorY - 90, 260, 20, 'wood', -0.32);
    ramp.frozen = false;
    spawnBall(world, W * 0.18, floorY - 220, 34, 'steel');
  } else if (id === 'sink') {
    const binX = W * 0.78;
    const wallH = 90;
    const left = makeStaticBox(binX - 70, floorY - wallH / 2, 14, wallH);
    const right = makeStaticBox(binX + 70, floorY - wallH / 2, 14, wallH);
    left.part = 'binwall';
    right.part = 'binwall';
    addBody(world, left);
    addBody(world, right);
    world.challenge.bin = { x: binX, halfW: 62, top: floorY - wallH };
    spawnBall(world, W * 0.2, floorY - 300, 26, 'rubber');
    spawnPlank(world, W * 0.42, floorY - 130, 240, 20, 'wood', 0.28);
  } else if (id === 'launch') {
    const wallX = W * 0.55;
    const wall = makeStaticBox(wallX, floorY - 110, 22, 220);
    wall.part = 'wall';
    addBody(world, wall);
    world.challenge.zone = { x0: wallX + 40, x1: W - 30 };
    spawnBox(world, W * 0.2, floorY - 28, 56, 56, 'wood');
    spawnPlank(world, W * 0.32, floorY - 70, 220, 20, 'wood', -0.4);
  }
  return world.challenge;
}

function checkChallenge(world) {
  const ch = world.challenge;
  if (!ch || ch.won) return;
  if (ch.id === 'topple') {
    const gold = world.bodies.find((b) => b.id === ch.goldId);
    if (gold && gold.pos.y + boundRadius(gold) >= world.floorY - 4 && Math.abs(gold.vel.y) < 260) {
      winChallenge(world);
    }
  } else if (ch.id === 'sink') {
    const bin = ch.bin;
    for (const b of world.bodies) {
      if (b.part !== 'ball' && b.part !== 'wheel') continue;
      if (Math.abs(b.pos.x - bin.x) < bin.halfW && b.pos.y > bin.top && b.pos.y < world.floorY
        && Math.hypot(b.vel.x, b.vel.y) < 130) {
        winChallenge(world);
        break;
      }
    }
  } else if (ch.id === 'launch') {
    const zone = ch.zone;
    for (const b of world.bodies) {
      if (b.part !== 'box' && b.part !== 'plank') continue;
      if (b.pos.x > zone.x0 && b.pos.x < zone.x1 && b.pos.y + boundRadius(b) >= world.floorY - 4) {
        winChallenge(world);
        break;
      }
    }
  }
}

function winChallenge(world) {
  world.challenge.won = true;
  world.challenge.wonAt = world.time;
  world.events.push({ type: 'win', x: world.width / 2, y: world.height * 0.3 });
}
