// The impulse solver: sequential impulses with warm starting, Coulomb
// friction, restitution, and a Baumgarte positional bias. Pin joints live
// here too — they are solved in the same iteration loop as contacts.

import { BAUMGARTE, MAX_CORRECTION, SLOP } from './config.js';
import { toWorld, wake } from './bodies.js';

const RESTITUTION_THRESHOLD = 70; // px/s of approach before bounce applies

// A sleeping body acts static in the solver until something wakes it.
function invM(body) {
  return body.asleep ? 0 : body.invMass;
}

function invI(body) {
  return body.asleep ? 0 : body.invInertia;
}

function relVelocityAt(a, b, ra, rb) {
  return {
    x: (b.vel.x - b.angVel * rb.y) - (a.vel.x - a.angVel * ra.y),
    y: (b.vel.y + b.angVel * rb.x) - (a.vel.y + a.angVel * ra.x),
  };
}

function applyImpulse(body, impulse, r) {
  body.vel.x += impulse.x * invM(body);
  body.vel.y += impulse.y * invM(body);
  body.angVel += invI(body) * (r.x * impulse.y - r.y * impulse.x);
}

// Turns manifolds into solver contacts, reusing last step's accumulated
// impulses (warm start) so stacks settle instead of buzzing.
export function prepareContacts(manifolds, warm, dt) {
  const contacts = [];
  for (const m of manifolds) {
    const { a, b, normal } = m;
    const tangent = { x: -normal.y, y: normal.x };
    const friction = Math.sqrt(a.friction * b.friction);
    const restitution = Math.max(a.restitution, b.restitution);
    for (const p of m.points) {
      const ra = { x: p.point.x - a.pos.x, y: p.point.y - a.pos.y };
      const rb = { x: p.point.x - b.pos.x, y: p.point.y - b.pos.y };
      const rnA = ra.x * normal.y - ra.y * normal.x;
      const rnB = rb.x * normal.y - rb.y * normal.x;
      const massNormal = 1 / Math.max(1e-9,
        invM(a) + invM(b) + invI(a) * rnA * rnA + invI(b) * rnB * rnB);
      const rtA = ra.x * tangent.y - ra.y * tangent.x;
      const rtB = rb.x * tangent.y - rb.y * tangent.x;
      const massTangent = 1 / Math.max(1e-9,
        invM(a) + invM(b) + invI(a) * rtA * rtA + invI(b) * rtB * rtB);

      const rv = relVelocityAt(a, b, ra, rb);
      const vn = rv.x * normal.x + rv.y * normal.y;
      const restitutionBias = vn < -RESTITUTION_THRESHOLD ? -restitution * vn : 0;
      const positionalBias = Math.min(
        MAX_CORRECTION,
        (BAUMGARTE * Math.max(0, p.penetration - SLOP)) / dt,
      );

      const key = `${a.id}:${b.id}:${p.feature}`;
      const saved = warm.get(key);
      const contact = {
        a, b, normal, tangent, ra, rb,
        point: p.point,
        penetration: p.penetration,
        feature: p.feature,
        key,
        massNormal,
        massTangent,
        friction,
        bias: Math.max(positionalBias, restitutionBias),
        accNormal: saved ? saved.n : 0,
        accTangent: saved ? saved.t : 0,
        impact: 0, // largest normal impulse this step, for dust and sound
      };
      // Apply the warm-start impulse right away.
      if (contact.accNormal !== 0 || contact.accTangent !== 0) {
        const impulse = {
          x: normal.x * contact.accNormal + tangent.x * contact.accTangent,
          y: normal.y * contact.accNormal + tangent.y * contact.accTangent,
        };
        applyImpulse(a, { x: -impulse.x, y: -impulse.y }, ra);
        applyImpulse(b, impulse, rb);
      }
      contacts.push(contact);
    }
  }
  return contacts;
}

export function solveContacts(contacts, iterations) {
  for (let iter = 0; iter < iterations; iter++) {
    for (const c of contacts) {
      const { a, b, normal, tangent } = c;

      // Normal impulse, clamped so contacts only push apart.
      let rv = relVelocityAt(a, b, c.ra, c.rb);
      const vn = rv.x * normal.x + rv.y * normal.y;
      let lambda = c.massNormal * (-vn + c.bias);
      const newAccNormal = Math.max(0, c.accNormal + lambda);
      lambda = newAccNormal - c.accNormal;
      c.accNormal = newAccNormal;
      if (lambda > c.impact) c.impact = lambda;
      applyImpulse(a, { x: -normal.x * lambda, y: -normal.y * lambda }, c.ra);
      applyImpulse(b, { x: normal.x * lambda, y: normal.y * lambda }, c.rb);

      // Friction impulse, clamped by the normal force (Coulomb).
      rv = relVelocityAt(a, b, c.ra, c.rb);
      const vt = rv.x * tangent.x + rv.y * tangent.y;
      let lambdaT = c.massTangent * -vt;
      const maxFriction = c.friction * c.accNormal;
      const newAccTangent = Math.max(-maxFriction, Math.min(maxFriction, c.accTangent + lambdaT));
      lambdaT = newAccTangent - c.accTangent;
      c.accTangent = newAccTangent;
      applyImpulse(a, { x: -tangent.x * lambdaT, y: -tangent.y * lambdaT }, c.ra);
      applyImpulse(b, { x: tangent.x * lambdaT, y: tangent.y * lambdaT }, c.rb);
    }
  }
}

// Saves accumulated impulses for the next step's warm start.
export function storeWarm(contacts, warm) {
  warm.clear();
  for (const c of contacts) {
    warm.set(c.key, { n: c.accNormal, t: c.accTangent });
  }
}

// ---- Pin joints --------------------------------------------------------
// A pin holds two bodies together at one shared point; they may still
// rotate around it. Wheels, rockets and planks hang off these.

export function makePin(a, b, worldAnchor) {
  return {
    a,
    b,
    anchorA: null, // filled by caller in local space
    anchorB: null,
    worldAnchor,
    acc: { x: 0, y: 0 },
    mass: null, // 2x2 effective mass inverse, filled in prepare
    bias: { x: 0, y: 0 },
  };
}

export function preparePins(pins, dt) {
  for (const pin of pins) {
    const { a, b } = pin;
    const wa = toWorld(a, pin.anchorA);
    const wb = toWorld(b, pin.anchorB);
    pin.ra = { x: wa.x - a.pos.x, y: wa.y - a.pos.y };
    pin.rb = { x: wb.x - b.pos.x, y: wb.y - b.pos.y };

    const mA = invM(a);
    const mB = invM(b);
    const iA = invI(a);
    const iB = invI(b);
    const k00 = mA + mB + iA * pin.ra.y * pin.ra.y + iB * pin.rb.y * pin.rb.y;
    const k01 = -iA * pin.ra.x * pin.ra.y - iB * pin.rb.x * pin.rb.y;
    const k11 = mA + mB + iA * pin.ra.x * pin.ra.x + iB * pin.rb.x * pin.rb.x;
    const det = k00 * k11 - k01 * k01;
    if (Math.abs(det) < 1e-12) {
      pin.mass = null;
      continue;
    }
    pin.mass = {
      m00: k11 / det,
      m01: -k01 / det,
      m11: k00 / det,
    };
    const beta = 0.2;
    pin.bias = {
      x: (-beta * (wb.x - wa.x)) / dt,
      y: (-beta * (wb.y - wa.y)) / dt,
    };
    // Warm start.
    applyImpulse(a, { x: -pin.acc.x, y: -pin.acc.y }, pin.ra);
    applyImpulse(b, pin.acc, pin.rb);
  }
}

export function solvePins(pins, iterations) {
  for (let iter = 0; iter < iterations; iter++) {
    for (const pin of pins) {
      if (!pin.mass) continue;
      const { a, b } = pin;
      const rv = relVelocityAt(a, b, pin.ra, pin.rb);
      // Drive the anchor relative velocity to the bias (which closes the
      // position gap), exactly like the contact normal solve.
      const cx = pin.bias.x - rv.x;
      const cy = pin.bias.y - rv.y;
      const lambda = {
        x: pin.mass.m00 * cx + pin.mass.m01 * cy,
        y: pin.mass.m01 * cx + pin.mass.m11 * cy,
      };
      pin.acc.x += lambda.x;
      pin.acc.y += lambda.y;
      applyImpulse(a, { x: -lambda.x, y: -lambda.y }, pin.ra);
      applyImpulse(b, lambda, pin.rb);
    }
  }
}

// A sleeping body that a moving body runs into should wake up.
export function wakeOnImpact(a, b, approachSpeed) {
  if (approachSpeed < 40) return;
  if (a.asleep && !b.asleep) wake(a);
  if (b.asleep && !a.asleep) wake(b);
}
