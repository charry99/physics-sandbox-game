// Collision detection: turns a pair of bodies into a manifold — a normal
// (pointing from A to B) and up to two contact points with penetration
// depths. Box-box uses SAT to pick a reference face, then clips the
// incident face against it, the classic Box2D-lite approach.

import { boxAxes, toLocal, toWorld } from './bodies.js';

function support(box, dir) {
  const { u, v } = boxAxes(box);
  const lx = (dir.x * u.x + dir.y * u.y) >= 0 ? box.hw : -box.hw;
  const ly = (dir.x * v.x + dir.y * v.y) >= 0 ? box.hh : -box.hh;
  return toWorld(box, { x: lx, y: ly });
}

export function collideCircleCircle(a, b) {
  const dx = b.pos.x - a.pos.x;
  const dy = b.pos.y - a.pos.y;
  const distSq = dx * dx + dy * dy;
  const radiusSum = a.r + b.r;
  if (distSq >= radiusSum * radiusSum) return null;
  const dist = Math.sqrt(distSq) || 0.0001;
  const normal = { x: dx / dist, y: dy / dist };
  const penetration = radiusSum - dist;
  return {
    normal,
    points: [{
      point: { x: a.pos.x + normal.x * (a.r - penetration / 2), y: a.pos.y + normal.y * (a.r - penetration / 2) },
      penetration,
      feature: 0,
    }],
  };
}

// Returns a manifold whose normal points from the box toward the circle.
export function collideBoxCircle(box, circle) {
  const local = toLocal(box, circle.pos);
  const { u, v } = boxAxes(box);
  const insideX = box.hw - Math.abs(local.x);
  const insideY = box.hh - Math.abs(local.y);

  if (insideX > 0 && insideY > 0) {
    // Centre is inside the box: push out along the shallowest face.
    if (insideX < insideY) {
      const sign = local.x >= 0 ? 1 : -1;
      const normal = { x: u.x * sign, y: u.y * sign };
      const facePoint = toWorld(box, { x: box.hw * sign, y: local.y });
      return {
        normal,
        points: [{ point: facePoint, penetration: circle.r + insideX, feature: 1 }],
      };
    }
    const sign = local.y >= 0 ? 1 : -1;
    const normal = { x: v.x * sign, y: v.y * sign };
    const facePoint = toWorld(box, { x: local.x, y: box.hh * sign });
    return {
      normal,
      points: [{ point: facePoint, penetration: circle.r + insideY, feature: 2 }],
    };
  }

  const cx = Math.max(-box.hw, Math.min(box.hw, local.x));
  const cy = Math.max(-box.hh, Math.min(box.hh, local.y));
  const dx = local.x - cx;
  const dy = local.y - cy;
  const distSq = dx * dx + dy * dy;
  if (distSq >= circle.r * circle.r) return null;
  const dist = Math.sqrt(distSq) || 0.0001;
  const localNormal = { x: dx / dist, y: dy / dist };
  const normal = {
    x: u.x * localNormal.x + v.x * localNormal.y,
    y: u.y * localNormal.x + v.y * localNormal.y,
  };
  return {
    normal,
    points: [{ point: toWorld(box, { x: cx, y: cy }), penetration: circle.r - dist, feature: 0 }],
  };
}

// Faces of a box, by index: 0 = -u, 1 = +u, 2 = -v, 3 = +v (local axes).
function faceNormal(box, face) {
  const { u, v } = boxAxes(box);
  if (face === 0) return { x: -u.x, y: -u.y };
  if (face === 1) return u;
  if (face === 2) return { x: -v.x, y: -v.y };
  return v;
}

function facePoint(box, face) {
  if (face === 0) return toWorld(box, { x: -box.hw, y: 0 });
  if (face === 1) return toWorld(box, { x: box.hw, y: 0 });
  if (face === 2) return toWorld(box, { x: 0, y: -box.hh });
  return toWorld(box, { x: 0, y: box.hh });
}

// The face of `box` whose normal is most anti-parallel to `normal`,
// returned as its two world-space vertices.
function incidentFace(box, normal) {
  const { u, v } = boxAxes(box);
  const du = normal.x * u.x + normal.y * u.y;
  const dv = normal.x * v.x + normal.y * v.y;
  if (Math.abs(du) > Math.abs(dv)) {
    const x = du > 0 ? -box.hw : box.hw;
    return [toWorld(box, { x, y: -box.hh }), toWorld(box, { x, y: box.hh })];
  }
  const y = dv > 0 ? -box.hh : box.hh;
  return [toWorld(box, { x: -box.hw, y }), toWorld(box, { x: box.hw, y })];
}

// Sutherland–Hodgman clip of a segment against one half-plane (n·p <= offset).
function clipSegment(points, n, offset) {
  const out = [];
  if (points.length === 0) return out;
  const d0 = n.x * points[0].x + n.y * points[0].y - offset;
  const d1 = n.x * points[1].x + n.y * points[1].y - offset;
  if (d0 <= 0) out.push(points[0]);
  if (d1 <= 0) out.push(points[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    out.push({
      x: points[0].x + (points[1].x - points[0].x) * t,
      y: points[0].y + (points[1].y - points[0].y) * t,
    });
  }
  return out;
}

// Largest (shallowest) separation over the four faces of A against B.
// Returns null when a face separates the boxes (no overlap on that axis
// is only conclusive for the max: if max separation > 0, they are apart).
function leastPenetration(A, B) {
  let best = -Infinity;
  let bestFace = 0;
  for (let face = 0; face < 4; face++) {
    const n = faceNormal(A, face);
    const sup = support(B, { x: -n.x, y: -n.y });
    const fp = facePoint(A, face);
    const separation = n.x * (sup.x - fp.x) + n.y * (sup.y - fp.y);
    if (separation > best) {
      best = separation;
      bestFace = face;
    }
  }
  return { separation: best, face: bestFace };
}

export function collideBoxBox(a, b) {
  const fromA = leastPenetration(a, b);
  if (fromA.separation > 0) return null;
  const fromB = leastPenetration(b, a);
  if (fromB.separation > 0) return null;

  // Reference face = the shallower of the two. Small bias toward A keeps
  // the choice stable frame to frame.
  let refBox;
  let incBox;
  let refFace;
  let flip;
  if (fromB.separation > fromA.separation + 0.01) {
    refBox = b;
    incBox = a;
    refFace = fromB.face;
    flip = true;
  } else {
    refBox = a;
    incBox = b;
    refFace = fromA.face;
    flip = false;
  }

  const refNormal = faceNormal(refBox, refFace);
  const refPoint = facePoint(refBox, refFace);
  const refOffset = refNormal.x * refPoint.x + refNormal.y * refPoint.y;

  // Tangent along the reference face, and the face's half length.
  const tangent = { x: -refNormal.y, y: refNormal.x };
  const halfLength = refFace < 2 ? refBox.hh : refBox.hw;
  const tangentOffset = tangent.x * refPoint.x + tangent.y * refPoint.y;

  let incident = incidentFace(incBox, refNormal);
  incident = clipSegment(incident, tangent, tangentOffset + halfLength);
  if (incident.length < 2) return null;
  incident = clipSegment(incident, { x: -tangent.x, y: -tangent.y }, -(tangentOffset - halfLength));
  if (incident.length < 2) return null;

  const points = [];
  for (let i = 0; i < incident.length; i++) {
    const p = incident[i];
    const separation = refNormal.x * p.x + refNormal.y * p.y - refOffset;
    if (separation <= 0) {
      points.push({ point: p, penetration: -separation, feature: refFace * 2 + i });
    }
  }
  if (points.length === 0) return null;

  // The manifold normal must point from A to B; the reference normal
  // points from the reference box toward the incident box.
  const normal = flip ? { x: -refNormal.x, y: -refNormal.y } : refNormal;
  return { normal, points };
}

// One entry point: the world calls this with a.id < b.id so contact
// identities stay stable for warm starting.
export function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return collideCircleCircle(a, b);
  if (a.kind === 'box' && b.kind === 'circle') return collideBoxCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'box') {
    const m = collideBoxCircle(b, a);
    if (!m) return null;
    m.normal = { x: -m.normal.x, y: -m.normal.y };
    return m;
  }
  return collideBoxBox(a, b);
}
