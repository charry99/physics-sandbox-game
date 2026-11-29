// Boot and game loop: builds the toolbar, runs the fixed-step simulation,
// wires challenges and shot mode, and keeps the HUD honest (bodies, FPS).

import { MATERIAL_ORDER, MATERIALS, STEP } from './config.js';
import { makeRng } from './random.js';
import { createWorld, loadChallenge, setWorldSize, spawnBall, spawnBox, spawnPlank, clearDynamic, stepWorld, CHALLENGES } from './world.js';
import { createRenderer } from './render.js';
import { createInput, TOOLS } from './input.js';
import { SHOTS } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

const canvas = document.getElementById('game');
const stage = document.getElementById('stage');
const hintEl = document.getElementById('hint');
const statsEl = document.getElementById('stats');
const bannerEl = document.getElementById('banner');
const helpEl = document.getElementById('help');

const world = createWorld(960, 540);
const renderer = createRenderer(canvas);

let paused = false;
let slowMo = false;
let challengeId = '';

const input = createInput(canvas, world, {
  onChange() {},
  onPause: togglePause,
  onGravity: cycleGravity,
  onSlowMo: toggleSlowMo,
  onClear() {
    clearDynamic(world);
    if (challengeId) loadChallenge(world, challengeId);
    refreshBanner();
  },
  onTool(id) {
    setTool(id);
  },
});

function setTool(id) {
  input.setTool(id);
  for (const btn of document.querySelectorAll('[data-tool]')) {
    btn.classList.toggle('active', btn.dataset.tool === id);
  }
  const tool = TOOLS.find((t) => t.id === id);
  hintEl.textContent = tool ? `${tool.label}: ${tool.hint}` : '';
}

function togglePause() {
  paused = !paused;
  document.getElementById('btn-pause').classList.toggle('active', paused);
  document.getElementById('btn-pause').textContent = paused ? 'Resume' : 'Pause';
}

function toggleSlowMo() {
  slowMo = !slowMo;
  document.getElementById('btn-slow').classList.toggle('active', slowMo);
}

function cycleGravity() {
  world.gravityDir = world.gravityDir === 1 ? 0 : world.gravityDir === 0 ? -1 : 1;
  for (const b of world.bodies) {
    if (!b.isStatic) b.asleep = false;
  }
  const label = world.gravityDir === 1 ? 'Gravity: Down' : world.gravityDir === 0 ? 'Gravity: Off' : 'Gravity: Up';
  document.getElementById('btn-gravity').textContent = label;
}

function buildToolbar() {
  const toolsEl = document.getElementById('tools');
  TOOLS.forEach((tool, i) => {
    const btn = document.createElement('button');
    btn.textContent = tool.label;
    btn.dataset.tool = tool.id;
    btn.title = `${tool.hint} (${(i + 1) % 10})`;
    btn.addEventListener('click', () => setTool(tool.id));
    toolsEl.appendChild(btn);
  });
  const matsEl = document.getElementById('materials');
  for (const id of MATERIAL_ORDER) {
    const btn = document.createElement('button');
    btn.className = 'swatch';
    btn.dataset.material = id;
    btn.title = MATERIALS[id].name;
    btn.style.background = MATERIALS[id].base;
    btn.addEventListener('click', () => setMaterial(id));
    matsEl.appendChild(btn);
  }
  const select = document.getElementById('challenge');
  const free = document.createElement('option');
  free.value = '';
  free.textContent = 'Free play';
  select.appendChild(free);
  for (const [id, ch] of Object.entries(CHALLENGES)) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = ch.title;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    challengeId = select.value;
    if (challengeId) loadChallenge(world, challengeId);
    else {
      world.challenge = null;
      clearDynamic(world);
      demoScene();
    }
    refreshBanner();
  });
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-slow').addEventListener('click', toggleSlowMo);
  document.getElementById('btn-gravity').addEventListener('click', cycleGravity);
  document.getElementById('btn-clear').addEventListener('click', () => {
    clearDynamic(world);
    if (challengeId) loadChallenge(world, challengeId);
    refreshBanner();
  });
  document.getElementById('btn-help').addEventListener('click', () => {
    helpEl.classList.toggle('hidden');
  });
  document.getElementById('gravity-range').addEventListener('input', (e) => {
    world.gravity = 1500 * Number(e.target.value);
    for (const b of world.bodies) if (!b.isStatic) b.asleep = false;
  });
}

function setMaterial(id) {
  input.state.material = id;
  for (const btn of document.querySelectorAll('[data-material]')) {
    btn.classList.toggle('active', btn.dataset.material === id);
  }
}

function refreshBanner() {
  const ch = world.challenge;
  if (!ch) {
    bannerEl.classList.add('hidden');
    return;
  }
  const meta = CHALLENGES[ch.id];
  bannerEl.classList.remove('hidden');
  if (ch.won) {
    const secs = (ch.wonAt - ch.startedAt).toFixed(1);
    bannerEl.innerHTML = `<strong>${meta.title} — complete!</strong> ${secs}s. Pick another challenge or keep building.`;
    bannerEl.classList.add('won');
  } else {
    bannerEl.innerHTML = `<strong>${meta.title}.</strong> ${meta.hint}`;
    bannerEl.classList.remove('won');
  }
}

// A small starter scene so the first paint already shows a sandbox at work.
function demoScene() {
  const W = world.width;
  const floorY = world.floorY;
  spawnBox(world, W * 0.16, floorY - 28, 56, 56, 'wood');
  spawnBox(world, W * 0.16, floorY - 86, 56, 56, 'wood');
  spawnBox(world, W * 0.23, floorY - 28, 56, 56, 'steel');
  spawnPlank(world, W * 0.19, floorY - 126, 190, 20, 'wood');
  spawnBall(world, W * 0.19, floorY - 190, 26, 'rubber');
  spawnPlank(world, W * 0.55, floorY - 80, 280, 20, 'wood', -0.3);
  spawnBall(world, W * 0.42, floorY - 220, 30, 'steel');
}

function fitStage() {
  const rect = stage.getBoundingClientRect();
  const w = Math.max(320, Math.round(rect.width));
  const h = Math.max(240, Math.round(rect.height));
  if (w !== world.width || h !== world.height) {
    setWorldSize(world, w, h);
    renderer.resize(w, h);
  }
}

function frameInput() {
  return { drive: input.state.drive, fireRockets: input.state.fireRockets };
}

let lastTime = performance.now();
let accumulator = 0;
let fpsEma = 60;
let bannerTick = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const frameMs = now - lastTime;
  lastTime = now;
  fpsEma = fpsEma * 0.92 + (1000 / Math.max(1, frameMs)) * 0.08;
  fitStage();
  if (!paused) {
    accumulator += Math.min(0.1, frameMs / 1000) * (slowMo ? 0.32 : 1);
    while (accumulator >= STEP) {
      input.update(STEP);
      stepOnce();
      accumulator -= STEP;
    }
    renderer.updateFx(Math.min(0.05, frameMs / 1000) * (slowMo ? 0.32 : 1));
  }
  renderer.draw(world, input.ghost(), now / 1000);
  bannerTick++;
  if (bannerTick % 20 === 0) {
    refreshBanner();
    const dynamic = world.bodies.filter((b) => !world.bounds.includes(b)).length;
    statsEl.textContent = `${dynamic} parts · ${Math.round(fpsEma)} fps`;
  }
}

function stepOnce() {
  stepWorld(world, frameInput());
  renderer.handleEvents(world.events);
}

// Shot mode: build the scene, run it forward a fixed number of steps with
// effects live, render once, and flag readiness for the screenshot tool.
function runShot(name) {
  fitStage();
  const rng = makeRng(seed * 1000 + 7);
  const scene = SHOTS[name](world, rng);
  if (world.challenge) {
    challengeId = world.challenge.id;
    document.getElementById('challenge').value = challengeId;
    refreshBanner();
  }
  for (let i = 0; i < scene.steps; i++) {
    if (scene.atStep) scene.atStep(i, world);
    stepWorld(world, scene.input);
    renderer.handleEvents(world.events);
    renderer.updateFx(STEP);
  }
  renderer.draw(world, null, scene.steps * STEP);
  document.body.dataset.shotReady = '1';
  window.__shotReady = true;
}

buildToolbar();
setTool('drag');
setMaterial('wood');
fitStage();
if (shotName && SHOTS[shotName]) {
  runShot(shotName);
} else {
  demoScene();
  requestAnimationFrame(loop);
}
