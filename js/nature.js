import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3
} from "three";
import { BASE_Y } from "./config.js";
import { cloneTexture } from "./textures.js";
import { createRockMaterial } from "./terrain.js";
import { COVE, coveOuterRadius, coveSandY, stairSample } from "./coast.js";
import {
  makeRockGeometry,
  mulberry32,
  smoothstep
} from "./utils.js";

function groundYAt(x, z) {
  const r = Math.hypot(x, z);
  const edge = smoothstep(8.4, 10.28, r);
  const wobble =
    Math.sin(Math.atan2(z, x) * 4.2 + 1.1) * 0.13 +
    Math.sin(Math.atan2(z, x) * 8.7 - 0.6) * 0.05;
  return BASE_Y - 0.01 + wobble * edge * 0.65 - edge * 0.21;
}

// The western terraces, waterfall and rear pine shelves are dressed by the
// terrain module itself; keep the meadow from swallowing their stone edges.
function inGardenZone(x, z) {
  if (x > -9.4 && x < -3.7 && z > -4.6 && z < 4.35) return true;
  if (x > -9.2 && x < -4.6 && z >= 4.35 && z < 8.45) return true;
  if (x > -5.9 && x < 4.9 && z > -9.6 && z < -4.3) return true;
  return false;
}

function distanceToPath(x, z) {
  const points = [
    [-5.05, 5.78], [-5.42, 6.42], [-5.24, 7.08], [-4.96, 7.62], [-4.62, 8.05]
  ];
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    let t = ((x - x1) * dx + (z - z1) * dz) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    best = Math.min(best, Math.hypot(x - px, z - pz));
  }
  return best;
}

function blockedByHouse(x, z) {
  // House, porch and the lower terrace footprint, with a soffit margin.
  if (Math.abs(x) < 4.5 && z > -4.0 && z < 7.9) return true;
  if (x > -4.65 && x < -1.25 && z > 6.9 && z < 9.2) return true; // balcony apron
  if (Math.hypot(x - 6.1, z - 4.5) < 2.3) return true; // fire circle
  if (x > 3.9 && x < 8.15 && z > -2.95 && z < 2.75) return true; // tea tower + plinth
  if (Math.hypot(x + 4.55, z - 8.25) < 1.15) return true; // lookout
  if (Math.hypot(x + 4.82, z - 6.28) < 0.55) return true; // signpost
  return false;
}

function buildTuftGeometry(seed, palette = {}) {
  const rng = mulberry32(seed);
  const positions = [];
  const indices = [];
  const uvs = [];
  const colors = [];
  const blades = 7;
  const segments = 4;

  const baseColorA = new Color(palette.baseA || "#788357");
  const baseColorB = new Color(palette.baseB || "#a0a16d");

  for (let b = 0; b < blades; b++) {
    const angle = (b / blades) * Math.PI * 2 + rng() * 0.7;
    const height = 0.65 + rng() * 0.55;
    const width = 0.032 + rng() * 0.018;
    const bend = (rng() - 0.5) * 0.4;
    const bendZ = (rng() - 0.5) * 0.3;
    const offsetX = Math.cos(angle) * (0.01 + rng() * 0.08);
    const offsetZ = Math.sin(angle) * (0.01 + rng() * 0.08);
    const start = positions.length / 3;
    const mix = rng();
    const color = baseColorA.clone().lerp(baseColorB, mix);

    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const taper = 1 - Math.pow(t, 1.7) * 0.96;
      const px = (Math.cos(angle) * width + bend * t * t) * taper * 0.5;
      const pz = (Math.sin(angle) * width + bendZ * t * t) * taper * 0.5;
      const y = height * t;
      const x = offsetX + Math.cos(angle) * (bend * t * t) * 0.7;
      const z = offsetZ + Math.sin(angle) * (bendZ * t * t) * 0.7;
      positions.push(x + px, y, z + pz);
      positions.push(x - px, y, z - pz);
      uvs.push(0, t, 1, t);
      colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }
    for (let s = 0; s < segments; s++) {
      const a = start + s * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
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

function createWindMaterial(cacheKey = "grass-wind-v2") {
  const material = new MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    side: DoubleSide
  });
  const windUniform = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      float bladeStiffness = clamp(position.y, 0.0, 1.0);
      bladeStiffness *= bladeStiffness;
      #ifdef USE_INSTANCING
        float phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
      #else
        float phase = 0.0;
      #endif
      transformed.x += sin(uWindTime * 1.45 + phase) * 0.075 * bladeStiffness;
      transformed.z += cos(uWindTime * 1.12 + phase * 1.37) * 0.052 * bladeStiffness;`
    );
  };
  material.customProgramCacheKey = () => cacheKey;
  return { material, windUniform };
}

function createGrass(scene, count = 640) {
  const geometry = buildTuftGeometry(664);
  const { material, windUniform } = createWindMaterial();

  const mesh = new InstancedMesh(geometry, material, count);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const rng = mulberry32(5021);
  const dummy = new Object3D();
  const color = new Color();
  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 12) {
    attempts++;
    const a = rng() * Math.PI * 2;
    const radius = 3.55 + Math.sqrt(rng()) * 6.75;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    if (blockedByHouse(x, z)) continue;
    if (distanceToPath(x, z) < 0.62) continue;
    if (inGardenZone(x, z)) continue;
    if (z > 1.5 && Math.abs(x) < 2.1) continue;
    const y = groundYAt(x, z);
    const scale = 0.55 + rng() * 1.18;
    dummy.position.set(x, y - 0.015, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(scale * (0.75 + rng() * 0.4), scale, scale * (0.75 + rng() * 0.4));
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    color.setHSL(0.18 + rng() * 0.06, 0.22 + rng() * 0.14, 0.32 + rng() * 0.18);
    mesh.setColorAt(placed, color);
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  return { mesh, windUniform };
}

const DUNE_POOLS = [
  { angle: 131 * (Math.PI / 180), radius: 13.25, clear: 2.05 },
  { angle: 157 * (Math.PI / 180), radius: 13.9, clear: 1.65 }
];

function distanceToStairs(x, z) {
  let best = Infinity;
  for (let i = 0; i <= 32; i++) {
    const p = stairSample(i / 32);
    best = Math.min(best, Math.hypot(x - p.x, z - p.z));
  }
  return best;
}

function distanceToSteppingPath(x, z) {
  let best = Infinity;
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const angle = (154 + u * 13) * (Math.PI / 180);
    const radius = 13.1 + u * 0.55;
    best = Math.min(best, Math.hypot(x - Math.cos(angle) * radius, z - Math.sin(angle) * radius));
  }
  return best;
}

function createDuneGrass(scene, count = 150) {
  const geometry = buildTuftGeometry(9317, { baseA: "#8d8452", baseB: "#c5b37f" });
  const { material, windUniform } = createWindMaterial("dune-grass-wind-v1");
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const rng = mulberry32(6694);
  const dummy = new Object3D();
  const color = new Color();
  const lighthouseX = Math.cos(COVE.lighthouse.angle) * COVE.lighthouse.radius;
  const lighthouseZ = Math.sin(COVE.lighthouse.angle) * COVE.lighthouse.radius;
  const span = COVE.endAngle - COVE.startAngle;
  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 26) {
    attempts++;
    const angle = COVE.startAngle + 0.055 + rng() * (span - 0.11);
    const outer = coveOuterRadius(angle);
    const waterline = COVE.innerRadius + (outer - COVE.innerRadius) * (1.15 / 1.5);
    const minRadius = 12.35;
    const maxRadius = waterline - 0.75;
    if (maxRadius <= minRadius) continue;
    const radius = minRadius + Math.sqrt(rng()) * (maxRadius - minRadius);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (distanceToStairs(x, z) < 0.92) continue;
    if (distanceToSteppingPath(x, z) < 0.62) continue;
    if (Math.hypot(x - lighthouseX, z - lighthouseZ) < 2.6) continue;
    let blocked = false;
    for (const pool of DUNE_POOLS) {
      const px = Math.cos(pool.angle) * pool.radius;
      const pz = Math.sin(pool.angle) * pool.radius;
      if (Math.hypot(x - px, z - pz) < pool.clear) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    const y = coveSandY(angle, radius);
    const scale = 0.5 + rng() * 0.62;
    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(scale * (0.8 + rng() * 0.5), scale, scale * (0.8 + rng() * 0.5));
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    color.setHSL(0.115 + rng() * 0.045, 0.26 + rng() * 0.2, 0.5 + rng() * 0.2);
    mesh.setColorAt(placed, color);
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  return { mesh, windUniform };
}

function createWildflowers(scene, count = 170) {
  const rng = mulberry32(7113);
  const group = new Group();
  const stemGeometry = new CylinderGeometry(0.004, 0.006, 0.42, 4);
  stemGeometry.translate(0, 0.21, 0);
  const headGeometry = new IcosahedronGeometry(0.028, 0);
  const stemMaterial = new MeshStandardMaterial({ color: "#5b6b43", roughness: 1 });
  const headMaterial = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.82, flatShading: true });

  const stems = new InstancedMesh(stemGeometry, stemMaterial, count);
  const heads = new InstancedMesh(headGeometry, headMaterial, count);
  stems.castShadow = false;
  heads.castShadow = false;
  stems.receiveShadow = true;
  const dummy = new Object3D();
  const color = new Color();
  const flowerColors = ["#eadab9", "#d7b27b", "#d8a3ab", "#c8a9cf", "#f0e8d4", "#d18b6c"];
  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 20) {
    attempts++;
    const a = rng() * Math.PI * 2;
    const radius = 3.8 + Math.sqrt(rng()) * 6.3;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    if (blockedByHouse(x, z)) continue;
    if (distanceToPath(x, z) < 0.55) continue;
    if (inGardenZone(x, z)) continue;
    const y = groundYAt(x, z);
    const scale = 0.65 + rng() * 0.8;
    dummy.position.set(x, y, z);
    dummy.rotation.set((rng() - 0.5) * 0.12, rng() * Math.PI, (rng() - 0.5) * 0.1);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    stems.setMatrixAt(placed, dummy.matrix);
    const headDummy = new Object3D();
    headDummy.position.set(x + (rng() - 0.5) * 0.05, y + 0.42 * scale, z + (rng() - 0.5) * 0.05);
    headDummy.rotation.set(rng() * Math.PI, rng() * Math.PI, 0);
    headDummy.scale.set(0.8 + rng() * 0.6, 0.55 + rng() * 0.3, 0.8 + rng() * 0.6);
    headDummy.updateMatrix();
    heads.setMatrixAt(placed, headDummy.matrix);
    color.set(flowerColors[Math.floor(rng() * flowerColors.length)]);
    heads.setColorAt(placed, color);
    placed++;
  }
  stems.count = placed;
  heads.count = placed;
  stems.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  group.add(stems, heads);
  scene.add(group);
  return group;
}

function createShrubs(scene) {
  const group = new Group();
  const leafMaterials = [
    new MeshStandardMaterial({ color: "#536343", roughness: 0.95, flatShading: true }),
    new MeshStandardMaterial({ color: "#69764f", roughness: 0.95, flatShading: true }),
    new MeshStandardMaterial({ color: "#45553b", roughness: 0.95, flatShading: true })
  ];
  const geometry = new IcosahedronGeometry(1, 1);
  const rng = mulberry32(812);
  const specs = [
    [8.45, -2.5, 0.72], [5.5, 2.8, 0.7], [6.9, 6.2, 0.62],
    [-0.8, 8.9, 0.55], [-3.9, 8.2, 0.58], [8.35, 3.7, 0.6],
    [3.4, 6.4, 0.52], [-3.6, 4.4, 0.46]
  ];
  for (let s = 0; s < specs.length; s++) {
    const [x, z, scale] = specs[s];
    const y = groundYAt(x, z);
    const bush = new Group();
    bush.position.set(x, y, z);
    for (let i = 0; i < 5; i++) {
      const leaf = new Mesh(geometry, leafMaterials[(s + i) % leafMaterials.length]);
      leaf.position.set((rng() - 0.5) * 1.1 * scale, 0.18 + rng() * 0.55 * scale, (rng() - 0.5) * 1.0 * scale);
      leaf.scale.set(scale * (0.45 + rng() * 0.5), scale * (0.28 + rng() * 0.35), scale * (0.45 + rng() * 0.5));
      leaf.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      leaf.castShadow = i % 2 === 0;
      leaf.receiveShadow = true;
      bush.add(leaf);
    }
    // A few tiny berries / flowers.
    const berryMat = new MeshStandardMaterial({ color: s % 2 ? "#b98a96" : "#d4c6a0", roughness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const berry = new Mesh(new SphereGeometry(0.025, 5, 4), berryMat);
      berry.position.set((rng() - 0.5) * 1.1 * scale, 0.28 + rng() * 0.55 * scale, (rng() - 0.5) * 1.0 * scale);
      bush.add(berry);
    }
    group.add(bush);
  }
  scene.add(group);
  return group;
}

function createBoulders(scene, textures) {
  const group = new Group();
  const rng = mulberry32(1138);
  const geometries = [
    makeRockGeometry(71, 1, 0.32),
    makeRockGeometry(142, 1, 0.26),
    makeRockGeometry(913, 2, 0.2)
  ];
  const materials = [
    createRockMaterial(textures, { color: "#857f70", mapRepeat: [1.4, 1.1] }),
    createRockMaterial(textures, { color: "#716d61", mapRepeat: [1.1, 0.9] }),
    createRockMaterial(textures, { color: "#979080", mapRepeat: [1.8, 1.3] })
  ];
  const count = 32;
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    if (angle > COVE.startAngle - 0.04 && angle < COVE.endAngle + 0.04) continue;
    const radius = 10.85 + rng() * 2.45;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const size = 0.45 + Math.pow(rng(), 1.7) * 2.7;
    const rock = new Mesh(geometries[i % 3], materials[i % 3]);
    rock.scale.set(
      size * (0.75 + rng() * 0.8),
      size * (0.48 + rng() * 0.5),
      size * (0.75 + rng() * 0.7)
    );
    rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    const y = -0.35 + size * (0.35 + rng() * 0.34);
    rock.position.set(x, y, z);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Hero rocks frame the foreground away from the cove.
  for (const [x, z, s, rot] of [[9.4, 7.4, 1.9, 2.2], [6.8, 10.8, 1.35, 0.9], [11.6, 2.6, 1.1, 2.7]]) {
    const rock = new Mesh(geometries[1], materials[0]);
    rock.position.set(x, -0.1, z);
    rock.scale.set(s, s * 0.75, s * 0.9);
    rock.rotation.set(0.2, rot, 0.15);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  scene.add(group);
  return group;
}

function createFoamPatches(scene, textures) {
  const group = new Group();
  const material = new MeshBasicMaterial({
    map: textures.foam,
    color: new Color("#f6f1e4"),
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false
  });
  const rng = mulberry32(4444);
  const geometry = new PlaneGeometry(1, 1);
  for (let i = 0; i < 34; i++) {
    const angle = rng() * Math.PI * 2;
    // The cove builds its own foam along the sand waterline.
    if (angle > COVE.startAngle - 0.03 && angle < COVE.endAngle + 0.03) continue;
    const radius = 10.4 + rng() * 2.2;
    const patch = new Mesh(geometry, material);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rng() * Math.PI;
    patch.position.set(Math.cos(angle) * radius, 0.055 + rng() * 0.012, Math.sin(angle) * radius);
    patch.scale.set(1.7 + rng() * 2.8, 0.6 + rng() * 1.5, 1);
    group.add(patch);
  }
  group.userData.material = material;
  scene.add(group);
  return group;
}

function createFireflies(scene, textures) {
  const plateauCount = 74;
  const beachCount = 46;
  const stairCount = 30;
  const count = plateauCount + beachCount + stairCount;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);
  const rng = mulberry32(987);
  const coveSpan = COVE.endAngle - COVE.startAngle;
  for (let i = 0; i < count; i++) {
    let x;
    let y;
    let z;
    if (i < plateauCount) {
      const a = rng() * Math.PI * 2;
      const r = 3.9 + rng() * 6.1;
      x = Math.cos(a) * r;
      y = BASE_Y + 0.4 + rng() * 1.7;
      z = Math.sin(a) * r;
    } else if (i < plateauCount + beachCount) {
      const angle = COVE.startAngle + 0.06 + rng() * (coveSpan - 0.12);
      const outer = coveOuterRadius(angle);
      const waterline = COVE.innerRadius + (outer - COVE.innerRadius) * (1.15 / 1.5);
      const radius = 12.3 + Math.sqrt(rng()) * Math.max(0.2, waterline - 0.55 - 12.3);
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
      y = coveSandY(angle, radius) + 0.4 + rng() * 1.8;
    } else {
      const p = stairSample(rng());
      const outward = 0.2 + rng() * 1.05;
      x = p.x + Math.cos(p.angle) * outward + (rng() - 0.5) * 0.3;
      z = p.z + Math.sin(p.angle) * outward + (rng() - 0.5) * 0.3;
      y = p.y + 0.4 + rng() * 1.45;
    }
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    phases[i] = rng() * 100;
    sizes[i] = 0.04 + rng() * 0.055;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aPhase", new Float32BufferAttribute(phases, 1));
  geometry.setAttribute("aSize", new Float32BufferAttribute(sizes, 1));

  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uProjectionScale: { value: 1000 },
      uMap: { value: textures.glow }
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uProjectionScale;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * 0.5 + aPhase;
        p.x += sin(t * 1.17) * 0.28;
        p.y += sin(t * 1.93 + aPhase) * 0.2;
        p.z += cos(t * 0.93 + aPhase * 0.7) * 0.26;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uProjectionScale / max(-mv.z, 1.0);
        float blink = 0.22 + 0.78 * pow(max(sin(uTime * 1.1 + aPhase * 5.0), 0.0), 4.0);
        vAlpha = blink;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float alpha = tex.a * vAlpha * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(1.0, 0.75, 0.37, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  return points;
}

function branchBetween(start, end, radiusTop, radiusBottom, material) {
  const direction = new Vector3().subVectors(end, start);
  const length = direction.length();
  const mesh = new Mesh(new CylinderGeometry(radiusTop, radiusBottom, length, 7), material);
  mesh.position.copy(start).addScaledVector(direction, 0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.clone().normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createWindsweptTree(scene) {
  const group = new Group();
  group.position.set(8.75, groundYAt(8.75, -4.55), -4.55);
  group.rotation.y = 0.5;
  const bark = new MeshStandardMaterial({ color: "#5a4635", roughness: 0.98, flatShading: true });
  const foliageMaterials = [
    new MeshStandardMaterial({ color: "#3f5137", roughness: 0.94, flatShading: true }),
    new MeshStandardMaterial({ color: "#536445", roughness: 0.94, flatShading: true }),
    new MeshStandardMaterial({ color: "#34452f", roughness: 0.94, flatShading: true })
  ];

  const trunkPoints = [
    new Vector3(0, 0, 0),
    new Vector3(0.35, 1.25, 0.08),
    new Vector3(-0.15, 2.5, -0.15),
    new Vector3(0.65, 3.55, 0.1),
    new Vector3(0.1, 4.6, -0.1)
  ];
  for (let i = 0; i < trunkPoints.length - 1; i++) {
    group.add(branchBetween(trunkPoints[i], trunkPoints[i + 1], 0.11 - i * 0.014, 0.16 - i * 0.018, bark));
  }

  const rng = mulberry32(6161);
  const leafGeometry = new IcosahedronGeometry(1, 1);
  const canopy = new Group();
  group.add(canopy);
  // Wind-sheared horizontal boughs and pads.
  const boughs = [
    { at: 1.55, dir: [1.7, 0.55, 0.7], length: 2.0, drops: 3 },
    { at: 2.2, dir: [-1.7, 0.6, -0.4], length: 1.9, drops: 3 },
    { at: 2.85, dir: [1.45, 0.9, -0.7], length: 1.7, drops: 2 },
    { at: 3.4, dir: [-1.2, 0.7, 0.8], length: 1.5, drops: 2 },
    { at: 3.9, dir: [1.05, 0.75, 0.2], length: 1.3, drops: 2 },
    { at: 4.35, dir: [-0.75, 0.6, -0.5], length: 1.0, drops: 1 }
  ];
  for (let bi = 0; bi < boughs.length; bi++) {
    const b = boughs[bi];
    const start = new Vector3(0.2, b.at, 0);
    const end = new Vector3(b.dir[0], b.at + b.dir[1], b.dir[2]);
    group.add(branchBetween(start, end, 0.022, 0.07, bark));
    for (let d = 0; d < b.drops; d++) {
      const t = 0.42 + (d / Math.max(1, b.drops - 0.4)) * 0.65;
      const p = start.clone().lerp(end, t);
      const leaf = new Mesh(leafGeometry, foliageMaterials[(bi + d) % foliageMaterials.length]);
      leaf.position.copy(p);
      leaf.position.y += 0.18 + rng() * 0.12;
      leaf.scale.set(0.55 + rng() * 0.48, 0.28 + rng() * 0.22, 0.45 + rng() * 0.4);
      leaf.rotation.set(rng() * 2, rng() * 3, rng() * 2);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      canopy.add(leaf);
    }
  }
  // Crowning pads.
  for (let i = 0; i < 5; i++) {
    const leaf = new Mesh(leafGeometry, foliageMaterials[i % 3]);
    leaf.position.set((rng() - 0.5) * 1.5, 4.65 + rng() * 0.6, (rng() - 0.5) * 1.0);
    leaf.scale.set(0.65 + rng() * 0.5, 0.32 + rng() * 0.18, 0.55 + rng() * 0.4);
    leaf.castShadow = true;
    canopy.add(leaf);
  }

  scene.add(group);
  return { group, canopy };
}

export function createNature(scene, textures) {
  const group = new Group();
  group.name = "shore-nature";
  const grass = createGrass(scene, 660);
  const duneGrass = createDuneGrass(scene, 150);
  const flowers = createWildflowers(scene, 180);
  const shrubs = createShrubs(scene);
  const boulders = createBoulders(scene, textures);
  const foam = createFoamPatches(scene, textures);
  const fireflies = createFireflies(scene, textures);
  const tree = createWindsweptTree(scene);

  for (const object of [grass.mesh, duneGrass.mesh, flowers, shrubs, boulders, foam, fireflies, tree.group]) {
    scene.remove(object);
    group.add(object);
  }
  scene.add(group);

  let time = 0;
  const setProjectionScale = (scale) => {
    fireflies.material.uniforms.uProjectionScale.value = scale;
  };

  return {
    group,
    grass,
    duneGrass,
    foam,
    fireflies,
    tree,
    setProjectionScale,
    setFireflyAmount(value) {
      fireflies.material.uniforms.uOpacity.value = value;
      fireflies.visible = value > 0.01;
    },
    update(dt, elapsed) {
      time += dt;
      grass.windUniform.value = elapsed;
      duneGrass.windUniform.value = elapsed;
      fireflies.material.uniforms.uTime.value = elapsed;
      foam.userData.material.opacity = 0.17 + Math.sin(elapsed * 0.42) * 0.04;
      foam.rotation.y = elapsed * 0.004;
      tree.canopy.rotation.z = Math.sin(elapsed * 0.32) * 0.006;
      tree.canopy.rotation.x = Math.cos(elapsed * 0.27) * 0.005;
    }
  };
}