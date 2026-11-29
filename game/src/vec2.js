// 2D vector helpers. Vectors are plain {x, y} objects; the hot paths in the
// solver inline their math, these are for setup and gameplay code.

export function vec(x = 0, y = 0) {
  return { x, y };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(a, s) {
  return { x: a.x * s, y: a.y * s };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function cross(a, b) {
  return a.x * b.y - a.y * b.x;
}

// Velocity of a point on a rigid body: v + omega x r.
export function pointVelocity(vel, angVel, r) {
  return { x: vel.x - angVel * r.y, y: vel.y + angVel * r.x };
}

export function rotate(a, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

export function length(a) {
  return Math.hypot(a.x, a.y);
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
