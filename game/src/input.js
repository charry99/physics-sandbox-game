// Player input: the tool palette's behaviour. Drag-and-throw with a spring
// grip, click-drag placement with a ghost preview, pinning parts together,
// lighting bombs, freezing and erasing. Keyboard drives motors and rockets.

import { PARTS } from './config.js';
import { setFrozen, toLocal, toWorld, wake } from './bodies.js';
import { bodyAt, pinBodies, removeBody, spawnBall, spawnBomb, spawnBox, spawnPlank, spawnRocket, spawnWheel } from './world.js';

export const TOOLS = [
  { id: 'drag', label: 'Drag', hint: 'Grab any part, move it, let go to throw. A/D drives wheels, Shift fires rockets.' },
  { id: 'box', label: 'Box', hint: 'Drag to size a crate. R rotates the preview, Ctrl snaps to the grid.' },
  { id: 'plank', label: 'Plank', hint: 'Drag to size a plank. R rotates it before you let go.' },
  { id: 'ball', label: 'Ball', hint: 'Click for a ball, drag to size it.' },
  { id: 'wheel', label: 'Wheel', hint: 'Click for a motor wheel. Pin it to a build, then drive with A/D.' },
  { id: 'pin', label: 'Pin', hint: 'Click one part, then another, to bolt them together at a hinge.' },
  { id: 'rocket', label: 'Rocket', hint: 'Click to place a rocket. Pin it to a build and hold Shift to fire.' },
  { id: 'bomb', label: 'Bomb', hint: 'Click to place a bomb. Click a placed bomb to light its fuse.' },
  { id: 'freeze', label: 'Freeze', hint: 'Click a part to freeze it in mid-air. Click again to unfreeze.' },
  { id: 'erase', label: 'Erase', hint: 'Click a part to remove it.' },
];

export function createInput(canvas, world, hooks) {
  const state = {
    tool: 'drag',
    material: 'wood',
    mouse: { x: 0, y: 0 },
    down: false,
    downPos: null,
    previewAngle: 0,
    dragBody: null,
    dragLocal: null, // grab point in the body's local space
    pinFirst: null, // {body, point} waiting for the second pin click
    drive: 0,
    fireRockets: false,
    keys: new Set(),
  };

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function snapped(p, event) {
    if (!event.ctrlKey && !event.metaKey) return p;
    return { x: Math.round(p.x / 8) * 8, y: Math.round(p.y / 8) * 8 };
  }

  function placeSize() {
    // Size from the current drag, with sane minimums.
    const a = state.downPos;
    const b = state.mouse;
    if (!a) return null;
    const w = Math.max(16, Math.abs(b.x - a.x));
    const h = Math.max(14, Math.abs(b.y - a.y));
    return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, w, h, r: Math.max(12, Math.hypot(b.x - a.x, b.y - a.y)) };
  }

  function onDown(event) {
    const p = snapped(canvasPos(event), event);
    state.mouse = p;
    state.down = true;
    state.downPos = p;
    const tool = state.tool;

    if (tool === 'drag') {
      const body = bodyAt(world, p.x, p.y);
      if (body && !body.isStatic) {
        state.dragBody = body;
        state.dragLocal = toLocal(body, p);
        wake(body);
      }
      return;
    }
    if (tool === 'pin') {
      const body = bodyAt(world, p.x, p.y);
      if (!body) {
        state.pinFirst = null;
        return;
      }
      if (!state.pinFirst) {
        state.pinFirst = { body, point: p };
      } else if (state.pinFirst.body !== body) {
        pinBodies(world, state.pinFirst.body, body, p);
        state.pinFirst = null;
        hooks.onChange();
      }
      return;
    }
    if (tool === 'freeze') {
      const body = bodyAt(world, p.x, p.y);
      if (body) {
        setFrozen(body, !body.frozen);
        hooks.onChange();
      }
      return;
    }
    if (tool === 'erase') {
      const body = bodyAt(world, p.x, p.y);
      if (body && !body.isStatic) {
        removeBody(world, body);
        hooks.onChange();
      }
      return;
    }
    if (tool === 'bomb') {
      const body = bodyAt(world, p.x, p.y);
      if (body && body.bomb) {
        if (body.fuse === 0) body.fuse = 2.2;
        wake(body);
      } else if (!body) {
        spawnBomb(world, p.x, p.y);
        hooks.onChange();
      }
      return;
    }
    if (tool === 'rocket') {
      const body = spawnRocket(world, p.x, p.y, state.material);
      body.angle = state.previewAngle;
      hooks.onChange();
      return;
    }
    // box / plank / ball / wheel place on release, sized by the drag.
  }

  function onUp(event) {
    const p = snapped(canvasPos(event), event);
    state.mouse = p;
    const wasDown = state.down;
    state.down = false;
    const tool = state.tool;
    if (tool === 'drag') {
      state.dragBody = null;
      state.dragLocal = null;
      state.downPos = null;
      return;
    }
    if (!wasDown || !state.downPos) return;
    const size = placeSize();
    state.downPos = null;
    if (!size) return;
    const dragged = size.w > 18 || size.h > 16 || size.r > 14;
    if (tool === 'box') {
      const def = PARTS.box;
      const w = dragged ? Math.min(320, size.w) : def.w;
      const h = dragged ? Math.min(320, size.h) : def.h;
      spawnBox(world, size.cx, size.cy, w, h, state.material, state.previewAngle);
    } else if (tool === 'plank') {
      const def = PARTS.plank;
      const w = dragged ? Math.min(420, Math.max(40, size.w)) : def.w;
      const h = dragged ? Math.min(48, Math.max(14, size.h)) : def.h;
      spawnPlank(world, size.cx, size.cy, w, h, state.material, state.previewAngle);
    } else if (tool === 'ball') {
      const r = dragged ? Math.min(90, size.r) : PARTS.ball.r;
      spawnBall(world, state.downPos ? p.x : size.cx, p.y, r, state.material);
    } else if (tool === 'wheel') {
      const r = dragged ? Math.min(90, size.r) : PARTS.wheel.r;
      spawnWheel(world, p.x, p.y, r, state.material);
    } else {
      return;
    }
    hooks.onChange();
  }

  function onMove(event) {
    state.mouse = snapped(canvasPos(event), event);
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    state.keys.add(key);
    if (key === 'a' || key === 'arrowleft') state.drive = -1;
    if (key === 'd' || key === 'arrowright') state.drive = 1;
    if (key === 'shift' || key === 'w' || key === 'arrowup') state.fireRockets = true;
    if (key === 'r') state.previewAngle += Math.PI / 12;
    if (key === ' ') {
      event.preventDefault();
      hooks.onPause();
    }
    if (key === 'g') hooks.onGravity();
    if (key === 't') hooks.onSlowMo();
    if (key === 'c') hooks.onClear();
    if (key === 'delete' || key === 'backspace') {
      const body = bodyAt(world, state.mouse.x, state.mouse.y);
      if (body && !body.isStatic) {
        removeBody(world, body);
        hooks.onChange();
      }
    }
    const toolIndex = '1234567890'.indexOf(key);
    if (toolIndex >= 0 && toolIndex < TOOLS.length) hooks.onTool(TOOLS[toolIndex].id);
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    state.keys.delete(key);
    if (key === 'a' || key === 'arrowleft') state.drive = state.keys.has('d') || state.keys.has('arrowright') ? 1 : 0;
    if (key === 'd' || key === 'arrowright') state.drive = state.keys.has('a') || state.keys.has('arrowleft') ? -1 : 0;
    if (key === 'shift' || key === 'w' || key === 'arrowup') {
      state.fireRockets = state.keys.has('shift') || state.keys.has('w') || state.keys.has('arrowup');
    }
  });

  // The drag spring: steer the grabbed point toward the mouse with a
  // capped velocity, so throws feel weighty instead of teleporting.
  function update(dt) {
    const body = state.dragBody;
    if (!body || body.frozen) return;
    wake(body);
    const grab = toWorld(body, state.dragLocal);
    const rx = grab.x - body.pos.x;
    const ry = grab.y - body.pos.y;
    const pvx = body.vel.x - body.angVel * ry;
    const pvy = body.vel.y + body.angVel * rx;
    const stiffness = 14;
    let tx = (state.mouse.x - grab.x) * stiffness;
    let ty = (state.mouse.y - grab.y) * stiffness;
    const cap = 2600;
    const len = Math.hypot(tx, ty);
    if (len > cap) {
      tx = (tx / len) * cap;
      ty = (ty / len) * cap;
    }
    const gain = 9;
    const fx = (tx - pvx) * body.mass * gain;
    const fy = (ty - pvy) * body.mass * gain;
    body.vel.x += fx * body.invMass * dt;
    body.vel.y += fy * body.invMass * dt;
    body.angVel += body.invInertia * (rx * fy - ry * fx) * dt;
    body.angVel *= 1 - 2.2 * dt; // calm the spin while held
  }

  function ghost() {
    if (!state.down || !state.downPos) return null;
    const size = placeSize();
    if (!size) return null;
    if (state.tool === 'box') {
      return { kind: 'box', x: size.cx, y: size.cy, w: Math.min(320, size.w), h: Math.min(320, size.h), angle: state.previewAngle };
    }
    if (state.tool === 'plank') {
      return { kind: 'box', x: size.cx, y: size.cy, w: Math.min(420, Math.max(40, size.w)), h: Math.min(48, Math.max(14, size.h)), angle: state.previewAngle };
    }
    if (state.tool === 'ball' || state.tool === 'wheel') {
      return { kind: 'circle', x: state.mouse.x, y: state.mouse.y, r: Math.min(90, size.r) };
    }
    return null;
  }

  function setTool(id) {
    state.tool = id;
    state.pinFirst = null;
    state.dragBody = null;
    state.downPos = null;
  }

  return { state, update, ghost, setTool };
}
