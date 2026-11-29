// Deterministic scenes for screenshots (?shot=build|collapse|flight|challenge).
// Each scene builds a setup, then main.js steps the world a fixed number of
// frames and renders once, so the capture catches the action mid-flight.

import { pinBodies, explode, loadChallenge, spawnBall, spawnBomb, spawnBox, spawnPlank, spawnRocket, spawnWheel } from './world.js';
import { toWorld } from './bodies.js';

// A little car: steel chassis, two motor wheels pinned underneath, a rocket
// bolted to the back (nose forward), and a crate riding on top. The chassis
// angle is set before pinning so every anchor agrees from the first step.
function buildVehicle(world, x, y, angle = 0) {
  const chassis = spawnPlank(world, x, y, 190, 24, 'steel');
  chassis.angle = angle;
  const wheelAt = (lx) => {
    const p = toWorld(chassis, { x: lx, y: 36 });
    const wheel = spawnWheel(world, p.x, p.y, 30, 'rubber');
    pinBodies(world, chassis, wheel, p);
    return wheel;
  };
  const wheelL = wheelAt(-64);
  const wheelR = wheelAt(64);
  const rocketPos = toWorld(chassis, { x: -112, y: 0 });
  const rocket = spawnRocket(world, rocketPos.x, rocketPos.y, 'steel');
  rocket.angle = angle + Math.PI / 2; // nose along +X of the chassis
  pinBodies(world, chassis, rocket, toWorld(chassis, { x: -96, y: 0 }));
  const cratePos = toWorld(chassis, { x: 34, y: -38 });
  const crate = spawnBox(world, cratePos.x, cratePos.y, 48, 48, 'wood');
  crate.angle = angle;
  return { chassis, wheelL, wheelR, rocket, crate };
}

function buildHouse(world, x, floorY) {
  // Two crate pillars, a plank roof, a chimney stack: a little built home.
  spawnBox(world, x - 90, floorY - 26, 52, 52, 'wood');
  spawnBox(world, x - 90, floorY - 80, 52, 52, 'wood');
  spawnBox(world, x + 90, floorY - 26, 52, 52, 'wood');
  spawnBox(world, x + 90, floorY - 80, 52, 52, 'wood');
  spawnPlank(world, x, floorY - 118, 250, 20, 'steel');
  spawnBox(world, x + 60, floorY - 154, 44, 44, 'foam');
  spawnBall(world, x, floorY - 30, 24, 'rubber');
}

export const SHOTS = {
  // Cover: a built scene in motion — house, vehicle climbing a ramp,
  // a steel ball in the air over a crate stack.
  build(world, rng) {
    const W = world.width;
    const floorY = world.floorY;
    buildHouse(world, W * 0.17, floorY);
    // Ramp rising to the right, propped on crates at its high end.
    const rampAngle = -0.32;
    const rampX = W * 0.52;
    const rampY = floorY - 96;
    spawnBox(world, rampX + 118, floorY - 28, 56, 56, 'wood');
    spawnBox(world, rampX + 118, floorY - 86, 56, 56, 'wood');
    spawnPlank(world, rampX, rampY, 320, 20, 'wood', rampAngle);
    // Vehicle sitting on the ramp surface, angled with it, driving up.
    const onRamp = {
      x: rampX - 30 * Math.cos(rampAngle),
      y: rampY - 10 - 30 * Math.sin(rampAngle) - 62,
    };
    buildVehicle(world, onRamp.x, onRamp.y, rampAngle);
    const ball = spawnBall(world, W * 0.78, floorY - 380, 30, 'steel');
    ball.vel.x = -420;
    ball.vel.y = 20;
    const lobbed = spawnBall(world, W * 0.3, floorY - 420, 24, 'rubber');
    lobbed.vel.x = 300;
    lobbed.vel.y = -60;
    spawnBox(world, W * 0.83, floorY - 28, 56, 56, 'wood');
    spawnBox(world, W * 0.83, floorY - 86, 56, 56, 'foam');
    spawnBox(world, W * 0.9, floorY - 28, 56, 56, 'steel');
    spawnBall(world, W * 0.38, floorY - 24, 22, 'rubber');
    return { steps: 34, input: { drive: 1, fireRockets: false } };
  },

  // A tower mid-collapse: heavy ball already smashing through the crates.
  collapse(world, rng) {
    const W = world.width;
    const floorY = world.floorY;
    const x = W * 0.6;
    const s = 54;
    // Three wide at the base, two wide above: tall and topple-prone.
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        spawnBox(world, x + (col - 1) * (s + 2), floorY - s / 2 - row * (s + 2), s, s, row % 2 ? 'steel' : 'wood');
      }
    }
    for (let row = 3; row < 6; row++) {
      for (let col = 0; col < 2; col++) {
        spawnBox(world, x + (col - 0.5) * (s + 2), floorY - s / 2 - row * (s + 2), s, s, row % 2 ? 'wood' : 'steel');
      }
    }
    spawnPlank(world, x, floorY - 6 * (s + 2) - 12, 190, 20, 'wood');
    const gold = spawnBox(world, x, floorY - 6 * (s + 2) - 48, 48, 48, 'gold');
    gold.golden = true;
    // Fast, heavy, aimed at the upper rows.
    const ball = spawnBall(world, W * 0.16, floorY - 300, 42, 'steel');
    ball.vel.x = 1060;
    ball.vel.y = -160;
    spawnBall(world, W * 0.28, floorY - 60, 22, 'rubber');
    spawnBomb(world, W * 0.86, floorY - 24);
    return { steps: 52, input: { drive: 0, fireRockets: false } };
  },

  // Vehicle airborne under rocket power, bomb going off behind it.
  flight(world, rng) {
    const W = world.width;
    const floorY = world.floorY;
    const rampAngle = -0.36;
    const rampX = W * 0.34;
    const rampY = floorY - 84;
    spawnBox(world, rampX + 124, floorY - 28, 56, 56, 'wood');
    spawnBox(world, rampX + 124, floorY - 86, 56, 56, 'wood');
    spawnPlank(world, rampX, rampY, 320, 20, 'wood', rampAngle);
    const v = buildVehicle(world, rampX - 46, rampY - 74, rampAngle);
    v.chassis.vel.x = 340;
    v.chassis.vel.y = -80;
    spawnBox(world, W * 0.72, floorY - 28, 56, 56, 'wood');
    spawnBox(world, W * 0.72, floorY - 86, 56, 56, 'wood');
    spawnBox(world, W * 0.79, floorY - 28, 56, 56, 'foam');
    spawnBall(world, W * 0.66, floorY - 30, 24, 'rubber');
    const bomb = spawnBomb(world, W * 0.12, floorY - 24);
    return {
      steps: 66,
      input: { drive: 1, fireRockets: true },
      atStep(step, w) {
        if (step === 46) explode(w, bomb.pos.x, bomb.pos.y, 270, 1050);
      },
    };
  },

  // The Topple the Tower challenge, ball already on its way.
  challenge(world, rng) {
    loadChallenge(world, 'topple');
    const ball = spawnBall(world, world.width * 0.3, world.floorY - 340, 30, 'steel');
    ball.vel.x = 660;
    ball.vel.y = -140;
    return { steps: 30, input: { drive: 0, fireRockets: false } };
  },
};

export function shotNames() {
  return Object.keys(SHOTS);
}
