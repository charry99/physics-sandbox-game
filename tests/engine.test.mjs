// Headless engine checks: vehicle drives the right way, pins hold,
// towers stand, bombs explode. Run: node tests/engine.test.mjs
import { createWorld, setWorldSize, stepWorld, spawnBox, spawnPlank, spawnWheel, spawnRocket, spawnBall, spawnBomb, pinBodies, explode } from '../game/src/world.js';
import { toWorld } from '../game/src/bodies.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

function buildVehicle(world, x, y, angle = 0) {
  const chassis = spawnPlank(world, x, y, 190, 24, 'steel');
  chassis.angle = angle;
  for (const lx of [-64, 64]) {
    const p = toWorld(chassis, { x: lx, y: 36 });
    const wheel = spawnWheel(world, p.x, p.y, 30, 'rubber');
    pinBodies(world, chassis, wheel, p);
  }
  const rocketPos = toWorld(chassis, { x: -112, y: 0 });
  const rocket = spawnRocket(world, rocketPos.x, rocketPos.y, 'steel');
  rocket.angle = angle + Math.PI / 2;
  pinBodies(world, chassis, rocket, toWorld(chassis, { x: -96, y: 0 }));
  return chassis;
}

// 1. Vehicle on flat ground drives right under drive=1, left under drive=-1.
{
  const world = createWorld(1280, 630);
  setWorldSize(world, 1280, 630);
  const chassis = buildVehicle(world, 300, world.floorY - 70);
  const startX = chassis.pos.x;
  for (let i = 0; i < 90; i++) stepWorld(world, { drive: 1, fireRockets: false });
  check('drive=1 moves vehicle right', chassis.pos.x > startX + 60, `moved ${(chassis.pos.x - startX).toFixed(0)}px in 1.5s`);
  check('vehicle stays upright', Math.abs(chassis.angle) < 0.35, `angle ${chassis.angle.toFixed(2)}`);
  const midX = chassis.pos.x;
  for (let i = 0; i < 150; i++) stepWorld(world, { drive: -1, fireRockets: false });
  check('drive=-1 moves vehicle left', chassis.pos.x < midX - 80, `moved ${(chassis.pos.x - midX).toFixed(0)}px`);
}

// 2. Vehicle on a ramp, no input: should not explode apart.
{
  const world = createWorld(1280, 630);
  setWorldSize(world, 1280, 630);
  const rampAngle = -0.32;
  const rampX = 666;
  const rampY = world.floorY - 96;
  spawnBox(world, rampX + 118, world.floorY - 28, 56, 56, 'wood');
  spawnBox(world, rampX + 118, world.floorY - 86, 56, 56, 'wood');
  spawnPlank(world, rampX, rampY, 320, 20, 'wood', rampAngle);
  const chassis = buildVehicle(world, rampX - 30 * Math.cos(rampAngle), rampY - 10 - 30 * Math.sin(rampAngle) - 62, rampAngle);
  let maxSpeed = 0;
  for (let i = 0; i < 60; i++) {
    stepWorld(world, { drive: 0, fireRockets: false });
    for (const b of world.bodies) maxSpeed = Math.max(maxSpeed, Math.hypot(b.vel.x, b.vel.y));
  }
  check('ramp vehicle settles without exploding', maxSpeed < 900, `max speed seen ${maxSpeed.toFixed(0)}px/s`);
  check('ramp vehicle still near ramp', Math.abs(chassis.pos.x - rampX) < 260, `chassis x ${chassis.pos.x.toFixed(0)} vs ramp ${rampX}`);
}

// 3. A stacked tower stands still (sleep works, no jitter explosion).
{
  const world = createWorld(1280, 630);
  setWorldSize(world, 1280, 630);
  const top = spawnBox(world, 640, world.floorY - 28 - 5 * 56, 54, 54, 'wood');
  for (let r = 0; r < 5; r++) spawnBox(world, 640, world.floorY - 28 - r * 56, 54, 54, 'wood');
  for (let i = 0; i < 240; i++) stepWorld(world, { drive: 0, fireRockets: false });
  check('tower stands', Math.abs(top.pos.x - 640) < 12 && top.pos.y < world.floorY - 250, `top at (${top.pos.x.toFixed(0)}, ${top.pos.y.toFixed(0)})`);
}

// 4. Explosion throws nearby bodies and chains bombs.
{
  const world = createWorld(1280, 630);
  setWorldSize(world, 1280, 630);
  const ball = spawnBall(world, 500, world.floorY - 30, 26, 'wood');
  const bomb = spawnBomb(world, 560, world.floorY - 24);
  for (let i = 0; i < 30; i++) stepWorld(world, { drive: 0, fireRockets: false });
  const before = { x: ball.pos.x, y: ball.pos.y };
  explode(world, 560, world.floorY - 24, 260, 950);
  for (let i = 0; i < 20; i++) stepWorld(world, { drive: 0, fireRockets: false });
  const moved = Math.hypot(ball.pos.x - before.x, ball.pos.y - before.y);
  check('explosion moves nearby ball', moved > 40, `moved ${moved.toFixed(0)}px`);
  check('bomb consumed', !world.bodies.includes(bomb));
}

// 5. Determinism: same setup twice -> identical positions.
{
  const run = () => {
    const world = createWorld(1280, 630);
    setWorldSize(world, 1280, 630);
    spawnBox(world, 300, world.floorY - 28, 56, 56, 'wood');
    spawnBall(world, 340, world.floorY - 160, 28, 'steel');
    for (let i = 0; i < 120; i++) stepWorld(world, { drive: 0, fireRockets: false });
    return world.bodies.map((b) => `${b.pos.x.toFixed(3)},${b.pos.y.toFixed(3)},${b.angle.toFixed(3)}`).join('|');
  };
  check('simulation is deterministic', run() === run());
}

console.log(failures === 0 ? '\nAll engine checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
