// Rendering: procedural material textures, the workshop backdrop, bodies
// with weight and texture, and the particle effects that show force —
// impact dust, explosion fire, rocket exhaust, win confetti.

import { MATERIALS } from './config.js';
import { makeRng, range } from './random.js';

function makeTexture(materialId) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const m = MATERIALS[materialId];
  const rng = makeRng(materialId.length * 7919 + 13);
  g.fillStyle = m.base;
  g.fillRect(0, 0, size, size);

  if (materialId === 'wood') {
    for (let i = 0; i < 22; i++) {
      const y = rng() * size;
      g.strokeStyle = rng() > 0.5 ? m.dark : m.light;
      g.globalAlpha = 0.16 + rng() * 0.2;
      g.lineWidth = 1 + rng() * 2.4;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= size; x += 16) g.lineTo(x, y + Math.sin(x * 0.08 + i) * 2.2);
      g.stroke();
    }
    // A knot or two.
    for (let i = 0; i < 2; i++) {
      const x = range(rng, 20, size - 20);
      const y = range(rng, 20, size - 20);
      g.globalAlpha = 0.35;
      g.strokeStyle = m.dark;
      for (let r = 2; r < 9; r += 2.4) {
        g.beginPath();
        g.ellipse(x, y, r * 1.5, r, 0.3, 0, Math.PI * 2);
        g.stroke();
      }
    }
  } else if (materialId === 'steel' || materialId === 'gold') {
    for (let i = 0; i < 90; i++) {
      const x = rng() * size;
      g.strokeStyle = rng() > 0.5 ? m.dark : m.light;
      g.globalAlpha = 0.08 + rng() * 0.14;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + range(rng, -3, 3), size);
      g.stroke();
    }
    g.globalAlpha = 0.25;
    g.fillStyle = m.light;
    g.fillRect(0, 0, size, 5);
  } else if (materialId === 'rubber') {
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rng() > 0.5 ? m.dark : m.light;
      g.globalAlpha = 0.1 + rng() * 0.18;
      g.fillRect(rng() * size, rng() * size, 2, 2);
    }
  } else if (materialId === 'foam') {
    for (let i = 0; i < 40; i++) {
      g.fillStyle = rng() > 0.5 ? m.dark : m.light;
      g.globalAlpha = 0.1 + rng() * 0.12;
      g.beginPath();
      g.arc(rng() * size, rng() * size, range(rng, 4, 13), 0, Math.PI * 2);
      g.fill();
    }
  } else if (materialId === 'ice') {
    for (let i = 0; i < 26; i++) {
      const x = rng() * size;
      g.strokeStyle = '#ffffff';
      g.globalAlpha = 0.1 + rng() * 0.22;
      g.lineWidth = 1 + rng() * 1.6;
      g.beginPath();
      g.moveTo(x, size);
      g.lineTo(x + range(rng, 14, 40), 0);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  return c;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const textures = {};
  for (const id of Object.keys(MATERIALS)) textures[id] = makeTexture(id);
  const patterns = {};
  for (const id of Object.keys(MATERIALS)) patterns[id] = ctx.createPattern(textures[id], 'repeat');

  const fx = {
    particles: [],
    shake: 0,
    flash: 0,
    flashX: 0,
    flashY: 0,
    rng: makeRng(4242),
  };
  let backdrop = null;
  let viewW = 0;
  let viewH = 0;

  function buildBackdrop(w, h) {
    backdrop = document.createElement('canvas');
    backdrop.width = w;
    backdrop.height = h;
    const g = backdrop.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1d2b4f');
    sky.addColorStop(0.55, '#3a4a7a');
    sky.addColorStop(0.82, '#8a6a8e');
    sky.addColorStop(1, '#d99a6c');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // Low sun glow.
    const sun = g.createRadialGradient(w * 0.78, h * 0.62, 10, w * 0.78, h * 0.62, w * 0.34);
    sun.addColorStop(0, 'rgba(255, 205, 130, 0.55)');
    sun.addColorStop(1, 'rgba(255, 205, 130, 0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
    // Distant workshop skyline: cranes, tanks, rooftops, lit windows.
    const rng = makeRng(97);
    let x = -10;
    while (x < w + 10) {
      const bw = range(rng, 46, 130);
      const bh = range(rng, h * 0.1, h * 0.3);
      g.fillStyle = 'rgba(24, 30, 58, 0.75)';
      g.fillRect(x, h - 6 - bh, bw, bh);
      if (rng() > 0.6) g.fillRect(x + bw * 0.3, h - 6 - bh - 16, bw * 0.4, 16);
      g.fillStyle = 'rgba(255, 196, 110, 0.45)';
      const cols = Math.floor(bw / 18);
      const rows = Math.floor(bh / 24);
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (rng() < 0.2) g.fillRect(x + 7 + c * 18, h - 6 - bh + 9 + r * 24, 5, 7);
        }
      }
      x += bw + range(rng, 4, 26);
    }
    // Crane silhouette.
    g.strokeStyle = 'rgba(18, 24, 48, 0.85)';
    g.lineWidth = 5;
    const cx = w * 0.14;
    const top = h * 0.16;
    g.beginPath();
    g.moveTo(cx, h - 6);
    g.lineTo(cx, top);
    g.lineTo(cx + w * 0.2, top);
    g.moveTo(cx + w * 0.16, top);
    g.lineTo(cx + w * 0.16, top + 52);
    g.stroke();
    g.fillStyle = 'rgba(18, 24, 48, 0.85)';
    g.fillRect(cx + w * 0.16 - 9, top + 52, 18, 14);
    // Ground slab.
    g.fillStyle = '#232a3d';
    g.fillRect(0, h - 6, w, 6);
    g.fillStyle = '#39415c';
    g.fillRect(0, h - 8, w, 2);
    // Faint measurement grid on the playfield.
    g.strokeStyle = 'rgba(180, 200, 255, 0.05)';
    g.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 64) {
      g.beginPath();
      g.moveTo(gx, 0);
      g.lineTo(gx, h - 8);
      g.stroke();
    }
    for (let gy = 0; gy < h; gy += 64) {
      g.beginPath();
      g.moveTo(0, gy);
      g.lineTo(w, gy);
      g.stroke();
    }
  }

  function resize(w, h) {
    viewW = w;
    viewH = h;
    canvas.width = w;
    canvas.height = h;
    buildBackdrop(w, h);
  }

  function spawnParticle(p) {
    if (fx.particles.length > 900) fx.particles.shift();
    fx.particles.push(p);
  }

  function impactDust(x, y, amount) {
    const n = Math.round(3 + amount * 9);
    for (let i = 0; i < n; i++) {
      spawnParticle({
        kind: 'dust',
        x: x + range(fx.rng, -6, 6),
        y: y + range(fx.rng, -4, 4),
        vx: range(fx.rng, -70, 70) * (0.4 + amount),
        vy: range(fx.rng, -60, -6),
        life: range(fx.rng, 0.35, 0.8),
        age: 0,
        size: range(fx.rng, 3, 7) * (0.6 + amount),
      });
    }
  }

  function explosionFx(x, y, radius) {
    fx.shake = Math.min(16, fx.shake + 11);
    fx.flash = 1;
    fx.flashX = x;
    fx.flashY = y;
    spawnParticle({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.42, age: 0, size: radius });
    for (let i = 0; i < 46; i++) {
      const a = fx.rng() * Math.PI * 2;
      const sp = range(fx.rng, 60, 460);
      spawnParticle({
        kind: fx.rng() > 0.45 ? 'fire' : 'smoke',
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 70,
        life: range(fx.rng, 0.4, 1.1),
        age: 0,
        size: range(fx.rng, 5, 15),
      });
    }
  }

  function confetti(x, y) {
    const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b'];
    for (let i = 0; i < 90; i++) {
      spawnParticle({
        kind: 'confetti',
        x: x + range(fx.rng, -190, 190),
        y: y - range(fx.rng, 0, 60),
        vx: range(fx.rng, -90, 90),
        vy: range(fx.rng, -260, -60),
        life: range(fx.rng, 1.1, 2.1),
        age: 0,
        size: range(fx.rng, 4, 8),
        color: colors[i % colors.length],
        spin: range(fx.rng, -9, 9),
      });
    }
  }

  function handleEvents(events) {
    for (const e of events) {
      if (e.type === 'impact') impactDust(e.x, e.y, e.amount);
      else if (e.type === 'explosion') explosionFx(e.x, e.y, e.radius);
      else if (e.type === 'win') confetti(e.x, e.y);
      else if (e.type === 'remove') impactDust(e.x, e.y, 0.4);
    }
  }

  function updateFx(dt) {
    fx.shake = Math.max(0, fx.shake - dt * 26);
    fx.flash = Math.max(0, fx.flash - dt * 3.2);
    for (let i = fx.particles.length - 1; i >= 0; i--) {
      const p = fx.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        fx.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'confetti') p.vy += 420 * dt;
      if (p.kind === 'smoke') p.vy -= 26 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.6 * dt;
      if (p.kind !== 'confetti') p.vy *= 1 - 1.2 * dt;
    }
  }

  // Contact shadows projected onto the floor: wide and dark when a part
  // rests on the ground, shrinking and fading as it flies higher.
  function drawFloorShadows(world) {
    for (const b of world.bodies) {
      if (world.bounds.includes(b)) continue;
      const radius = b.kind === 'circle' ? b.r : Math.max(b.hw, b.hh);
      const heightAbove = Math.max(0, world.floorY - (b.pos.y + radius));
      const fade = Math.max(0, 1 - heightAbove / 420);
      if (fade <= 0.02) continue;
      ctx.fillStyle = `rgba(8, 10, 20, ${0.3 * fade})`;
      ctx.beginPath();
      ctx.ellipse(b.pos.x, world.floorY - 3, radius * (1.05 - 0.35 * (1 - fade)), Math.max(3, radius * 0.16), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBody(b, time) {
    const m = MATERIALS[b.material] || MATERIALS.wood;
    ctx.save();
    ctx.translate(b.pos.x, b.pos.y);
    ctx.rotate(b.angle);

    if (b.kind === 'box') {
      const r = Math.min(5, b.hw, b.hh);
      ctx.beginPath();
      ctx.roundRect(-b.hw, -b.hh, b.w, b.h, r);
      ctx.fillStyle = patterns[b.material];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = m.dark;
      ctx.stroke();
      // Top-edge highlight so parts read as solid, not flat stickers.
      ctx.beginPath();
      ctx.moveTo(-b.hw + 3, -b.hh + 2.5);
      ctx.lineTo(b.hw - 3, -b.hh + 2.5);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (b.part === 'plank') {
        ctx.fillStyle = m.dark;
        for (const sx of [-0.38, 0.38]) {
          ctx.beginPath();
          ctx.arc(b.hw * sx * 2 * 0.5, 0, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (b.golden) {
        ctx.fillStyle = '#fff3c4';
        ctx.font = `bold ${Math.min(30, b.hh)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, 1);
      }
      if (b.rocket) {
        // Fins and nozzle; flame while firing.
        ctx.fillStyle = '#e4572e';
        ctx.beginPath();
        ctx.moveTo(-b.hw, b.hh);
        ctx.lineTo(-b.hw - 7, b.hh + 8);
        ctx.lineTo(-b.hw + 3, b.hh);
        ctx.closePath();
        ctx.moveTo(b.hw, b.hh);
        ctx.lineTo(b.hw + 7, b.hh + 8);
        ctx.lineTo(b.hw - 3, b.hh);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#39415c';
        ctx.fillRect(-6, b.hh - 2, 12, 7);
        ctx.fillStyle = '#e4572e';
        ctx.beginPath();
        ctx.moveTo(-b.hw, -b.hh + 12);
        ctx.lineTo(0, -b.hh - 8);
        ctx.lineTo(b.hw, -b.hh + 12);
        ctx.closePath();
        ctx.fill();
        if (b.firing) {
          const flicker = 16 + Math.sin(time * 47 + b.id) * 5;
          const grad = ctx.createLinearGradient(0, b.hh, 0, b.hh + flicker + 22);
          grad.addColorStop(0, 'rgba(255,240,180,0.95)');
          grad.addColorStop(0.4, 'rgba(255,160,60,0.85)');
          grad.addColorStop(1, 'rgba(255,80,30,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(-6, b.hh + 5);
          ctx.lineTo(0, b.hh + 5 + flicker + 22);
          ctx.lineTo(6, b.hh + 5);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = patterns[b.material];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = m.dark;
      ctx.stroke();
      if (b.part === 'wheel') {
        // Tire ring, hub and spokes so rotation is obvious.
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.98, 0, Math.PI * 2);
        ctx.lineWidth = b.r * 0.24;
        ctx.strokeStyle = '#22262f';
        ctx.stroke();
        ctx.strokeStyle = m.light;
        ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * b.r * 0.82, Math.sin(a) * b.r * 0.82);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = '#22262f';
        ctx.fill();
      } else if (b.bomb) {
        ctx.fillStyle = '#22262f';
        ctx.fillRect(-5, -b.r - 6, 10, 8);
        ctx.strokeStyle = '#c9a86a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -b.r - 6);
        ctx.quadraticCurveTo(7, -b.r - 14, 13, -b.r - 11);
        ctx.stroke();
        if (b.fuse > 0) {
          const spark = 2 + Math.sin(time * 40 + b.id * 3) * 1.2;
          ctx.fillStyle = '#ffd166';
          ctx.beginPath();
          ctx.arc(13, -b.r - 11, spark + 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = `bold ${Math.round(b.r * 0.62)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 1);
      } else {
        // Ball: a crescent highlight and a seam so spin reads.
        ctx.beginPath();
        ctx.arc(-b.r * 0.32, -b.r * 0.36, b.r * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.62, 0.4, 2.2);
        ctx.strokeStyle = m.dark;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    if (b.frozen) {
      ctx.strokeStyle = 'rgba(140, 220, 255, 0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      if (b.kind === 'box') ctx.strokeRect(-b.hw - 3, -b.hh - 3, b.w + 6, b.h + 6);
      else {
        ctx.beginPath();
        ctx.arc(0, 0, b.r + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawPins(world) {
    for (const pin of world.pins) {
      const wa = {
        x: pin.a.pos.x + pin.anchorA.x * Math.cos(pin.a.angle) - pin.anchorA.y * Math.sin(pin.a.angle),
        y: pin.a.pos.y + pin.anchorA.x * Math.sin(pin.a.angle) + pin.anchorA.y * Math.cos(pin.a.angle),
      };
      ctx.beginPath();
      ctx.arc(wa.x, wa.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#e8edf5';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#39415c';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wa.x - 3.4, wa.y);
      ctx.lineTo(wa.x + 3.4, wa.y);
      ctx.moveTo(wa.x, wa.y - 3.4);
      ctx.lineTo(wa.x, wa.y + 3.4);
      ctx.stroke();
    }
  }

  function drawParticles() {
    for (const p of fx.particles) {
      const t = 1 - p.age / p.life;
      if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(214, 196, 168, ${0.34 * t})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'fire') {
        ctx.fillStyle = `rgba(255, ${120 + Math.round(90 * t)}, 40, ${0.75 * t})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * t + 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(70, 74, 88, ${0.4 * t})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.8 - t * 0.8), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = `rgba(255, 220, 160, ${0.65 * t})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t) + 8, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.age * p.spin);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.min(1, t * 2);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawChallengeMarks(world, time) {
    const ch = world.challenge;
    if (!ch) return;
    if (ch.id === 'sink' && ch.bin) {
      const pulse = 0.5 + Math.sin(time * 3) * 0.18;
      ctx.fillStyle = `rgba(80, 255, 190, ${0.1 + pulse * 0.08})`;
      ctx.fillRect(ch.bin.x - ch.bin.halfW, ch.bin.top, ch.bin.halfW * 2, world.floorY - ch.bin.top);
      ctx.strokeStyle = `rgba(80, 255, 190, ${0.5 + pulse * 0.3})`;
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(ch.bin.x - ch.bin.halfW, ch.bin.top, ch.bin.halfW * 2, world.floorY - ch.bin.top);
      ctx.setLineDash([]);
    }
    if (ch.id === 'launch' && ch.zone) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.09)';
      ctx.fillRect(ch.zone.x0, 0, ch.zone.x1 - ch.zone.x0, world.floorY);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(ch.zone.x0, 6, ch.zone.x1 - ch.zone.x0, world.floorY - 6);
      ctx.setLineDash([]);
    }
  }

  // Rocket exhaust puffs, emitted while drawing firing rockets.
  function emitExhaust(world) {
    for (const b of world.bodies) {
      if (!b.rocket || !b.firing) continue;
      const back = {
        x: b.pos.x - Math.sin(b.angle) * (b.hh + 6),
        y: b.pos.y + Math.cos(b.angle) * (b.hh + 6),
      };
      spawnParticle({
        kind: 'smoke',
        x: back.x + range(fx.rng, -3, 3),
        y: back.y + range(fx.rng, -3, 3),
        vx: -Math.sin(b.angle) * 130 + b.vel.x * 0.4,
        vy: Math.cos(b.angle) * 130 + b.vel.y * 0.4,
        life: range(fx.rng, 0.35, 0.7),
        age: 0,
        size: range(fx.rng, 5, 9),
      });
    }
  }

  function draw(world, ghost, time) {
    ctx.save();
    if (fx.shake > 0.2) {
      ctx.translate(range(fx.rng, -fx.shake, fx.shake), range(fx.rng, -fx.shake, fx.shake));
    }
    if (backdrop) ctx.drawImage(backdrop, 0, 0);
    drawChallengeMarks(world, time);
    drawFloorShadows(world);
    for (const b of world.bodies) {
      if (world.bounds.includes(b)) continue;
      drawBody(b, time);
    }
    drawPins(world);
    emitExhaust(world);
    drawParticles();
    if (fx.flash > 0) {
      const grad = ctx.createRadialGradient(fx.flashX, fx.flashY, 4, fx.flashX, fx.flashY, 320);
      grad.addColorStop(0, `rgba(255, 240, 200, ${0.55 * fx.flash})`);
      grad.addColorStop(1, 'rgba(255, 240, 200, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    if (ghost) drawGhost(ghost);
    ctx.restore();
  }

  function drawGhost(ghost) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle || 0);
    ctx.fillStyle = '#cfe6ff';
    ctx.strokeStyle = '#7fb2e8';
    ctx.lineWidth = 2;
    if (ghost.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, ghost.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  return { resize, draw, handleEvents, updateFx, fx };
}
