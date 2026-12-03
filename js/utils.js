import {
  AdditiveBlending,
  Color,
  IcosahedronGeometry,
  Sprite,
  SpriteMaterial,
  Vector3
} from "three";

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomRange(rng, min, max) {
  return min + rng() * (max - min);
}

export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function dampAngle(current, target, lambda, dt) {
  let delta = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * (1 - Math.exp(-lambda * dt));
}

export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function mulColor(hex, multiplier) {
  const color = new Color(hex);
  color.multiplyScalar(multiplier);
  return color;
}

/** An irregular boulder with believable facets. */
export function makeRockGeometry(seed = 1, detail = 1, roughness = 0.22) {
  const geometry = new IcosahedronGeometry(1, detail);
  const pos = geometry.attributes.position;
  const rng = mulberry32(seed);
  const vertex = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    vertex.fromBufferAttribute(pos, i);
    const len = vertex.length();
    const wobble =
      1 +
      Math.sin(vertex.x * 4.1 + seed) * roughness * 0.32 +
      Math.cos(vertex.y * 3.3 + seed * 1.7) * roughness * 0.24 +
      (rng() - 0.5) * roughness;
    vertex.normalize().multiplyScalar(len * wobble);
    pos.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

export function createGlowSprite(texture, {
  color = "#ffd698",
  scale = 1,
  opacity = 1,
  depthWrite = false,
  blending = AdditiveBlending
} = {}) {
  const material = new SpriteMaterial({
    map: texture,
    color: new Color(color),
    transparent: true,
    opacity,
    depthWrite,
    blending,
    toneMapped: false
  });
  const sprite = new Sprite(material);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}