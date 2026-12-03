import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3
} from "three";
import { BASE_Y, ISLAND_RADIUS } from "./config.js";
import { cloneTexture } from "./textures.js";
import { createGlowSprite, makeRockGeometry, mulberry32, smoothstep } from "./utils.js";

export function createRockMaterial(textures, {
  color = "#ffffff",
  roughness = 0.95,
  metalness = 0,
  mapRepeat = [3, 2.2]
} = {}) {
  return new MeshStandardMaterial({
    color: new Color(color),
    map: cloneTexture(textures.rock, mapRepeat[0], mapRepeat[1]),
    bumpMap: cloneTexture(textures.rock, mapRepeat[0], mapRepeat[1], false),
    bumpScale: 0.16,
    roughness,
    metalness,
    flatShading: true
  });
}

function buildCliffGeometry() {
  const segments = 144;
  const ringSpecs = [
    { y: 0.0, r: 10.55 },
    { y: -0.18, r: 10.92 },
    { y: -0.56, r: 11.22 },
    { y: -1.16, r: 11.52 },
    { y: -1.92, r: 11.86 },
    { y: -2.82, r: 12.2 },
    { y: -3.78, r: 12.48 },
    { y: -4.85, r: 12.72 }
  ];

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const rng = mulberry32(3742);
  const color = new Color();
  const wet = new Color("#353a33");
  const stone = new Color("#a19a8a");
  const moss = new Color("#6d7554");

  const rings = [];
  for (let ri = 0; ri < ringSpecs.length; ri++) {
    const spec = ringSpecs[ri];
    const ring = [];
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const wobble =
        Math.sin(a * 3 + 1.1) * 0.42 +
        Math.sin(a * 7 + 2.4) * 0.21 +
        Math.sin(a * 13 - 0.7) * 0.11 +
        Math.sin(a * 23 + 4.7) * 0.055;
      const shelf = Math.sin(a * 5 + ri * 1.9) * (0.12 + ri * 0.025);
      const r = spec.r + wobble + shelf + (rng() - 0.5) * 0.18;
      const y = BASE_Y + spec.y + (rng() - 0.5) * 0.12 + Math.sin(a * 4 + ri) * 0.06;
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uvs.push((s / segments) * 3.4, ri / (ringSpecs.length - 1) * 2.4);

      const topAmount = 1 - ri / (ringSpecs.length - 1);
      color.copy(stone).lerp(moss, topAmount * 0.4 + Math.sin(a * 8 + 1) * 0.04);
      color.lerp(wet, smoothstep(0.5, 1.0, ri / (ringSpecs.length - 1)) * 0.7);
      const variation = 0.86 + rng() * 0.26;
      colors.push(color.r * variation, color.g * variation, color.b * variation);
      ring.push(s + ri * (segments + 1));
    }
    rings.push(ring);
  }

  for (let ri = 0; ri < ringSpecs.length - 1; ri++) {
    for (let s = 0; s < segments; s++) {
      const a = rings[ri][s];
      const b = rings[ri][s + 1];
      const c = rings[ri + 1][s + 1];
      const d = rings[ri + 1][s];
      // Alternating diagonal breaks up the long vertical cliff facets.
      if ((s + ri) % 2 === 0) {
        indices.push(a, b, d, b, c, d);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildGroundGeometry() {
  const segments = 112;
  const rings = 25;
  const maxRadius = 10.32;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const rng = mulberry32(8651);

  const color = new Color();
  const grass = new Color("#68734d");
  const grassDark = new Color("#4b583c");
  const sand = new Color("#95886d");
  const moss = new Color("#849060");

  // Center vertex.
  positions.push(0, BASE_Y - 0.01, 0);
  uvs.push(0.5, 0.5);
  color.copy(grass).lerp(grassDark, 0.25);
  colors.push(color.r, color.g, color.b);

  for (let ri = 1; ri <= rings; ri++) {
    const t = ri / rings;
    const radius = Math.pow(t, 0.84) * maxRadius;
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const wobble = Math.sin(a * 5 + 0.8) * 0.14 + Math.sin(a * 11 - 1.2) * 0.07;
      const r = radius + wobble * t;
      const edge = smoothstep(0.42, 1.0, t);
      const bumps =
        Math.sin(a * 4.2 + 1.1) * 0.13 +
        Math.sin(a * 8.7 - 0.6) * 0.05 +
        Math.sin(radius * 1.7 + a * 3.0) * 0.045;
      const y = BASE_Y - 0.01 + bumps * edge - smoothstep(0.86, 1.0, t) * 0.23;
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uvs.push(Math.cos(a) * r / (maxRadius * 2) + 0.5, Math.sin(a) * r / (maxRadius * 2) + 0.5);

      const patch = Math.sin(a * 3.1 + ri) * 0.5 + 0.5;
      color.copy(grass).lerp(grassDark, patch * 0.4);
      color.lerp(moss, Math.sin(radius * 2.1) * 0.18 + 0.18);
      color.lerp(sand, smoothstep(0.7, 0.99, t) * (0.31 + rng() * 0.19));
      const variation = 0.93 + rng() * 0.13;
      colors.push(color.r * variation, color.g * variation, color.b * variation);
    }
  }

  // Ring 0 (center fan).
  for (let s = 0; s < segments; s++) {
    indices.push(0, 1 + s, 1 + ((s + 1) % segments));
  }
  // Quad rings.
  for (let ri = 1; ri < rings; ri++) {
    const start = 1 + (ri - 1) * segments;
    const next = start + segments;
    for (let s = 0; s < segments; s++) {
      const sn = (s + 1) % segments;
      indices.push(start + s, next + s, start + sn);
      indices.push(start + sn, next + s, next + sn);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createGravelRibbon(textures) {
  const count = 26;
  const points = [];
  const control = [
    new Vector3(-5.05, 0, 5.78),
    new Vector3(-5.42, 0, 6.42),
    new Vector3(-5.24, 0, 7.08),
    new Vector3(-4.96, 0, 7.62),
    new Vector3(-4.62, 0, 8.05)
  ];
  // Catmull-Rom-ish interpolation without pulling in a curve class.
  function catmull(t, p0, p1, p2, p3) {
    const t2 = t * t;
    const t3 = t2 * t;
    const result = new Vector3();
    const a = t;
    const b = t2;
    const c = t3;
    const x = 0.5 * (
      2 * p1.x +
      (-p0.x + p2.x) * a +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * b +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * c
    );
    const y = 0.5 * (
      2 * p1.y +
      (-p0.y + p2.y) * a +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * b +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * c
    );
    const z = 0.5 * (
      2 * p1.z +
      (-p0.z + p2.z) * a +
      (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * b +
      (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * c
    );
    result.set(x, y, z);
    return result;
  }
  const rng = mulberry32(427);
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < count; i++) {
    const ft = (i / (count - 1)) * (control.length - 1);
    const seg = Math.min(Math.floor(ft), control.length - 2);
    const lt = ft - seg;
    const p = catmull(
      lt,
      control[Math.max(0, seg - 1)],
      control[seg],
      control[seg + 1],
      control[Math.min(control.length - 1, seg + 2)]
    );
      const width = 0.42 + Math.sin(i * 0.65) * 0.09 + rng() * 0.09;
    // Direction from neighbours.
    const fi = Math.min(count - 1, i + 1);
    const bi = Math.max(0, i - 1);
    const ftA = (fi / (count - 1)) * (control.length - 1);
    const ftB = (bi / (count - 1)) * (control.length - 1);
    const segA = Math.min(Math.floor(ftA), control.length - 2);
    const segB = Math.min(Math.floor(ftB), control.length - 2);
    const pa = catmull(ftA - segA, control[Math.max(0, segA - 1)], control[segA], control[segA + 1], control[Math.min(control.length - 1, segA + 2)]);
    const pb = catmull(ftB - segB, control[Math.max(0, segB - 1)], control[segB], control[segB + 1], control[Math.min(control.length - 1, segB + 2)]);
    const dir = pa.clone().sub(pb).normalize();
    const side = new Vector3(-dir.z, 0, dir.x);
    const y = BASE_Y + 0.008 + Math.sin(i * 0.3) * 0.006;
    positions.push(
      p.x + side.x * width, y, p.z + side.z * width,
      p.x - side.x * width, y, p.z - side.z * width
    );
    uvs.push(0, i / count, 1, i / count);
    if (i > 0) {
      const base = i * 2;
      indices.push(base - 2, base, base - 1, base - 1, base, base + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({
    map: cloneTexture(textures.ground, 1.6, 1.6),
    color: new Color("#8a7d65"),
    roughness: 1,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function createSteppingStones(textures) {
  const group = new Group();
  const material = new MeshStandardMaterial({
    map: cloneTexture(textures.stone, 1.3, 1.3),
    color: new Color("#9c978b"),
    roughness: 0.92,
    flatShading: true
  });
  const rng = mulberry32(734);
  const control = [
    [-5.02, 5.95],
    [-5.34, 6.5],
    [-5.28, 7.05],
    [-5.08, 7.55],
    [-4.68, 8.1]
  ];
  for (let i = 0; i < 9; i++) {
    const t = i / 9;
    const idx = t * (control.length - 1);
    const a = Math.floor(idx);
    const b = Math.min(control.length - 1, a + 1);
    const f = idx - a;
    const x = control[a][0] * (1 - f) + control[b][0] * f;
    const z = control[a][1] * (1 - f) + control[b][1] * f;
    const stone = new Mesh(
      makeRockGeometry(300 + i, 1, 0.18),
      material
    );
    stone.scale.set(rng() * 0.28 + 0.36, 0.075 + rng() * 0.035, rng() * 0.22 + 0.3);
    stone.rotation.y = rng() * Math.PI;
    stone.position.set(x + (rng() - 0.5) * 0.18, BASE_Y + 0.055, z + (rng() - 0.5) * 0.18);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }
  return group;
}

function addMossTerrace(parent, mats, spec) {
  const rng = mulberry32(spec.seed);
  const geometry = new CylinderGeometry(1, 1.12, 1, 20, 1, false);
  geometry.rotateY(spec.rot || 0);
  const terrace = new Mesh(geometry, mats.terrace);
  terrace.scale.set(spec.rx, spec.h, spec.rz);
  terrace.position.set(spec.x, BASE_Y - 0.06 + spec.h * 0.5, spec.z);
  terrace.castShadow = true;
  terrace.receiveShadow = true;
  parent.add(terrace);

  const topY = BASE_Y - 0.06 + spec.h;
  const cap = new Mesh(new CircleGeometry(1, 26), mats.moss);
  cap.rotation.x = -Math.PI / 2;
  cap.position.set(spec.x, topY + 0.008, spec.z);
  cap.scale.set(spec.rx * 0.975, spec.rz * 0.975, 1);
  cap.receiveShadow = true;
  parent.add(cap);

  // A broken collar of boulders hides the cylinder edge.
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + rng() * 0.28;
    const rock = new Mesh(mats.boulderGeometry, mats.stone);
    const size = 0.28 + rng() * 0.38;
    rock.scale.set(size * (0.8 + rng() * 0.7), size * (0.55 + rng() * 0.5), size * (0.8 + rng() * 0.5));
    rock.position.set(
      spec.x + Math.cos(a) * spec.rx * 0.96,
      topY - 0.18 - rng() * 0.36,
      spec.z + Math.sin(a) * spec.rz * 0.96
    );
    rock.rotation.set(rng() * 0.7, rng() * Math.PI, rng() * 0.7);
    rock.castShadow = true;
    rock.receiveShadow = true;
    parent.add(rock);
  }

  // Horizontal beds of stone turn each terrace edge into readable strata.
  const bands = spec.h > 1.2 ? 2 : 1;
  for (let band = 0; band < bands; band++) {
    const fraction = bands === 2 ? 0.35 + band * 0.3 : 0.42;
    const taper = 1.12 - 0.12 * fraction;
    const y = BASE_Y - 0.06 + spec.h * fraction;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + rng() * 0.32;
      const stone = new Mesh(mats.boulderGeometry, mats.stone);
      const size = 0.34 + rng() * 0.32;
      stone.scale.set(size * 1.9, size * 0.42, size * 0.7);
      stone.position.set(
        spec.x + Math.cos(a) * spec.rx * taper,
        y + (rng() - 0.5) * 0.12,
        spec.z + Math.sin(a) * spec.rz * taper
      );
      stone.rotation.set((rng() - 0.5) * 0.2, a + Math.PI / 2, (rng() - 0.5) * 0.2);
      stone.castShadow = true;
      stone.receiveShadow = true;
      parent.add(stone);
    }
  }

  // Soft moss cushions spill over the stone lip.
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const r = 0.55 + rng() * 0.38;
    const tuft = new Mesh(mats.tuftGeometry, rng() > 0.45 ? mats.moss : mats.pineDark);
    const size = 0.22 + rng() * 0.28;
    tuft.scale.set(size * 1.35, size * 0.4, size);
    tuft.position.set(spec.x + Math.cos(a) * spec.rx * r, topY + 0.035, spec.z + Math.sin(a) * spec.rz * r);
    tuft.rotation.y = rng() * Math.PI;
    tuft.receiveShadow = true;
    parent.add(tuft);
  }

  return topY;
}

function addFallSheet(parent, mats, {
  x, zTop, zBottom, yTop, yBottom, width, bulge = 0.06
}) {
  const rows = 7;
  const cols = 3;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const y = yTop + (yBottom - yTop) * t;
    const z = zTop + (zBottom - zTop) * t + Math.sin(t * Math.PI) * bulge;
    const half = width * (0.72 + t * 0.34) * 0.5;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      positions.push(x + (u - 0.5) * 2 * half, y, z + Math.sin(u * Math.PI) * 0.025);
      uvs.push(u * 1.15, (1 - t) * 1.65);
    }
    if (r > 0) {
      for (let c = 0; c < cols; c++) {
        const a = (r - 1) * (cols + 1) + c;
        const b = a + 1;
        const d = r * (cols + 1) + c;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const sheet = new Mesh(geometry, mats.waterfall);
  sheet.renderOrder = 3;
  parent.add(sheet);

  // Wet lip and flanking boulders tie the sheet into the rock instead of
  // letting it float over the terrace like a slab of ice.
  const lip = new Mesh(mats.boulderGeometry, mats.stone);
  lip.scale.set(width * 0.72, Math.max(0.16, width * 0.17), 0.3);
  lip.position.set(x, yTop - 0.02, zTop + 0.03);
  lip.rotation.set(0.08, 0.35, 0);
  lip.castShadow = true;
  lip.receiveShadow = true;
  parent.add(lip);
  for (const side of [-1, 1]) {
    const flank = new Mesh(mats.boulderGeometry, mats.stone);
    flank.scale.set(width * 0.28, width * 0.34, 0.24);
    flank.position.set(x + side * width * 0.6, (yTop + yBottom) * 0.5, (zTop + zBottom) * 0.5 + 0.06);
    flank.rotation.set(0.2, side * 0.7, side * 0.1);
    flank.castShadow = true;
    flank.receiveShadow = true;
    parent.add(flank);
    const baseRock = new Mesh(mats.boulderGeometry, mats.stone);
    baseRock.scale.set(width * 0.34, width * 0.24, 0.28);
    baseRock.position.set(x + side * width * 0.56, yBottom + 0.06, zBottom + 0.1);
    baseRock.rotation.set(0.25, side * 1.1, side * 0.15);
    baseRock.castShadow = true;
    baseRock.receiveShadow = true;
    parent.add(baseRock);
  }

  const foam = createGlowSprite(mats.textures.foam, {
    color: "#e7fbf6",
    scale: width * 1.65,
    opacity: 0.34
  });
  foam.position.set(x, yBottom + 0.08, zBottom + 0.1);
  parent.add(foam);
  mats.foams.push({ sprite: foam, base: 0.34 });

  // A pair of soft mist puffs breaks the hard vertical edges of the sheet.
  for (const t of [0.38, 0.72]) {
    const mist = createGlowSprite(mats.textures.foam, {
      color: "#d9f2ec",
      scale: width * (0.5 + t * 0.3),
      opacity: 0.1
    });
    mist.position.set(
      x + Math.sin(t * 9.1) * width * 0.12,
      yTop + (yBottom - yTop) * t,
      zTop + (zBottom - zTop) * t + 0.1
    );
    parent.add(mist);
    mats.foams.push({ sprite: mist, base: 0.1 });
  }

  return sheet;
}

function buildStreamGeometry(curve, width, yOffset = 0) {
  const count = 24;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = new Vector3(-tangent.z, 0, tangent.x).normalize();
    const taper = 0.72 + Math.sin(t * Math.PI) * 0.34;
    const w = width * taper * 0.5;
    positions.push(
      p.x + side.x * w, p.y + yOffset, p.z + side.z * w,
      p.x - side.x * w, p.y + yOffset, p.z - side.z * w
    );
    uvs.push(0, t * 3.4, 1, t * 3.4);
    if (i > 0) {
      const base = i * 2;
      indices.push(base - 2, base, base - 1, base - 1, base, base + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addPine(parent, mats, x, z, baseY, scale, seed, leanX = 0, leanZ = 0) {
  const rng = mulberry32(seed);
  const base = new Vector3(x, baseY, z);
  const top = new Vector3(x + leanX, baseY + 3.05 * scale, z + leanZ);
  let previous = base.clone();
  for (let i = 1; i <= 3; i++) {
    const t = i / 3;
    const point = new Vector3(
      base.x + (top.x - base.x) * t + Math.sin(t * 4 + seed) * 0.08 * scale,
      base.y + (top.y - base.y) * t,
      base.z + (top.z - base.z) * t + Math.cos(t * 3 + seed) * 0.06 * scale
    );
    const dir = point.clone().sub(previous);
    const length = dir.length();
    const trunk = new Mesh(mats.trunkGeometry, mats.bark);
    trunk.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
    trunk.scale.set(scale * (0.8 - t * 0.28), length, scale * (0.8 - t * 0.28));
    trunk.position.copy(previous).add(point).multiplyScalar(0.5);
    trunk.castShadow = true;
    parent.add(trunk);
    previous = point;
  }

  // Flat, wind-combed needle pads, rising in irregular tiers.
  const levels = [0.38, 0.54, 0.69, 0.82, 0.92];
  for (let l = 0; l < levels.length; l++) {
    const t = levels[l];
    const cx = base.x + (top.x - base.x) * t;
    const cy = base.y + (top.y - base.y) * t;
    const cz = base.z + (top.z - base.z) * t;
    const branches = l < 3 ? 4 : 3;
    const offset = rng() * Math.PI * 2;
    for (let b = 0; b < branches; b++) {
      const angle = offset + (b / branches) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const extent = (0.68 + rng() * 0.46) * scale * (1.15 - t * 0.62);
      const end = new Vector3(cx + Math.cos(angle) * extent, cy + 0.035 * scale, cz + Math.sin(angle) * extent);
      const start = new Vector3(cx, cy, cz);
      const dir = end.clone().sub(start);
      const branch = new Mesh(mats.branchGeometry, mats.bark);
      branch.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
      branch.scale.set(scale * 0.5, dir.length(), scale * 0.5);
      branch.position.copy(start).add(end).multiplyScalar(0.5);
      parent.add(branch);

      const pad = new Mesh(mats.padGeometry, l % 2 ? mats.pineDark : mats.pine);
      pad.scale.set(extent * (0.95 + rng() * 0.2), 0.13 * scale, extent * (0.5 + rng() * 0.14));
      pad.position.copy(end).add(new Vector3(0, 0.05 * scale, 0));
      pad.rotation.y = angle;
      pad.castShadow = true;
      pad.receiveShadow = true;
      parent.add(pad);

      const topPad = new Mesh(mats.padGeometry, mats.pineDark);
      topPad.scale.set(extent * 0.6, 0.1 * scale, extent * 0.4);
      topPad.position.copy(end).add(new Vector3(
        Math.cos(angle) * extent * 0.22,
        0.1 * scale,
        Math.sin(angle) * extent * 0.22
      ));
      topPad.rotation.y = angle + 0.4;
      parent.add(topPad);
    }
  }

  for (let i = 0; i < 3; i++) {
    const crown = new Mesh(mats.padGeometry, i === 1 ? mats.pine : mats.pineDark);
    const size = (0.4 + rng() * 0.22) * scale;
    crown.scale.set(size * 1.35, 0.15 * scale, size);
    crown.position.set(
      top.x + (rng() - 0.5) * 0.32 * scale,
      top.y - 0.05 + i * 0.09 * scale,
      top.z + (rng() - 0.5) * 0.32 * scale
    );
    crown.rotation.y = rng() * Math.PI;
    crown.castShadow = true;
    parent.add(crown);
  }
}

function addStoneLantern(parent, mats, x, z, baseY, scale = 1) {
  const root = new Group();
  root.position.set(x, baseY, z);
  root.scale.setScalar(scale);

  const base = new Mesh(new BoxGeometry(0.48, 0.14, 0.48), mats.lanternStone);
  base.position.y = 0.07;
  root.add(base);

  const stem = new Mesh(new CylinderGeometry(0.085, 0.11, 0.32, 8), mats.lanternStone);
  stem.position.y = 0.3;
  root.add(stem);

  const tray = new Mesh(new BoxGeometry(0.38, 0.06, 0.38), mats.lanternStone);
  tray.position.y = 0.47;
  root.add(tray);

  const paper = new Mesh(new BoxGeometry(0.25, 0.25, 0.25), mats.lanternPaper);
  paper.position.y = 0.63;
  root.add(paper);

  const core = new Mesh(new BoxGeometry(0.1, 0.17, 0.1), mats.lanternCore);
  core.position.y = 0.63;
  root.add(core);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new Mesh(new BoxGeometry(0.045, 0.3, 0.045), mats.lanternStone);
      post.position.set(sx * 0.145, 0.63, sz * 0.145);
      root.add(post);
    }
  }

  const cap = new Mesh(new BoxGeometry(0.4, 0.06, 0.4), mats.lanternStone);
  cap.position.y = 0.795;
  root.add(cap);

  const roof = new Mesh(new ConeGeometry(0.34, 0.2, 4, 1), mats.lanternStone);
  roof.position.y = 0.92;
  roof.rotation.y = Math.PI / 4;
  root.add(roof);

  const finial = new Mesh(new CylinderGeometry(0.03, 0.05, 0.11, 6), mats.lanternStone);
  finial.position.y = 1.06;
  root.add(finial);

  const glow = createGlowSprite(mats.textures.glow, {
    color: "#ffb46c",
    scale: 1.05,
    opacity: 0.4
  });
  glow.position.y = 0.64;
  root.add(glow);
  mats.lanternGlows.push({ sprite: glow, base: 0.4 });

  root.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  parent.add(root);
}

function createTerracedGarden(textures) {
  const group = new Group();
  group.name = "layered-garden";

  const mats = {
    textures,
    terrace: createRockMaterial(textures, { color: "#847c6b", mapRepeat: [2.6, 1.3] }),
    stone: createRockMaterial(textures, { color: "#9b9280", mapRepeat: [1.5, 1.5] }),
    moss: new MeshStandardMaterial({
      map: cloneTexture(textures.ground, 1.9, 1.9),
      color: new Color("#687c4c"),
      roughness: 1
    }),
    pine: new MeshStandardMaterial({ color: "#37503c", roughness: 0.94, flatShading: true }),
    pineDark: new MeshStandardMaterial({ color: "#273d30", roughness: 0.96, flatShading: true }),
    bark: new MeshStandardMaterial({ color: "#514233", roughness: 1, flatShading: true }),
    waterBed: new MeshStandardMaterial({
      color: new Color("#4f5a50"),
      roughness: 1,
      flatShading: true
    }),
    water: new MeshStandardMaterial({
      color: new Color("#679d99"),
      roughness: 0.16,
      metalness: 0.2,
      transparent: true,
      opacity: 0.78,
      side: DoubleSide
    }),
    pad: new MeshStandardMaterial({ color: "#4a6c48", roughness: 0.9, side: DoubleSide }),
    lanternStone: createRockMaterial(textures, { color: "#918b7c", mapRepeat: [0.7, 0.7] }),
    lanternPaper: new MeshBasicMaterial({ color: "#e77f55" }),
    lanternCore: new MeshBasicMaterial({ color: "#ffe1a8" }),
    boulderGeometry: makeRockGeometry(511, 1, 0.32),
    tuftGeometry: new IcosahedronGeometry(1, 1),
    trunkGeometry: new CylinderGeometry(0.055, 0.09, 1, 5),
    branchGeometry: new CylinderGeometry(0.032, 0.05, 1, 4),
    padGeometry: new IcosahedronGeometry(1, 1),
    foams: [],
    lanternGlows: []
  };

  const waterfallMap = cloneTexture(textures.waterfall, 1, 1.55);
  mats.waterfall = new MeshBasicMaterial({
    map: waterfallMap,
    color: new Color("#8fc3bd"),
    transparent: true,
    opacity: 0.82,
    side: DoubleSide,
    depthWrite: false
  });
  waterfallMap.offset.set(0, 0);

  // Three stepped shoulders on the seaward left flank, linked by falling water.
  const upperTop = addMossTerrace(group, mats, {
    x: -7.0, z: -2.6, rx: 2.0, rz: 1.5, h: 2.45, rot: -0.22, seed: 712
  });
  const middleTop = addMossTerrace(group, mats, {
    x: -6.7, z: -1.05, rx: 2.05, rz: 1.35, h: 1.9, rot: 0.18, seed: 821
  });
  const lowerTop = addMossTerrace(group, mats, {
    x: -6.3, z: 0.55, rx: 1.9, rz: 1.25, h: 1.25, rot: -0.1, seed: 932
  });

  // Shelves behind the cottage build a wooded skyline.
  const backTopA = addMossTerrace(group, mats, {
    x: -2.3, z: -6.6, rx: 3.35, rz: 2.1, h: 1.0, rot: 0.3, seed: 1041
  });
  const backTopB = addMossTerrace(group, mats, {
    x: 0.9, z: -8.0, rx: 2.75, rz: 1.8, h: 1.62, rot: -0.28, seed: 1153
  });
  const backTopC = addMossTerrace(group, mats, {
    x: 2.15, z: -6.15, rx: 2.2, rz: 1.75, h: 0.72, rot: 0.42, seed: 1267
  });

  // Low mossy shelves step the broad eastern apron down toward the cliff.
  // Three shallow retaining rings are enough to break the flat lawn without
  // crowding the tea-tower deck or the main stair.
  addMossTerrace(group, mats, {
    x: 6.8, z: 4.9, rx: 1.55, rz: 1.05, h: 0.34, rot: 0.4, seed: 1361
  });
  addMossTerrace(group, mats, {
    x: 5.7, z: 6.9, rx: 1.15, rz: 0.9, h: 0.22, rot: -0.3, seed: 1471
  });
  addMossTerrace(group, mats, {
    x: 4.5, z: 7.9, rx: 0.95, rz: 0.75, h: 0.18, rot: 0.8, seed: 1571
  });

  // Source basin on the top shelf.
  const source = new Mesh(new CircleGeometry(1, 18), mats.water);
  source.rotation.x = -Math.PI / 2;
  source.position.set(-7.15, upperTop + 0.025, -1.25);
  source.scale.set(0.72, 0.48, 1);
  group.add(source);

  addFallSheet(group, mats, {
    x: -6.94, zTop: -1.04, zBottom: -0.84, yTop: upperTop + 0.02, yBottom: middleTop - 0.01, width: 0.74, bulge: 0.06
  });
  addFallSheet(group, mats, {
    x: -6.55, zTop: 0.38, zBottom: 0.6, yTop: middleTop + 0.01, yBottom: lowerTop - 0.01, width: 0.92, bulge: 0.08
  });
  addFallSheet(group, mats, {
    x: -6.12, zTop: 1.9, zBottom: 2.22, yTop: lowerTop + 0.01, yBottom: BASE_Y + 0.12, width: 1.12, bulge: 0.1
  });

  // Collecting pool and the rill that carries water toward the cliff.
  const poolX = -5.95;
  const poolZ = 2.5;
  const poolBed = new Mesh(new CircleGeometry(1, 24), mats.waterBed);
  poolBed.rotation.x = -Math.PI / 2;
  poolBed.position.set(poolX, BASE_Y + 0.055, poolZ);
  poolBed.scale.set(1.28, 0.95, 1);
  group.add(poolBed);

  const pool = new Mesh(new CircleGeometry(1, 28), mats.water);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(poolX, BASE_Y + 0.09, poolZ);
  pool.scale.set(1.25, 0.92, 1);
  group.add(pool);

  const poolRng = mulberry32(1481);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + poolRng() * 0.2;
    const rock = new Mesh(mats.boulderGeometry, mats.stone);
    const size = 0.26 + poolRng() * 0.34;
    rock.scale.set(size * 1.2, size * 0.6, size);
    rock.position.set(
      poolX + Math.cos(a) * 1.32,
      BASE_Y + 0.09 + poolRng() * 0.06,
      poolZ + Math.sin(a) * 0.98
    );
    rock.rotation.set(poolRng() * 0.5, poolRng() * Math.PI, poolRng() * 0.5);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // A few lily pads catch the last light on the dark water.
  for (let i = 0; i < 4; i++) {
    const pad = new Mesh(new CircleGeometry(1, 9), mats.pad);
    pad.rotation.x = -Math.PI / 2;
    const a = poolRng() * Math.PI * 2;
    const r = poolRng() * 0.65;
    pad.position.set(poolX + Math.cos(a) * r, BASE_Y + 0.1, poolZ + Math.sin(a) * r * 0.7);
    pad.scale.setScalar(0.12 + poolRng() * 0.1);
    pad.rotation.z = poolRng() * Math.PI;
    group.add(pad);
  }

  const streamCurve = new CatmullRomCurve3([
    new Vector3(-5.92, BASE_Y + 0.075, 3.28),
    new Vector3(-6.05, BASE_Y + 0.072, 3.95),
    new Vector3(-6.24, BASE_Y + 0.07, 4.65),
    new Vector3(-6.48, BASE_Y + 0.068, 5.35),
    new Vector3(-6.7, BASE_Y + 0.064, 6.15),
    new Vector3(-6.86, BASE_Y + 0.06, 7.05),
    new Vector3(-6.94, BASE_Y + 0.055, 8.05)
  ]);
  const streamBed = new Mesh(buildStreamGeometry(streamCurve, 1.15, -0.035), mats.waterBed);
  streamBed.receiveShadow = true;
  group.add(streamBed);
  const stream = new Mesh(buildStreamGeometry(streamCurve, 0.58, 0.012), mats.water);
  stream.receiveShadow = true;
  group.add(stream);

  // Rough stones line the rill.
  const streamRng = mulberry32(1597);
  for (let i = 0; i < 9; i++) {
    const t = 0.04 + (i / 9) * 0.86;
    const p = streamCurve.getPointAt(t);
    const tangent = streamCurve.getTangentAt(t);
    const side = new Vector3(-tangent.z, 0, tangent.x).normalize();
    for (const sign of [-1, 1]) {
      const rock = new Mesh(mats.boulderGeometry, mats.stone);
      const size = 0.2 + streamRng() * 0.25;
      rock.scale.set(size, size * 0.55, size * 0.85);
      rock.position.set(
        p.x + side.x * (0.42 + streamRng() * 0.16) * sign,
        BASE_Y + 0.07,
        p.z + side.z * (0.42 + streamRng() * 0.16) * sign
      );
      rock.rotation.set(streamRng() * 0.6, streamRng() * Math.PI, streamRng() * 0.6);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }
  }

  // A small arched stone bridge crosses the rill.
  const bridgeX = -6.38;
  const bridgeZ = 4.92;
  const bridgeDeck = new Group();
  const deckSlabs = [
    { dx: -0.54, y: 0.2, w: 0.58 },
    { dx: 0, y: 0.27, w: 0.6 },
    { dx: 0.54, y: 0.2, w: 0.58 }
  ];
  for (const slab of deckSlabs) {
    const mesh = new Mesh(new BoxGeometry(slab.w, 0.1, 0.96), mats.stone);
    mesh.position.set(slab.dx, slab.y, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bridgeDeck.add(mesh);
  }
  for (const sx of [-0.72, 0.72]) {
    const abutment = new Mesh(new BoxGeometry(0.24, 0.28, 1.02), mats.lanternStone);
    abutment.position.set(sx, 0.12, 0);
    abutment.castShadow = true;
    bridgeDeck.add(abutment);
  }
  for (const sz of [-0.45, 0.45]) {
    for (const sx of [-0.58, 0.58]) {
      const post = new Mesh(new BoxGeometry(0.09, 0.48, 0.09), mats.lanternStone);
      post.position.set(sx, 0.48, sz);
      post.castShadow = true;
      bridgeDeck.add(post);
    }
    const rail = new Mesh(new BoxGeometry(1.28, 0.07, 0.1), mats.lanternStone);
    rail.position.set(0, 0.67, sz);
    rail.castShadow = true;
    bridgeDeck.add(rail);
  }
  bridgeDeck.position.set(bridgeX, BASE_Y, bridgeZ);
  group.add(bridgeDeck);

  // Flat approach stones on both sides.
  for (let i = 0; i < 3; i++) {
    const stone = new Mesh(mats.boulderGeometry, mats.stone);
    stone.scale.set(0.34, 0.1, 0.3);
    stone.position.set(-5.42 - i * 0.22, BASE_Y + 0.13, 4.95 + (i - 1) * 0.18);
    stone.rotation.y = i * 0.5;
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }
  for (let i = 0; i < 2; i++) {
    const stone = new Mesh(mats.boulderGeometry, mats.stone);
    stone.scale.set(0.32, 0.09, 0.28);
    stone.position.set(-7.24 - i * 0.24, BASE_Y + 0.1, 4.95 + (i - 0.5) * 0.2);
    stone.rotation.y = 1.1 + i * 0.4;
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // A mossy lookout ledge with a red-paper lantern at the stream mouth.
  const nook = new Mesh(new CircleGeometry(1, 22), mats.moss);
  nook.rotation.x = -Math.PI / 2;
  nook.position.set(-7.75, BASE_Y + 0.03, 5.0);
  nook.scale.set(1.25, 1.0, 1);
  nook.receiveShadow = true;
  group.add(nook);

  addStoneLantern(group, mats, -8.25, 5.42, BASE_Y + 0.04, 1.05);
  addStoneLantern(group, mats, -7.45, 0.9, lowerTop + 0.01, 0.85);

  // Pines frame the waterfall and break the roofline behind the house.
  addPine(group, mats, -8.0, -3.05, upperTop, 1.05, 1703, 0.25, -0.2);
  addPine(group, mats, -6.0, -3.55, upperTop, 0.8, 1811, -0.2, 0.1);
  addPine(group, mats, -2.8, -6.85, backTopA, 1.15, 1913, -0.25, -0.1);
  addPine(group, mats, 0.7, -8.2, backTopB, 1.28, 2017, 0.18, 0.05);
  addPine(group, mats, 2.4, -6.25, backTopC, 0.84, 2111, -0.1, -0.2);

  const waterfallLoop = waterfallMap;
  return {
    group,
    update(dt, elapsed) {
      waterfallLoop.offset.y = (waterfallLoop.offset.y + dt * 0.42) % 1;
      for (const entry of mats.foams) {
        entry.sprite.material.opacity = entry.base * (0.72 + 0.28 * Math.sin(elapsed * 3.1 + entry.sprite.position.z * 5));
      }
      for (const entry of mats.lanternGlows) {
        entry.sprite.material.opacity = entry.base * (0.9 + 0.1 * Math.sin(elapsed * 2.2 + entry.sprite.position.x));
      }
    }
  };
}

export function createTerrain(scene, textures) {
  const group = new Group();
  group.name = "cliff-island";

  const cliffMaterial = new MeshStandardMaterial({
    map: cloneTexture(textures.rock, 3.4, 2.4),
    bumpMap: cloneTexture(textures.rock, 3.4, 2.4, false),
    bumpScale: 0.18,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
    flatShading: true
  });
  const cliff = new Mesh(buildCliffGeometry(), cliffMaterial);
  cliff.castShadow = true;
  cliff.receiveShadow = true;
  group.add(cliff);

  const groundMaterial = new MeshStandardMaterial({
    map: cloneTexture(textures.ground, 2.2, 2.2),
    bumpMap: cloneTexture(textures.ground, 2.2, 2.2, false),
    bumpScale: 0.05,
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    side: DoubleSide
  });
  const ground = new Mesh(buildGroundGeometry(), groundMaterial);
  ground.receiveShadow = true;
  ground.castShadow = true;
  group.add(ground);

  // A thin lip of dark moss catches the light at the cliff edge.
  const lip = new Mesh(
    new TorusGeometry(10.34, 0.07, 5, 120),
    new MeshStandardMaterial({ color: "#556043", roughness: 1 })
  );
  lip.rotation.x = Math.PI / 2;
  lip.position.y = BASE_Y - 0.015;
  lip.scale.set(1, 1, 0.97);
  group.add(lip);

  group.add(createGravelRibbon(textures));
  group.add(createSteppingStones(textures));

  const garden = createTerracedGarden(textures);
  group.add(garden.group);

  // Embedded rock outcrops break up the tidy silhouette.
  const outcropMaterial = createRockMaterial(textures, { color: "#8d8779", mapRepeat: [2, 1.4] });
  const rng = mulberry32(117);
  const outcropGeometry = makeRockGeometry(88, 1, 0.35);
  for (let i = 0; i < 14; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 7.3 + rng() * 2.4;
    const rock = new Mesh(outcropGeometry, outcropMaterial);
    const size = 0.35 + rng() * 0.65;
    rock.scale.set(size * (0.9 + rng() * 0.7), size * (0.5 + rng() * 0.4), size * (0.9 + rng() * 0.5));
    rock.position.set(Math.cos(angle) * radius, BASE_Y + 0.02, Math.sin(angle) * radius);
    rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  scene.add(group);
  return {
    group,
    cliff,
    ground,
    radius: ISLAND_RADIUS,
    update(dt, elapsed) {
      garden.update(dt, elapsed);
    }
  };
}