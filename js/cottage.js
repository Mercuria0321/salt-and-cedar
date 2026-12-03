import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Points,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3
} from "three";
import { BASE_Y } from "./config.js";
import { cloneTexture } from "./textures.js";
import { createGlowSprite, damp, dampAngle, makeRockGeometry, mulberry32 } from "./utils.js";

const UNIT_BOX = new BoxGeometry(1, 1, 1);

function box(parent, material, width, height, depth, x, y, z, {
  cast = false,
  receive = true,
  rotation = null,
  name = ""
} = {}) {
  const mesh = new Mesh(UNIT_BOX, material);
  mesh.scale.set(width, height, depth);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, material, radiusTop, radiusBottom, height, radialSegments, x, y, z, {
  cast = false,
  receive = true,
  rotation = null
} = {}) {
  const mesh = new Mesh(new CylinderGeometry(radiusTop, radiusBottom, height, radialSegments), material);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function makeSmoke(textures) {
  const count = 46;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const rng = mulberry32(9201);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rng() - 0.5) * 0.26;
    positions[i * 3 + 1] = (rng() - 0.5) * 0.12;
    positions[i * 3 + 2] = (rng() - 0.5) * 0.26;
    phases[i] = rng();
    speeds[i] = 0.016 + rng() * 0.018;
    sizes[i] = 0.14 + rng() * 0.28;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aPhase", new Float32BufferAttribute(phases, 1));
  geometry.setAttribute("aSpeed", new Float32BufferAttribute(speeds, 1));
  geometry.setAttribute("aSize", new Float32BufferAttribute(sizes, 1));

  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: textures.smoke },
      uColor: { value: new Color("#8e8173") },
      uOpacity: { value: 0.22 },
      uProjectionScale: { value: 900 },
      uWind: { value: new Vector3(-0.9, 0, 0.35) }
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uProjectionScale;
      uniform vec3 uWind;
      varying float vAlpha;

      void main() {
        float life = fract(aPhase + uTime * aSpeed);
        vec3 p = position;
        p.y += life * 4.6;
        p.x += sin(life * 6.0 + aPhase * 31.0) * 0.4 + uWind.x * life * life * 2.4;
        p.z += cos(life * 4.7 + aPhase * 21.0) * 0.35 + uWind.z * life * life * 2.0;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * mix(0.55, 2.0, life) * uProjectionScale / max(-mvPosition.z, 1.0);
        vAlpha = smoothstep(0.0, 0.16, life) * (1.0 - life);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float alpha = tex.a * vAlpha * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false
  });

  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

function makeLantern(materials, textures, scale = 1) {
  const group = new Group();
  const { brass, darkMetal, lanternGlass } = materials;
  // Wall bracket arm.
  box(group, darkMetal, 0.05, 0.05, 0.36, 0, 0.32, -0.18, { cast: false });
  box(group, darkMetal, 0.05, 0.25, 0.05, 0, 0.2, 0, { cast: false });
  cylinder(group, darkMetal, 0.009, 0.009, 0.2, 5, 0, 0.08, 0);
  // Lantern body.
  const body = new Group();
  body.position.set(0, -0.06, 0);
  body.scale.setScalar(scale);
  group.add(body);

  box(body, lanternGlass, 0.18, 0.24, 0.18, 0, 0, 0, { cast: false });
  for (const x of [-0.095, 0.095]) {
    for (const z of [-0.095, 0.095]) {
      box(body, darkMetal, 0.015, 0.27, 0.015, x, 0, z, { cast: false });
    }
  }
  box(body, darkMetal, 0.22, 0.024, 0.22, 0, 0.14, 0, { cast: false });
  box(body, darkMetal, 0.16, 0.018, 0.16, 0, -0.14, 0, { cast: false });
  const roof = new Mesh(new ConeGeometry(0.17, 0.1, 4), darkMetal);
  roof.position.y = 0.2;
  roof.rotation.y = Math.PI / 4;
  body.add(roof);
  // Flame.
  const flame = new Mesh(
    new SphereGeometry(0.035, 8, 6),
    materials.flameCore
  );
  flame.scale.y = 1.55;
  body.add(flame);
  const glow = createGlowSprite(textures.glow, { color: "#ffc078", scale: 0.85, opacity: 0.5 });
  glow.position.y = 0;
  body.add(glow);
  return { group, glow, flame, body };
}

function makeWindow(materials, textures, width = 1.15, height = 1.12, withBox = false) {
  const group = new Group();
  const { frame, glass, glow: glowMaterial, darkWood } = materials;

  // Deep dark-timber reveal, then a teal inner sash: the layered window
  // surround is what makes the facade read as new Chinese rather than cabin.
  box(group, darkWood, width + 0.34, 0.13, 0.18, 0, height / 2 + 0.13, -0.03, { cast: true });
  box(group, darkWood, width + 0.34, 0.11, 0.18, 0, -height / 2 - 0.13, -0.03, { cast: true });
  box(group, darkWood, 0.13, height + 0.36, 0.18, -width / 2 - 0.12, 0, -0.03, { cast: true });
  box(group, darkWood, 0.13, height + 0.36, 0.18, width / 2 + 0.12, 0, -0.03, { cast: true });

  box(group, frame, width + 0.08, 0.07, 0.1, 0, height / 2 + 0.035, 0.02, { cast: false });
  box(group, frame, width + 0.08, 0.07, 0.1, 0, -height / 2 - 0.035, 0.02, { cast: false });
  box(group, frame, 0.07, height + 0.08, 0.1, -width / 2 - 0.035, 0, 0.02, { cast: false });
  box(group, frame, 0.07, height + 0.08, 0.1, width / 2 + 0.035, 0, 0.02, { cast: false });

  // Warm paper behind the glass.
  const paper = new Mesh(new PlaneGeometry(width - 0.04, height - 0.04), materials.latticePaper);
  paper.position.z = -0.02;
  group.add(paper);

  const glassMesh = new Mesh(new PlaneGeometry(width - 0.06, height - 0.06), glass);
  glassMesh.position.z = 0.015;
  group.add(glassMesh);

  const glow = new Mesh(new PlaneGeometry(width - 0.08, height - 0.08), glowMaterial);
  glow.position.z = -0.16;
  group.add(glow);

  // Lattice: three verticals and four horizontals, each with a fine shadow line.
  for (let i = 1; i <= 3; i++) {
    const x = -width / 2 + (width * i) / 4;
    box(group, frame, 0.032, height - 0.04, 0.055, x, 0, 0.045, { cast: false });
  }
  for (let i = 1; i <= 4; i++) {
    const y = -height / 2 + (height * i) / 5;
    box(group, frame, width - 0.04, 0.032, 0.055, 0, y, 0.045, { cast: false });
  }
  box(group, darkWood, width - 0.02, 0.045, 0.07, 0, 0, 0.06, { cast: false });

  // A broad sill with a shadow gap underneath.
  box(group, darkWood, width + 0.46, 0.09, 0.34, 0, -height / 2 - 0.24, 0.12, { cast: true });
  box(group, frame, width + 0.3, 0.03, 0.26, 0, -height / 2 - 0.19, 0.12, { cast: false });

  if (withBox) {
    // Kept for callers that want planting, but the new facade uses bare sills.
    const planter = new Group();
    planter.position.set(0, -height / 2 - 0.31, 0.22);
    group.add(planter);
    box(planter, darkWood, width + 0.08, 0.18, 0.24, 0, 0, 0, { cast: true });
    box(planter, materials.soil, width - 0.03, 0.03, 0.16, 0, 0.095, 0);
  }

  return group;
}

function makeBench(materials) {
  const group = new Group();
  const wood = materials.benchWood;
  for (const x of [-0.58, 0.58]) {
    box(group, wood, 0.08, 0.4, 0.08, x, 0.2, -0.16, { cast: true });
    box(group, wood, 0.08, 0.48, 0.08, x, 0.24, 0.16, { cast: true });
    box(group, wood, 0.08, 0.18, 0.44, x, 0.43, 0, { cast: true });
  }
  box(group, wood, 1.35, 0.075, 0.46, 0, 0.5, 0, { cast: true });
  box(group, materials.cushion, 1.23, 0.075, 0.38, 0, 0.55, 0.01, { cast: false });
  box(group, wood, 1.35, 0.13, 0.06, 0, 0.78, -0.21, { cast: true });
  for (const y of [0.68, 0.82]) {
    box(group, wood, 1.31, 0.055, 0.055, 0, y, -0.17, { cast: false });
  }
  for (const x of [-0.57, 0.57]) {
    box(group, wood, 0.07, 0.3, 0.07, x, 0.68, -0.18, { cast: false });
  }
  return group;
}

function makeCat(materials) {
  const cat = new Group();
  const fur = materials.catFur;
  const body = new Mesh(new SphereGeometry(0.22, 12, 9), fur);
  body.scale.set(1.4, 0.62, 0.85);
  body.position.set(0, 0.13, 0);
  body.castShadow = true;
  cat.add(body);

  const head = new Mesh(new SphereGeometry(0.13, 12, 9), fur);
  head.scale.set(1.08, 0.95, 1);
  head.position.set(-0.23, 0.2, 0.05);
  head.rotation.z = 0.25;
  head.castShadow = true;
  cat.add(head);

  const earGeometry = new ConeGeometry(0.045, 0.085, 4);
  for (const x of [-0.05, 0.05]) {
    const ear = new Mesh(earGeometry, materials.catEar);
    ear.position.set(-0.24 + x, 0.32, 0.04 + x * 0.6);
    ear.rotation.z = x * 2.2;
    cat.add(ear);
  }
  // Curled tail.
  const curve = new CatmullRomCurve3([
    new Vector3(0.25, 0.1, 0),
    new Vector3(0.34, 0.08, 0.15),
    new Vector3(0.22, 0.05, 0.26),
    new Vector3(0.05, 0.04, 0.22)
  ]);
  const tail = new Mesh(new TubeGeometry(curve, 18, 0.035, 5, false), fur);
  tail.castShadow = true;
  cat.add(tail);
  cat.userData.body = body;
  cat.userData.head = head;
  return cat;
}

function makeFireplaceGlow(textures, materials) {
  const group = new Group();
  const glow = createGlowSprite(textures.glow, { color: "#ffb265", scale: 2.4, opacity: 0.25 });
  group.add(glow);
  return group;
}

// Red paper lantern: the single strongest "new Chinese" accent on the house.
function makePaperLantern(materials, textures, scale = 1) {
  const group = new Group();
  const body = new Group();
  body.scale.setScalar(scale);
  group.add(body);

  const paper = new Mesh(new SphereGeometry(0.21, 18, 12), materials.paperRed);
  paper.scale.set(1, 0.82, 1);
  paper.castShadow = false;
  body.add(paper);

  // Gold caps and bamboo ribs.
  cylinder(body, materials.brass, 0.075, 0.075, 0.05, 12, 0, 0.185, 0, { cast: false });
  cylinder(body, materials.brass, 0.075, 0.075, 0.05, 12, 0, -0.185, 0, { cast: false });
  for (const y of [-0.11, -0.03, 0.05, 0.13]) {
    const rib = new Mesh(new TorusGeometry(0.207 * Math.sqrt(1 - Math.pow(y / 0.172, 2)), 0.005, 4, 18), materials.brass);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = y;
    rib.castShadow = false;
    body.add(rib);
  }

  // Tassel.
  cylinder(body, materials.paperRed, 0.012, 0.012, 0.18, 5, 0, -0.28, 0, { cast: false });
  const knot = new Mesh(new SphereGeometry(0.03, 8, 6), materials.brass);
  knot.position.y = -0.22;
  body.add(knot);
  const tassel = new Mesh(new ConeGeometry(0.045, 0.22, 7), materials.paperRed);
  tassel.position.y = -0.46;
  tassel.rotation.z = Math.PI;
  body.add(tassel);

  const glow = createGlowSprite(textures.glow, { color: "#ff8a52", scale: 1.15 * scale, opacity: 0.42 });
  glow.position.y = 0;
  group.add(glow);
  return { group, glow, flame: paper, body };
}

// A parametric roof face. The ridge edge (topA/topB) can collapse to a point
// for the triangular hip ends. The profile is concave: steep near the ridge,
// flattening towards the eave, and the eave corners curl upward.
function makeRoofSurface({
  topA,
  topB,
  eaveA,
  eaveB,
  segmentsU = 26,
  segmentsV = 9,
  eaveLift = 0,
  uvRepeatU = 2.4,
  uvRepeatV = 1.5
}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= segmentsV; j++) {
    const v = j / segmentsV;
    for (let i = 0; i <= segmentsU; i++) {
      const u = i / segmentsU;
      const t = u * 2 - 1;
      const top = new Vector3().lerpVectors(topA, topB, u);
      const bottom = new Vector3().lerpVectors(eaveA, eaveB, u);
      const profile = Math.pow(v, 1.42);
      const x = top.x + (bottom.x - top.x) * v;
      const z = top.z + (bottom.z - top.z) * v;
      const y = top.y + (bottom.y - top.y) * profile
        + eaveLift * Math.pow(Math.abs(t), 4.5) * Math.pow(v, 2.4);
      positions.push(
        x + Math.sign(t) * Math.pow(Math.abs(t), 5) * Math.pow(v, 3) * 0.07,
        y,
        z
      );
      uvs.push(u * uvRepeatU, (1 - v) * uvRepeatV);
    }
  }
  for (let j = 0; j < segmentsV; j++) {
    for (let i = 0; i < segmentsU; i++) {
      const a = j * (segmentsU + 1) + i;
      const b = a + 1;
      const c = a + segmentsU + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Make sure every face points up, whichever way its edge was defined.
  const normals = geometry.getAttribute("normal");
  let normalY = 0;
  for (let i = 0; i < normals.count; i++) normalY += normals.getY(i);
  if (normalY < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const swap = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = swap;
    }
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
  }
  return geometry;
}

function roofEavePoints(a, b, lift, segments = 36) {
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const t = u * 2 - 1;
    const point = new Vector3().lerpVectors(a, b, u);
    point.y += lift * Math.pow(Math.abs(t), 4.5);
    point.x += Math.sign(t) * Math.pow(Math.abs(t), 5) * 0.07;
    points.push(point);
  }
  return points;
}

// A thin vertical board following the curved eave, hiding the roof's raw edge.
function buildEaveBand(material, a, b, lift, height = 0.15) {
  const points = roofEavePoints(a, b, lift);
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    positions.push(p.x, p.y, p.z, p.x, p.y - height, p.z);
    const u = (i / (points.length - 1)) * 8;
    uvs.push(u, 1, u, 0);
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a0 = i * 2;
    indices.push(a0, a0 + 1, a0 + 2, a0 + 2, a0 + 1, a0 + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addHipRidge(parent, material, from, to, radius = 0.055) {
  const mid = new Vector3().lerpVectors(from, to, 0.5);
  mid.y += radius * 0.8;
  const curve = new CatmullRomCurve3([from, mid, to], false, "centripetal");
  const mesh = new Mesh(new TubeGeometry(curve, 14, radius, 6, false), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// A flying eave tip, the little upward flick at each corner of the roof.
function addFlyingTip(parent, material, corner, dirX, dirZ, scale = 1) {
  const points = [
    corner,
    new Vector3(corner.x + dirX * 0.1 * scale, corner.y + 0.03, corner.z + dirZ * 0.1 * scale),
    new Vector3(corner.x + dirX * 0.2 * scale, corner.y + 0.13, corner.z + dirZ * 0.2 * scale),
    new Vector3(corner.x + dirX * 0.26 * scale, corner.y + 0.3 * scale, corner.z + dirZ * 0.26 * scale)
  ];
  const curve = new CatmullRomCurve3(points, false, "centripetal");
  const tip = new Mesh(new TubeGeometry(curve, 12, 0.045 * scale, 5, false), material);
  tip.castShadow = true;
  parent.add(tip);
  const point = new Mesh(new ConeGeometry(0.065 * scale, 0.24 * scale, 6), material);
  point.position.copy(points[points.length - 1]);
  point.position.y += 0.1 * scale;
  point.castShadow = true;
  parent.add(point);
}

function buildHipRoof(parent, material, {
  cx = 0,
  cz = 0,
  eaveX,
  eaveZ,
  ridgeHalf,
  eaveY,
  ridgeY,
  lift = 0.28,
  detail = true,
  trimMaterial = material
}) {
  const roof = new Group();
  parent.add(roof);
  const ridgeYAdjusted = ridgeY;
  const faces = [
    // front / back main slopes
    makeRoofSurface({
      topA: new Vector3(cx - ridgeHalf, ridgeYAdjusted, cz),
      topB: new Vector3(cx + ridgeHalf, ridgeYAdjusted, cz),
      eaveA: new Vector3(cx - eaveX, eaveY, cz + eaveZ),
      eaveB: new Vector3(cx + eaveX, eaveY, cz + eaveZ),
      eaveLift: lift
    }),
    makeRoofSurface({
      topA: new Vector3(cx + ridgeHalf, ridgeYAdjusted, cz),
      topB: new Vector3(cx - ridgeHalf, ridgeYAdjusted, cz),
      eaveA: new Vector3(cx + eaveX, eaveY, cz - eaveZ),
      eaveB: new Vector3(cx - eaveX, eaveY, cz - eaveZ),
      eaveLift: lift
    }),
    // triangular hip ends
    makeRoofSurface({
      topA: new Vector3(cx + ridgeHalf, ridgeYAdjusted, cz),
      topB: new Vector3(cx + ridgeHalf, ridgeYAdjusted, cz),
      eaveA: new Vector3(cx + eaveX, eaveY, cz - eaveZ),
      eaveB: new Vector3(cx + eaveX, eaveY, cz + eaveZ),
      eaveLift: lift
    }),
    makeRoofSurface({
      topA: new Vector3(cx - ridgeHalf, ridgeYAdjusted, cz),
      topB: new Vector3(cx - ridgeHalf, ridgeYAdjusted, cz),
      eaveA: new Vector3(cx - eaveX, eaveY, cz + eaveZ),
      eaveB: new Vector3(cx - eaveX, eaveY, cz - eaveZ),
      eaveLift: lift
    })
  ];
  for (const geometry of faces) {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roof.add(mesh);
  }

  if (!detail) return roof;

  // Fascia boards on the four eaves.
  roof.add(buildEaveBand(trimMaterial, new Vector3(cx - eaveX, eaveY, cz + eaveZ), new Vector3(cx + eaveX, eaveY, cz + eaveZ), lift));
  roof.add(buildEaveBand(trimMaterial, new Vector3(cx + eaveX, eaveY, cz - eaveZ), new Vector3(cx - eaveX, eaveY, cz - eaveZ), lift));
  roof.add(buildEaveBand(trimMaterial, new Vector3(cx + eaveX, eaveY, cz - eaveZ), new Vector3(cx + eaveX, eaveY, cz + eaveZ), lift));
  roof.add(buildEaveBand(trimMaterial, new Vector3(cx - eaveX, eaveY, cz + eaveZ), new Vector3(cx - eaveX, eaveY, cz - eaveZ), lift));

  // Hip ridges running from the ridge ends down to the four corners.
  const corners = [
    [cx + eaveX, cz + eaveZ], [cx + eaveX, cz - eaveZ],
    [cx - eaveX, cz + eaveZ], [cx - eaveX, cz - eaveZ]
  ];
  for (const [x, z] of corners) {
    addHipRidge(
      roof,
      trimMaterial,
      new Vector3(cx + Math.sign(x - cx) * ridgeHalf, ridgeYAdjusted + 0.035, cz),
      new Vector3(x, eaveY + lift + 0.03, z),
      0.052
    );
  }
  return roof;
}

// A shallow single-pitch awning whose corners lift slightly.
function buildShedRoof(parent, material, {
  halfWidth,
  backZ,
  frontZ,
  backY,
  frontY,
  lift = 0.16,
  trimMaterial = material
}) {
  const roof = new Group();
  parent.add(roof);
  const geometry = makeRoofSurface({
    topA: new Vector3(-halfWidth, backY, backZ),
    topB: new Vector3(halfWidth, backY, backZ),
    eaveA: new Vector3(-halfWidth, frontY, frontZ),
    eaveB: new Vector3(halfWidth, frontY, frontZ),
    eaveLift: lift,
    uvRepeatU: 4,
    uvRepeatV: 1.5
  });
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  roof.add(mesh);
  roof.add(buildEaveBand(
    trimMaterial,
    new Vector3(-halfWidth, frontY, frontZ),
    new Vector3(halfWidth, frontY, frontZ),
    lift
  ));
  return roof;
}

// A ring-shaped eave (腰檐) wrapping an upper storey, with a rectangular hole.
function buildRingRoof(parent, material, {
  outerX,
  outerZ,
  innerX,
  innerZ,
  eaveY,
  innerY,
  lift = 0.2,
  trimMaterial = material
}) {
  const roof = new Group();
  parent.add(roof);
  const faces = [
    makeRoofSurface({
      topA: new Vector3(-innerX, innerY, innerZ),
      topB: new Vector3(innerX, innerY, innerZ),
      eaveA: new Vector3(-outerX, eaveY, outerZ),
      eaveB: new Vector3(outerX, eaveY, outerZ),
      eaveLift: lift, uvRepeatU: 4, uvRepeatV: 1.4
    }),
    makeRoofSurface({
      topA: new Vector3(innerX, innerY, -innerZ),
      topB: new Vector3(-innerX, innerY, -innerZ),
      eaveA: new Vector3(outerX, eaveY, -outerZ),
      eaveB: new Vector3(-outerX, eaveY, -outerZ),
      eaveLift: lift, uvRepeatU: 4, uvRepeatV: 1.4
    }),
    makeRoofSurface({
      topA: new Vector3(innerX, innerY, innerZ),
      topB: new Vector3(innerX, innerY, -innerZ),
      eaveA: new Vector3(outerX, eaveY, outerZ),
      eaveB: new Vector3(outerX, eaveY, -outerZ),
      eaveLift: lift, uvRepeatU: 3.4, uvRepeatV: 1.4
    }),
    makeRoofSurface({
      topA: new Vector3(-innerX, innerY, -innerZ),
      topB: new Vector3(-innerX, innerY, innerZ),
      eaveA: new Vector3(-outerX, eaveY, -outerZ),
      eaveB: new Vector3(-outerX, eaveY, outerZ),
      eaveLift: lift, uvRepeatU: 3.4, uvRepeatV: 1.4
    })
  ];
  for (const geometry of faces) {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roof.add(mesh);
  }
  roof.add(buildEaveBand(trimMaterial, new Vector3(-outerX, eaveY, outerZ), new Vector3(outerX, eaveY, outerZ), lift));
  roof.add(buildEaveBand(trimMaterial, new Vector3(outerX, eaveY, -outerZ), new Vector3(-outerX, eaveY, -outerZ), lift));
  roof.add(buildEaveBand(trimMaterial, new Vector3(outerX, eaveY, -outerZ), new Vector3(outerX, eaveY, outerZ), lift));
  roof.add(buildEaveBand(trimMaterial, new Vector3(-outerX, eaveY, outerZ), new Vector3(-outerX, eaveY, -outerZ), lift));

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addHipRidge(
        roof,
        trimMaterial,
        new Vector3(sx * innerX, innerY + 0.02, sz * innerZ),
        new Vector3(sx * outerX, eaveY + lift + 0.02, sz * outerZ),
        0.045
      );
    }
  }
  return roof;
}

export class Cottage {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new Group();
    this.group.name = "wren-cottage";
    // The house sits on a stone plinth so the terrace below reads as its own layer.
    this.lift = 0.85;
    this.terraceTop = -0.42;
    this.group.position.set(0, BASE_Y + this.lift, -1.2);
    this.doorOpen = false;
    this.doorOpenAmount = 0;
    this.doorTarget = 0;
    this.interactables = [];
    this._time = 0;
    this._lanternFlicker = 0;

    const materials = this._createMaterials(textures);
    this.materials = materials;

    this._buildFoundation();
    this._buildWalls();
    this._buildInterior();
    this._buildRoof();
    this._buildPorch();
    this._buildTerrace();
    this._buildTeaTower();
    this._buildDetails();
    this._buildSmoke();

    scene.add(this.group);

    this.applyMood({
      interior: 0.58,
      lamp: 0.85,
      stringLights: 0.8,
      stars: 0,
      fire: 0.82
    });
  }

  _createMaterials(textures) {
    const timberMap = cloneTexture(textures.timber, 1.3, 2.1);
    const deckMap = cloneTexture(textures.deck, 1, 1);
    const tileMap = cloneTexture(textures.tile, 1, 1);
    const stoneMap = cloneTexture(textures.stone, 1.3, 1.6);
    const plasterMap = cloneTexture(textures.plaster, 1.4, 1.2);
    const linenMap = cloneTexture(textures.linen, 1.6, 1.6);
    const paperMap = cloneTexture(textures.linen, 2.4, 2.0);
    const frameMaterial = new MeshStandardMaterial({
      map: timberMap,
      color: new Color("#29564f"),
      roughness: 0.55,
      metalness: 0.05
    });
    const darkWood = new MeshStandardMaterial({
      map: cloneTexture(textures.timber, 1.5, 2.3),
      color: new Color("#3f3328"),
      roughness: 0.82
    });

    const mats = {
      plaster: new MeshStandardMaterial({
        map: plasterMap,
        bumpMap: cloneTexture(textures.plaster, 1.4, 1.2, false),
        bumpScale: 0.025,
        color: new Color("#efe5d4"),
        roughness: 0.93
      }),
      timber: new MeshStandardMaterial({
        map: timberMap,
        color: new Color("#8d6f53"),
        roughness: 0.82
      }),
      darkWood,
      frame: frameMaterial,
      door: new MeshStandardMaterial({
        map: cloneTexture(textures.timber, 1.4, 2.2),
        color: new Color("#245049"),
        roughness: 0.5,
        metalness: 0.02
      }),
      deck: new MeshStandardMaterial({
        map: deckMap,
        bumpMap: cloneTexture(textures.deck, 1, 1, false),
        bumpScale: 0.045,
        color: new Color("#cdbda4"),
        roughness: 0.84
      }),
      roof: new MeshStandardMaterial({
        map: tileMap,
        bumpMap: cloneTexture(textures.tile, 1, 1, false),
        bumpScale: 0.11,
        color: new Color("#a5b4b5"),
        roughness: 0.8,
        metalness: 0.04,
        side: DoubleSide
      }),
      stone: new MeshStandardMaterial({
        map: stoneMap,
        bumpMap: cloneTexture(textures.stone, 1.3, 1.6, false),
        bumpScale: 0.08,
        color: new Color("#ada798"),
        roughness: 0.95
      }),
      latticePaper: new MeshBasicMaterial({
        map: paperMap,
        color: new Color("#c9975c"),
        toneMapped: true,
        side: DoubleSide
      }),
      paperRed: new MeshStandardMaterial({
        color: new Color("#a92f25"),
        emissive: new Color("#6b0f08"),
        emissiveIntensity: 0.35,
        roughness: 0.72,
        side: DoubleSide
      }),
      glass: new MeshPhysicalMaterial({
        color: new Color("#b9d4cd"),
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.12,
        side: DoubleSide,
        depthWrite: false
      }),
      glassSheen: new MeshBasicMaterial({
        color: new Color("#c9e8e4"),
        transparent: true,
        opacity: 0.08,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide
      }),
      brass: new MeshStandardMaterial({ color: "#b7834c", metalness: 0.78, roughness: 0.32 }),
      darkMetal: new MeshStandardMaterial({ color: "#222d2c", metalness: 0.5, roughness: 0.55 }),
      rope: new MeshStandardMaterial({ color: "#b5a085", roughness: 0.96, map: linenMap }),
      cushion: new MeshStandardMaterial({
        map: cloneTexture(textures.linen, 1.2, 1.2),
        color: new Color("#b06f55"),
        roughness: 0.95
      }),
      blanket: new MeshStandardMaterial({
        map: cloneTexture(textures.linen, 1.6, 1.6),
        color: new Color("#7a8b7b"),
        roughness: 1
      }),
      benchWood: new MeshStandardMaterial({
        map: cloneTexture(textures.timber, 1.1, 1.8),
        color: new Color("#8a6849"),
        roughness: 0.83
      }),
      planterWood: darkWood,
      terracotta: new MeshStandardMaterial({ color: "#9c5d40", roughness: 0.9 }),
      soil: new MeshStandardMaterial({ color: "#3a2a1d", roughness: 1 }),
      stem: new MeshStandardMaterial({ color: "#566b3f", roughness: 0.9 }),
      leaf: new MeshStandardMaterial({ color: "#506b46", roughness: 0.92, flatShading: true }),
      flowerRose: new MeshStandardMaterial({ color: "#c76f72", roughness: 0.82, flatShading: true }),
      flowerCream: new MeshStandardMaterial({ color: "#e6d3b1", roughness: 0.85, flatShading: true }),
      flowerApricot: new MeshStandardMaterial({ color: "#d99a6c", roughness: 0.85, flatShading: true }),
      catFur: new MeshStandardMaterial({ color: "#b87443", roughness: 0.92, flatShading: true }),
      catEar: new MeshStandardMaterial({ color: "#8d4f2f", roughness: 0.9 }),
      interiorWood: new MeshStandardMaterial({
        map: cloneTexture(textures.timber, 1.8, 2.8),
        color: new Color("#a0764f"),
        roughness: 0.86
      }),
      interiorWall: new MeshStandardMaterial({ color: "#5d4634", roughness: 0.96 }),
      rug: new MeshStandardMaterial({ color: "#8d5e49", roughness: 1 }),
      lampShade: new MeshStandardMaterial({
        color: "#e8c28a",
        emissive: "#ffae62",
        emissiveIntensity: 0.35,
        roughness: 0.8,
        side: DoubleSide
      }),
      flameCore: new MeshBasicMaterial({ color: new Color("#ffdca0"), toneMapped: false })
    };

    mats.frame.map = timberMap;
    // Shared glow planes behind windows.
    this.windowGlowMaterial = new MeshBasicMaterial({
      map: textures.room,
      color: new Color("#e0a66b"),
      toneMapped: true
    });
    this.lanternGlassMaterial = new MeshBasicMaterial({
      color: new Color("#ffd79d"),
      transparent: true,
      opacity: 0.8,
      toneMapped: false
    });
    this.bulbMaterial = new MeshBasicMaterial({ color: new Color("#ffe3b2"), toneMapped: false });
    this.bulbGlowMaterial = new SpriteMaterial({
      map: textures.glow,
      color: new Color("#ffc27f"),
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });

    mats.glow = this.windowGlowMaterial;
    mats.lanternGlass = this.lanternGlassMaterial;
    mats.flameCoreGlow = this.bulbMaterial;
    return mats;
  }

  _buildFoundation() {
    const { materials, group } = this;
    // A deep stone plinth raises the cottage above the terrace, like a house
    // growing out of the cliff rather than sitting flat on the lawn.
    box(group, materials.stone, 7.9, 0.32, 7.75, 0, -0.69, 0.84, { cast: true });
    box(group, materials.stone, 7.7, 0.3, 7.55, 0, -0.38, 0.84, { cast: true });
    box(group, materials.stone, 7.9, 0.23, 7.7, 0, -0.115, 0.84, { cast: true });
    box(group, materials.stone, 6.78, 0.28, 4.38, 0, 0.14, 0, { cast: true });
    // A stone footing peeks out at the sides.
    box(group, materials.stone, 6.92, 0.16, 4.5, 0, 0.08, 0, { cast: true });

    // Individual stones break up the long plinth faces.
    const rng = mulberry32(6117);
    for (let i = 0; i < 7; i++) {
      const x = -3.15 + i * 1.05 + (rng() - 0.5) * 0.16;
      const w = 0.72 + rng() * 0.34;
      box(group, materials.stone, w, 0.19, 0.2, x, -0.3, 4.67, { cast: false });
      box(group, materials.stone, w * 0.8, 0.17, 0.18, x + 0.08, -0.1, 4.69, { cast: false });
    }
    for (const side of [-1, 1]) {
      for (const z of [3.9, 2.4, 0.9, -0.6, -2.1]) {
        box(group, materials.stone, 0.2, 0.2, 0.85 + rng() * 0.55, side * 3.9, -0.25, z, { cast: false });
      }
    }

    // Outcrops and moss soften the base where it meets the ground.
    const rockGeometry = makeRockGeometry(4411, 1, 0.32);
    for (const [x, z, size] of [
      [-3.55, 4.4, 0.52], [3.55, 4.35, 0.46], [-3.7, 3.0, 0.4], [3.75, 2.4, 0.36]
    ]) {
      const rock = new Mesh(rockGeometry, materials.stone);
      rock.position.set(x, -0.28, z);
      rock.scale.set(size * 1.5, size * 0.9, size * 1.25);
      rock.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.3);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }
    const mossGeometry = new IcosahedronGeometry(0.22, 1);
    for (let i = 0; i < 14; i++) {
      const moss = new Mesh(mossGeometry, materials.leaf);
      const x = (rng() - 0.5) * 7.1;
      const z = rng() < 0.6 ? 4.55 + rng() * 0.1 : -2.85 + rng() * 7.2;
      moss.position.set(x, -0.01 + rng() * 0.02, z);
      moss.scale.set(0.8 + rng() * 1.2, 0.16 + rng() * 0.1, 0.6 + rng() * 0.8);
      moss.rotation.y = rng() * Math.PI;
      moss.castShadow = false;
      group.add(moss);
    }
  }

  _buildWalls() {
    const { group, materials } = this;
    const wallH = 2.9;
    const wallW = 6.6;
    const wallD = 4.2;
    const t = 0.16;
    const zF = 2.1;
    const zB = -2.1;

    // Front wall panels around the door and the two windows.
    const panel = (w, h, x, y) =>
      box(group, materials.plaster, w, h, t, x, y, zF - t / 2, { cast: true });
    panel(0.88, wallH, -2.86, wallH / 2);
    panel(0.88, wallH, 2.86, wallH / 2);
    panel(0.76, wallH, -0.88, wallH / 2);
    panel(0.76, wallH, 0.88, wallH / 2);
    panel(1.16, 1.25, -1.84, 0.625);
    panel(1.16, 0.65, -1.84, 2.575);
    panel(1.16, 1.25, 1.84, 0.625);
    panel(1.16, 0.65, 1.84, 2.575);
    panel(1.0, 0.54, 0, 2.63);

    // Both gable walls get a real window aperture: the seaward one frames the
    // horizon, the garden one keeps the west elevation from going blank.
    const sideOpening = { z: -0.15, width: 1.1, bottom: 1.26, top: 2.26 };
    const sidePanels = [
      [1.7, wallH, 1.25],
      [1.4, wallH, -1.4],
      [sideOpening.width, sideOpening.bottom, sideOpening.z],
      [sideOpening.width, wallH - sideOpening.top, (sideOpening.top + wallH) / 2]
    ];
    for (const [depth, height, z] of sidePanels) {
      box(group, materials.plaster, t, height, depth, 3.22, height / 2, z, { cast: true });
      box(group, materials.plaster, t, height, depth, -3.22, height / 2, z, { cast: true });
    }
    box(group, materials.plaster, wallW, wallH, t, 0, wallH / 2, zB + t / 2, { cast: true });

    // Dark inner reveal gives the side openings real thickness.
    for (const side of [-1, 1]) {
      box(group, materials.darkWood, 0.19, 0.06, sideOpening.width + 0.06, side * 3.22, sideOpening.top + 0.03, sideOpening.z, { cast: false });
      box(group, materials.darkWood, 0.19, 0.06, sideOpening.width + 0.06, side * 3.22, sideOpening.bottom - 0.03, sideOpening.z, { cast: false });
    }

    // Timber frame: corner boards, sill, top plate and short corbels.
    const trim = materials.darkWood;
    for (const x of [-3.26, 3.26]) {
      box(group, trim, 0.11, wallH + 0.08, 0.13, x, wallH / 2, zF + 0.02, { cast: true });
      box(group, trim, 0.11, wallH + 0.08, 0.13, x, wallH / 2, zB - 0.02, { cast: false });
    }
    // Two intermediate posts frame the door and both windows.
    for (const x of [-1.24, 1.24]) {
      box(group, trim, 0.1, wallH - 0.04, 0.11, x, (wallH - 0.04) / 2, zF + 0.05, { cast: true });
    }
    box(group, trim, wallW + 0.18, 0.11, 0.12, 0, 0.0, zF + 0.03, { cast: false });
    box(group, trim, wallW + 0.18, 0.11, 0.12, 0, 2.86, zF + 0.03, { cast: true });
    box(group, trim, wallW + 0.14, 0.09, 0.1, 0, 2.86, zB - 0.03, { cast: true });
    // Stepped corbels under the eave plate replace the old diagonal braces.
    for (const side of [-1, 1]) {
      box(group, trim, 0.52, 0.12, 0.13, side * 2.9, 2.72, zF + 0.08, { cast: false });
      box(group, trim, 0.32, 0.1, 0.13, side * 2.86, 2.58, zF + 0.08, { cast: false });
    }
    // Horizontal band beneath the windows.
    for (const x of [-1.84, 1.84]) {
      box(group, trim, 1.34, 0.085, 0.1, x, 1.13, zF + 0.04, { cast: false });
      box(group, trim, 1.34, 0.075, 0.1, x, 2.285, zF + 0.04, { cast: false });
    }

    // Front door surround.
    const doorW = 1.0;
    const doorH = 1.98;
    const doorBottom = 0.38;
    box(group, trim, 0.12, doorH + 0.14, 0.15, -doorW / 2 - 0.06, doorBottom + doorH / 2, zF + 0.03, { cast: false });
    box(group, trim, 0.12, doorH + 0.14, 0.15, doorW / 2 + 0.06, doorBottom + doorH / 2, zF + 0.03, { cast: false });
    box(group, trim, doorW + 0.24, 0.12, 0.15, 0, doorBottom + doorH + 0.06, zF + 0.03, { cast: false });
    box(group, materials.stone, 1.35, 0.1, 0.45, 0, 0.36, zF + 0.14, { cast: true });

    // Lattice door leaf: warm paper behind a teal-and-walnut grid.
    const doorPivot = new Group();
    doorPivot.position.set(-doorW / 2, doorBottom, zF + 0.08);
    group.add(doorPivot);
    this.doorPivot = doorPivot;
    const leaf = box(doorPivot, materials.door, doorW - 0.035, doorH - 0.025, 0.07, doorW / 2, doorH / 2, 0, {
      cast: true,
      name: "front-door"
    });
    const paperPanel = box(doorPivot, materials.latticePaper, doorW - 0.23, doorH - 0.44, 0.02, doorW / 2, 1.03, 0.045, { cast: false });
    paperPanel.receiveShadow = false;
    // Door stiles and rails.
    for (const [py, ph] of [[0.19, 0.16], [1.03, 0.0], [1.86, 0.16]]) {
      if (ph > 0) box(doorPivot, materials.darkWood, doorW - 0.05, ph, 0.035, doorW / 2, py, 0.055, { cast: false });
    }
    for (const px of [0.14, doorW - 0.14]) {
      box(doorPivot, materials.darkWood, 0.06, doorH - 0.08, 0.035, px, doorH / 2, 0.055, { cast: false });
    }
    // Lattice bars.
    for (let i = 1; i <= 3; i++) {
      box(doorPivot, materials.darkWood, 0.028, doorH - 0.48, 0.03, (doorW * i) / 4, 1.03, 0.065, { cast: false });
    }
    for (let i = 1; i <= 4; i++) {
      box(doorPivot, materials.darkWood, doorW - 0.3, 0.028, 0.03, doorW / 2, 0.28 + (i - 1) * 0.38, 0.065, { cast: false });
    }
    // Brass ring handle.
    const ringHandle = new Mesh(new TorusGeometry(0.075, 0.014, 6, 18), materials.brass);
    ringHandle.position.set(doorW - 0.17, 1.02, 0.085);
    doorPivot.add(ringHandle);
    box(doorPivot, materials.brass, 0.1, 0.09, 0.018, doorW - 0.17, 1.12, 0.075, { cast: false });
    leaf.userData.interaction = { type: "door", label: "开 / 合 木门" };
    this.interactables.push(leaf);

    // Step threshold and a worn mat.
    box(group, materials.deck, 1.5, 0.07, 0.7, 0, 0.39, zF + 0.55, { cast: true });
    const mat = new Mesh(new PlaneGeometry(0.82, 0.47), new MeshStandardMaterial({
      map: cloneTexture(this.textures.linen, 1.1, 0.9),
      color: "#6e6757",
      roughness: 1
    }));
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, 0.431, zF + 0.55);
    group.add(mat);

    // Windows.
    const windowData = [
      { x: -1.84 },
      { x: 1.84 }
    ];
    for (const w of windowData) {
      const win = makeWindow(this.materials, this.textures, 1.1, 1.0, false);
      win.position.set(w.x, 1.75, zF + 0.05);
      group.add(win);
    }

    // Hanging plaque over the door, carved with the house name. The porch
    // awning comes down low here, so the board is scaled to sit exactly
    // between the door lintel and the underside of the tiles.
    const signY = 2.64;
    const signBack = box(group, materials.darkWood, 0.92, 0.39, 0.09, 0, signY, zF + 0.07, { cast: true });
    const signFace = new Mesh(
      new PlaneGeometry(0.82, 0.355),
      new MeshStandardMaterial({ map: this.textures.plaque, roughness: 0.66, metalness: 0.05 })
    );
    signFace.position.set(0, signY, zF + 0.118);
    group.add(signFace);
    signBack.castShadow = true;

    // Red paper lanterns flanking the door.
    this.lanterns = [];
    for (const side of [-1, 1]) {
      box(group, materials.darkWood, 0.07, 0.06, 0.48, side * 1.03, 2.35, zF + 0.24, { cast: false });
      cylinder(group, materials.brass, 0.006, 0.006, 0.22, 4, side * 1.03, 2.23, zF + 0.46, { cast: false });
      const lamp = makePaperLantern(materials, this.textures, 0.92);
      lamp.group.position.set(side * 1.03, 2.03, zF + 0.46);
      group.add(lamp.group);
      const light = new PointLight("#ff9a5c", 6, 6.5, 2);
      light.position.set(side * 1.03, 2.0, zF + 0.75);
      light.castShadow = false;
      group.add(light);
      this.lanterns.push({ ...lamp, light });
    }

    // Side windows (see the segmented side-wall note above).
    const sideWin = makeWindow(this.materials, this.textures, 1.0, 1.0, false);
    sideWin.position.set(3.33, 1.76, -0.15);
    sideWin.rotation.y = Math.PI / 2;
    group.add(sideWin);
    const gardenWin = makeWindow(this.materials, this.textures, 1.0, 1.0, false);
    gardenWin.position.set(-3.33, 1.76, -0.15);
    gardenWin.rotation.y = -Math.PI / 2;
    group.add(gardenWin);
  }

  _buildGable(materials) {
    const { group } = this;
    const wallH = 2.9;
    const ridgeH = 4.22;
    const halfW = 3.3;
    const shape = new Shape();
    shape.moveTo(-halfW, wallH);
    shape.lineTo(halfW, wallH);
    shape.lineTo(0, ridgeH);
    shape.closePath();
    const geometry = new ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false });
    geometry.translate(0, 0, 1.94);
    const gable = new Mesh(geometry, materials.plaster);
    gable.castShadow = true;
    gable.receiveShadow = true;
    group.add(gable);

    const backGeometry = geometry.clone();
    backGeometry.translate(0, 0, -4.04);
    const backGable = new Mesh(backGeometry, materials.plaster);
    backGable.castShadow = true;
    group.add(backGable);

    // Timber battens follow the triangle.
    for (const x of [-2.4, -1.5, -0.55, 0.55, 1.5, 2.4]) {
      const h = (1 - Math.abs(x) / halfW) * (ridgeH - wallH) - 0.16;
      box(group, materials.darkWood, 0.075, h, 0.055, x, wallH + 0.02 + h / 2, 2.115, { cast: false });
    }
    box(group, materials.darkWood, halfW * 2 - 0.1, 0.09, 0.06, 0, wallH + 0.04, 2.115, { cast: false });
    // Bargeboards.
    const angle = Math.atan2(ridgeH - wallH, halfW);
    const slopeLen = Math.sqrt(halfW * halfW + Math.pow(ridgeH - wallH, 2));
    for (const side of [-1, 1]) {
      const board = box(group, materials.darkWood, slopeLen + 0.22, 0.19, 0.055, side * halfW * 0.5, (wallH + ridgeH) / 2, 2.15, {
        cast: true,
        rotation: { z: side * angle }
      });
      board.position.x = side * halfW * 0.5;
    }

    // Oculus window.
    const ring = new Mesh(new TorusGeometry(0.3, 0.035, 8, 28), materials.frame);
    ring.position.set(0, 3.4, 2.13);
    group.add(ring);
    const glow = new Mesh(new CircleGeometry(0.29, 24), this.windowGlowMaterial);
    glow.position.set(0, 3.4, 2.135);
    group.add(glow);
    for (const [x, y, rz] of [[0, 0, 0], [0, 0, Math.PI / 2]]) {
      const bar = box(group, materials.frame, 0.73, 0.018, 0.02, x, 3.4, 2.15, { cast: false });
      bar.rotation.z = rz;
    }
  }

  _buildInterior() {
    const { group, materials } = this;
    // A warm doll's-house room just deep enough to read through the door.
    box(group, materials.interiorWood, 6.2, 0.08, 3.8, 0, 0.41, 0, { receive: true });
    box(group, materials.interiorWall, 6.2, 2.6, 0.06, 0, 1.7, -1.98, { receive: true });
    box(group, materials.interiorWall, 0.06, 2.6, 3.8, -3.08, 1.7, 0, { receive: true });
    box(group, materials.interiorWall, 0.06, 2.6, 3.8, 3.08, 1.7, 0, { receive: true });
    box(group, materials.interiorWall, 6.2, 0.08, 3.8, 0, 2.94, 0, { receive: false });

    // Rug.
    const rug = new Mesh(new CircleGeometry(1.12, 30), materials.rug);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.46, 0.05);
    group.add(rug);

    // Console table + lamp at the back of the room.
    box(group, materials.darkWood, 1.25, 0.07, 0.4, 0, 1.01, -1.68, { cast: false });
    for (const x of [-0.52, 0.52]) {
      box(group, materials.darkWood, 0.06, 0.58, 0.06, x, 0.72, -1.68, { cast: false });
    }
    const lampBase = cylinder(group, materials.brass, 0.045, 0.07, 0.08, 8, 0.2, 1.09, -1.68, { cast: false });
    lampBase.material = materials.brass;
    const lampStem = cylinder(group, materials.brass, 0.014, 0.014, 0.5, 6, 0.2, 1.37, -1.68, { cast: false });
    const shade = new Mesh(new ConeGeometry(0.23, 0.26, 16, 1, true), materials.lampShade);
    shade.position.set(0.2, 1.64, -1.68);
    group.add(shade);
    const glow = makeFireplaceGlow(this.textures, materials);
    glow.position.set(0.2, 1.5, -1.55);
    glow.scale.setScalar(0.55);
    group.add(glow);

    // Armchair silhouette in the warm falloff.
    box(group, materials.blanket, 0.72, 0.36, 0.68, -1.05, 0.67, 0.22, { cast: false });
    box(group, materials.blanket, 0.72, 0.72, 0.15, -1.05, 1.03, -0.1, { cast: false });
    box(group, materials.blanket, 0.11, 0.32, 0.65, -1.48, 0.89, 0.2, { cast: false });
    box(group, materials.blanket, 0.11, 0.32, 0.65, -0.62, 0.89, 0.2, { cast: false });

    // Small sideboard painting.
    box(group, materials.darkWood, 0.72, 0.52, 0.035, 1.1, 1.72, -1.94, { cast: false });
    box(group, materials.cushion, 0.62, 0.42, 0.02, 1.1, 1.72, -1.92, { cast: false });

    this.interiorLight = new PointLight("#ffb56f", 10, 7, 2);
    this.interiorLight.position.set(0.1, 2.05, -0.2);
    this.interiorLight.castShadow = false;
    group.add(this.interiorLight);
    this.interiorLampLight = new PointLight("#ffaf68", 3.5, 3.2, 2);
    this.interiorLampLight.position.set(0.2, 1.52, -1.55);
    group.add(this.interiorLampLight);
  }

  _buildRoof() {
    const { group, materials } = this;
    const eaveY = 2.84;
    const ridgeY = 4.3;
    const eaveX = 4.02;
    const eaveZ = 2.96;
    const ridgeHalf = 1.62;

    // A low plaster frieze closes the strip between the wall head and the
    // deep overhang, so the roof reads as resting on the timber frame.
    box(group, materials.plaster, 6.62, 0.3, 0.12, 0, 3.03, 2.16, { cast: true });
    box(group, materials.plaster, 6.62, 0.3, 0.12, 0, 3.03, -2.16, { cast: false });
    box(group, materials.plaster, 0.12, 0.3, 4.26, -3.34, 3.03, 0, { cast: false });
    box(group, materials.plaster, 0.12, 0.3, 4.26, 3.34, 3.03, 0, { cast: false });
    box(group, materials.darkWood, 6.8, 0.1, 0.1, 0, 3.2, 2.18, { cast: false });
    box(group, materials.darkWood, 6.8, 0.1, 0.1, 0, 3.2, -2.18, { cast: false });

    // Deep soffit closes the underside of the overhang.
    box(group, materials.darkWood, 8.1, 0.05, 0.9, 0, eaveY - 0.02, 2.5, { cast: false });
    box(group, materials.darkWood, 8.1, 0.05, 0.9, 0, eaveY - 0.02, -2.5, { cast: false });
    box(group, materials.darkWood, 0.9, 0.05, 4.2, 3.55, eaveY - 0.02, 0, { cast: false });
    box(group, materials.darkWood, 0.9, 0.05, 4.2, -3.55, eaveY - 0.02, 0, { cast: false });

    // Exposed rafter tails under the front and back eaves.
    for (let i = 0; i < 11; i++) {
      const x = -3.7 + i * 0.74;
      box(group, materials.darkWood, 0.075, 0.1, 0.92, x, eaveY - 0.08, 2.48, { cast: false });
      box(group, materials.darkWood, 0.075, 0.1, 0.92, x, eaveY - 0.08, -2.48, { cast: false });
    }
    for (let i = 0; i < 6; i++) {
      const z = -1.95 + i * 0.78;
      box(group, materials.darkWood, 0.92, 0.1, 0.075, 3.52, eaveY - 0.08, z, { cast: false });
      box(group, materials.darkWood, 0.92, 0.1, 0.075, -3.52, eaveY - 0.08, z, { cast: false });
    }

    const roof = buildHipRoof(group, materials.roof, {
      eaveX,
      eaveZ,
      ridgeHalf,
      eaveY,
      ridgeY,
      lift: 0.31,
      trimMaterial: materials.darkWood
    });

    // Heavy ridge beam and upturned end ornaments.
    addHipRidge(
      roof,
      materials.darkWood,
      new Vector3(-ridgeHalf - 0.2, ridgeY + 0.07, 0),
      new Vector3(ridgeHalf + 0.2, ridgeY + 0.07, 0),
      0.075
    );
    for (const side of [-1, 1]) {
      addFlyingTip(
        roof,
        materials.darkWood,
        new Vector3(side * (ridgeHalf + 0.16), ridgeY + 0.06, 0),
        side,
        0,
        1.15
      );
    }
    const ridgePearl = new Mesh(new SphereGeometry(0.1, 10, 8), materials.brass);
    ridgePearl.position.set(0, ridgeY + 0.2, 0);
    roof.add(ridgePearl);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      addFlyingTip(
        roof,
        materials.darkWood,
        new Vector3(sx * (eaveX + 0.06), eaveY + 0.31, sz * (eaveZ + 0.06)),
        sx,
        sz,
        1
      );
    }

    // A low stone chimney on the back slope, half hidden by tiles.
    const chimney = new Group();
    chimney.position.set(2.35, 0, -1.3);
    group.add(chimney);
    box(chimney, materials.stone, 0.66, 2.9, 0.62, 0, 3.52, 0, { cast: true });
    box(chimney, materials.stone, 0.78, 0.14, 0.74, 0, 5.02, 0, { cast: true });
    box(chimney, materials.darkMetal, 0.7, 0.07, 0.66, 0, 5.11, 0, { cast: false });
    cylinder(chimney, materials.terracotta, 0.12, 0.15, 0.26, 10, -0.16, 5.23, 0, { cast: true });
    cylinder(chimney, materials.terracotta, 0.085, 0.11, 0.18, 10, 0.18, 5.19, 0.04, { cast: false });
    this.chimneyTop = new Vector3(2.35, 5.34, -1.3);
    const chimneyGlow = createGlowSprite(this.textures.glow, { color: "#ffb36b", scale: 1.2, opacity: 0.13 });
    chimneyGlow.position.set(0, 5.1, 0);
    chimney.add(chimneyGlow);

    // Weathervane on the ridge, now a small brass finial rather than a pole
    // floating over the shingles.
    this.weatherVane = new Group();
    this.weatherVane.position.set(1.24, ridgeY + 0.12, 0);
    group.add(this.weatherVane);
    cylinder(this.weatherVane, materials.brass, 0.016, 0.016, 0.56, 6, 0, 0.28, 0, { cast: true });
    const arrow = new Group();
    arrow.position.y = 0.56;
    this.weatherVane.add(arrow);
    box(arrow, materials.brass, 0.5, 0.022, 0.022, 0.06, 0, 0, { cast: false });
    const head = new Mesh(new ConeGeometry(0.05, 0.14, 4), materials.brass);
    head.rotation.z = -Math.PI / 2;
    head.position.set(0.36, 0, 0);
    head.rotation.y = Math.PI / 4;
    arrow.add(head);
    const tail = new Mesh(new ConeGeometry(0.075, 0.17, 4), materials.brass);
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-0.24, 0, 0);
    arrow.add(tail);
    for (const [x, rz] of [[0, 0], [0, Math.PI / 2]]) {
      const cross = box(arrow, materials.brass, 0.24, 0.016, 0.016, 0, 0, 0, { cast: false });
      cross.rotation.z = rz;
    }
    this.weatherArrow = arrow;
  }

  _buildPorch() {
    const { group, materials } = this;
    const deckW = 7.2;
    const deckZFront = 4.55;
    const deckZBack = 2.08;
    const deckDepth = deckZFront - deckZBack;
    const deckTop = 0.38;
    const deckThickness = 0.13;

    // Deck slab.
    box(group, materials.deck, deckW, deckThickness, deckDepth, 0, deckTop - deckThickness / 2, (deckZFront + deckZBack) / 2, {
      cast: true
    });
    // Border boards / fascia.
    box(group, materials.darkWood, deckW + 0.1, 0.08, 0.14, 0, deckTop - 0.14, deckZFront + 0.02, { cast: false });
    for (const side of [-1, 1]) {
      box(group, materials.darkWood, 0.13, 0.09, deckDepth, side * (deckW / 2 + 0.02), deckTop - 0.14, (deckZFront + deckZBack) / 2, { cast: false });
    }
    // Structure below.
    for (const x of [-3.3, -1.1, 1.1, 3.3]) {
      for (const z of [2.5, 4.25]) {
        const post = cylinder(group, materials.darkWood, 0.075, 0.09, 0.4, 6, x, 0.12, z, { cast: true });
        post.receiveShadow = false;
      }
      box(group, materials.darkWood, 0.12, 0.18, deckDepth - 0.12, x, 0.23, 3.35, { cast: true });
    }

// Broad timber stair from the porch down to the lower terrace.
    const stepW = 1.8;
    for (let i = 0; i < 6; i++) {
      const y = 0.38 - (i + 1) * ((0.38 - this.terraceTop) / 6);
      const z = 4.64 + i * 0.255;
      box(group, materials.deck, stepW, 0.11, 0.29, 0, y, z, { cast: true });
      for (const side of [-1, 1]) {
        box(group, materials.darkWood, 0.1, 0.13, 0.29, side * (stepW / 2 - 0.06), y - 0.06, z, { cast: false });
      }
    }

    // Posts and rope railing.
    const posts = [
      [-3.48, 2.28], [-3.48, 3.32], [-3.48, 4.39],
      [3.48, 2.28], [3.48, 3.32], [3.48, 4.39],
      [-0.96, 4.4], [0.96, 4.4]
    ];
    const postMaterial = materials.darkWood;
    for (const [x, z] of posts) {
      box(group, postMaterial, 0.105, 1.02, 0.105, x, deckTop + 0.51, z, { cast: true });
      box(group, postMaterial, 0.15, 0.055, 0.15, x, deckTop + 1.04, z, { cast: true });
    }
    this.ropeSpans = [];
    for (const side of [-1, 1]) {
      const x = side * 3.48;
      for (const z of [2.28, 4.39]) {
        const other = side * 3.48;
        const midZ = z === 2.28 ? 3.32 : 4.39;
        void other;
        void midZ;
      }
      this._addRopeSpan(new Vector3(x, 0, 2.28), new Vector3(x, 0, 3.32), 0.06, deckTop + 0.94);
      this._addRopeSpan(new Vector3(x, 0, 3.32), new Vector3(x, 0, 4.39), 0.06, deckTop + 0.94);
      this._addRopeSpan(new Vector3(x, 0, 2.28), new Vector3(x, 0, 3.32), 0.07, deckTop + 0.66);
      this._addRopeSpan(new Vector3(x, 0, 3.32), new Vector3(x, 0, 4.39), 0.07, deckTop + 0.66);
    }
    this._addRopeSpan(new Vector3(-3.48, 0, 4.39), new Vector3(-0.96, 0, 4.4), 0.05, deckTop + 0.94);
    this._addRopeSpan(new Vector3(-3.48, 0, 4.39), new Vector3(-0.96, 0, 4.4), 0.06, deckTop + 0.66);
    this._addRopeSpan(new Vector3(0.96, 0, 4.4), new Vector3(3.48, 0, 4.39), 0.05, deckTop + 0.94);
    this._addRopeSpan(new Vector3(0.96, 0, 4.4), new Vector3(3.48, 0, 4.39), 0.06, deckTop + 0.66);

    // Veranda posts and shed roof.
    for (const side of [-1, 1]) {
      const x = side * 3.27;
      box(group, materials.darkWood, 0.14, 2.02, 0.14, x, deckTop + 1.01, 4.4, { cast: true });
      box(group, materials.darkWood, 0.1, 0.1, 1.25, x, 2.28, 3.78, {
        cast: false,
        rotation: { x: 0.35 }
      });
      const brace = box(group, materials.darkWood, 0.09, 0.75, 0.09, side * 3.13, 2.3, 3.82, {
        cast: false,
        rotation: { z: side * 0.65 }
      });
      brace.position.x = side * 3.13;
    }
    box(group, materials.darkWood, 6.9, 0.14, 0.14, 0, 2.35, 4.4, { cast: true });
    // Curved tiled veranda awning, tucked under the main flying eave.
    buildShedRoof(group, materials.roof, {
      halfWidth: 3.78,
      backZ: 2.02,
      frontZ: 4.9,
      backY: 2.9,
      frontY: 2.52,
      lift: 0.18,
      trimMaterial: materials.darkWood
    });
    for (let i = 0; i < 7; i++) {
      const x = -3.42 + i * 1.14;
      box(group, materials.darkWood, 0.07, 0.09, 2.76, x, 2.58, 3.45, {
        cast: false,
        rotation: { x: 0.115 }
      });
    }
    box(group, materials.darkWood, 7.3, 0.09, 0.09, 0, 2.46, 4.55, { cast: true });
    box(group, materials.darkWood, 7.3, 0.09, 0.09, 0, 2.63, 3.35, { cast: false });
    for (const side of [-1, 1]) {
      box(group, materials.darkWood, 0.24, 0.12, 0.34, side * 3.27, 2.29, 4.27, { cast: false });
    }
    // Roof support beam under the eave.
    box(group, materials.darkWood, 7.1, 0.12, 0.12, 0, 2.42, 2.15, { cast: true });

    // String lights along the veranda.
    this._buildStringLights();

    // Bench and cat.
    const bench = makeBench(materials);
    bench.position.set(-2.45, deckTop, 2.85);
    bench.rotation.y = 0.06;
    group.add(bench);
    const cat = makeCat(materials);
    cat.position.set(-2.48, deckTop + 0.59, 2.87);
    cat.rotation.y = -0.4;
    cat.userData.head.castShadow = true;
    this.cat = cat;
    group.add(cat);

    // Café table + warm mug and book on the other side.
    const table = new Group();
    table.position.set(2.45, deckTop, 3.15);
    group.add(table);
    cylinder(table, materials.benchWood, 0.45, 0.45, 0.05, 22, 0, 0.72, 0, { cast: true });
    cylinder(table, materials.darkWood, 0.045, 0.055, 0.7, 8, 0, 0.36, 0, { cast: true });
    cylinder(table, materials.darkWood, 0.3, 0.34, 0.035, 14, 0, 0.03, 0, { cast: true });
    cylinder(table, materials.terracotta, 0.055, 0.045, 0.1, 10, 0.18, 0.8, 0.08, { cast: false });
    box(table, materials.blanket, 0.28, 0.035, 0.2, -0.13, 0.77, 0.02, {
      cast: false,
      rotation: { y: 0.35 }
    });
    box(table, materials.frame, 0.14, 0.06, 0.12, 0.03, 0.79, 0.12, { cast: false });

    // Potted greenery by the door and at the far post.
    this._addPot(new Vector3(-3.05, deckTop, 4.05), 0.24, 0.5);
    this._addPot(new Vector3(3.18, deckTop, 2.52), 0.2, 0.42);

    // Folded blanket over the rail.
    box(group, materials.blanket, 0.5, 0.08, 0.34, -3.46, deckTop + 0.89, 3.45, {
      cast: true,
      rotation: { z: 0.04 }
    });
    box(group, materials.blanket, 0.48, 0.07, 0.3, -3.46, deckTop + 0.74, 3.45, {
      cast: false,
      rotation: { z: 0.03 }
    });
  }

  _buildTerrace() {
    const { group, materials } = this;
    const top = this.terraceTop;
    const xMin = -4.2;
    const xMax = 4.35;
    const zBack = 4.62;
    const zFront = 6.95;
    const deckW = xMax - xMin;
    const deckD = zFront - zBack;
    const cx = (xMin + xMax) / 2;
    const cz = (zBack + zFront) / 2;

    // Stone base, timber deck and fascia.
    box(group, materials.stone, deckW + 0.1, 0.29, deckD - 0.06, cx, -0.705, cz, { cast: true });
    box(group, materials.deck, deckW, 0.14, deckD, cx, top - 0.07, cz, { cast: true });
    box(group, materials.darkWood, deckW + 0.12, 0.09, 0.14, cx, top - 0.13, zFront + 0.02, { cast: false });
    for (const x of [xMin, xMax]) {
      box(group, materials.darkWood, 0.13, 0.09, deckD, x, top - 0.13, cz, { cast: false });
    }

    // Stone courses on the retaining face.
    const rng = mulberry32(2271);
    for (let i = 0; i < 6; i++) {
      const w = 0.8 + rng() * 0.55;
      box(group, materials.stone, w, 0.2, 0.16, xMin + 0.75 + i * 1.3, -0.68, zFront + 0.03, { cast: false });
    }
    for (const x of [xMin + 0.5, xMax - 0.5]) {
      const post = cylinder(group, materials.darkWood, 0.07, 0.085, 0.32, 6, x, -0.69, zFront - 0.1, { cast: true });
      post.receiveShadow = false;
    }

    // A small balcony projects from the terrace so the pavilion sits out over
    // the slope, one clear layer below the porch.
    const balconyXMin = -4.0;
    const balconyXMax = -1.8;
    const balconyZMin = zFront;
    const balconyZMax = 8.28;
    const balconyCx = (balconyXMin + balconyXMax) / 2;
    const balconyCz = (balconyZMin + balconyZMax) / 2;
    const balconyW = balconyXMax - balconyXMin;
    const balconyD = balconyZMax - balconyZMin;
    box(group, materials.deck, balconyW, 0.14, balconyD, balconyCx, top - 0.07, balconyCz, { cast: true });
    box(group, materials.darkWood, balconyW + 0.1, 0.09, 0.13, balconyCx, top - 0.13, balconyZMax, { cast: false });
    for (const x of [balconyXMin, balconyXMax]) {
      box(group, materials.darkWood, 0.12, 0.09, balconyD, x, top - 0.13, balconyCz, { cast: false });
    }
    for (const x of [balconyXMin + 0.16, balconyXMax - 0.16]) {
      for (const z of [balconyZMin + 0.18, balconyZMax - 0.2]) {
        box(group, materials.stone, 0.34, 0.16, 0.34, x, -0.77, z, { cast: true });
        box(group, materials.darkWood, 0.13, 0.24, 0.13, x, -0.62, z, { cast: true });
      }
    }

    // Rustic rail around the balcony, between the pavilion posts.
    for (const x of [balconyXMin + 0.1, balconyXMax - 0.1]) {
      this._addRopeSpan(new Vector3(x, 0, 6.78), new Vector3(x, 0, balconyZMax - 0.12), 0.05, top + 0.86);
      this._addRopeSpan(new Vector3(x, 0, 6.78), new Vector3(x, 0, balconyZMax - 0.12), 0.06, top + 0.58);
    }
    this._addRopeSpan(new Vector3(balconyXMin + 0.1, 0, balconyZMax - 0.12), new Vector3(balconyXMax - 0.1, 0, balconyZMax - 0.12), 0.06, top + 0.86);
    this._addRopeSpan(new Vector3(balconyXMin + 0.1, 0, balconyZMax - 0.12), new Vector3(balconyXMax - 0.1, 0, balconyZMax - 0.12), 0.07, top + 0.58);

    // Steps down from the left side of the terrace to the gravel path.
    for (let i = 0; i < 3; i++) {
      const stepTop = top - (i + 1) * 0.145;
      box(group, materials.stone, 0.34, 0.1, 1.3, xMin - 0.17 - i * 0.32, stepTop - 0.05, 5.78, { cast: true });
    }

    // Rope railing along the open front edge.
    const railZ = zFront - 0.06;
    const railPosts = [-1.6, -0.1, 1.4, 2.9, 4.25];
    for (const x of railPosts) {
      box(group, materials.darkWood, 0.1, 0.94, 0.1, x, top + 0.47, railZ, { cast: true });
      box(group, materials.darkWood, 0.14, 0.05, 0.14, x, top + 0.95, railZ, { cast: true });
    }
    for (let i = 0; i < railPosts.length - 1; i++) {
      const a = new Vector3(railPosts[i], 0, railZ);
      const b = new Vector3(railPosts[i + 1], 0, railZ);
      this._addRopeSpan(a, b, 0.055, top + 0.86);
      this._addRopeSpan(a, b, 0.07, top + 0.58);
    }

    // Moss and a couple of pots where the deck meets the stone.
    const mossGeometry = new IcosahedronGeometry(0.2, 1);
    for (let i = 0; i < 8; i++) {
      const moss = new Mesh(mossGeometry, materials.leaf);
      moss.position.set(xMin + rng() * deckW, top - 0.02, zBack + rng() * 0.18);
      moss.scale.set(0.8 + rng() * 1.1, 0.18, 0.6 + rng() * 0.5);
      group.add(moss);
    }
    this._addPot(new Vector3(xMin + 2.55, top, zBack + 0.32), 0.17, 0.36);

    this._buildPavilion(-2.9, top, 7.42);
    this._buildStoneLantern(xMax - 0.62, top, 6.52);
  }

  _buildPavilion(x, y, z) {
    const { group, materials, textures } = this;
    const pavilion = new Group();
    pavilion.position.set(x, y, z);
    group.add(pavilion);

    const halfW = 1.0;
    const halfD = 0.72;
    const postH = 1.72;
    for (const px of [-halfW, halfW]) {
      for (const pz of [-halfD, halfD]) {
        box(pavilion, materials.darkWood, 0.12, postH, 0.12, px, postH / 2, pz, { cast: true });
      }
      box(pavilion, materials.darkWood, 0.12, 0.12, halfD * 2 + 0.2, px, postH, 0, { cast: true });
    }
    for (const pz of [-halfD, halfD]) {
      box(pavilion, materials.darkWood, halfW * 2 + 0.16, 0.12, 0.12, 0, postH, pz, { cast: true });
    }

    // Small tiled hip roof with lifted corners.
    box(pavilion, materials.darkWood, halfW * 2 + 0.24, 0.12, 0.12, 0, postH + 0.02, halfD + 0.02, { cast: true });
    box(pavilion, materials.darkWood, halfW * 2 + 0.24, 0.12, 0.12, 0, postH + 0.02, -halfD - 0.02, { cast: true });
    buildHipRoof(pavilion, materials.roof, {
      eaveX: 1.34,
      eaveZ: 1.03,
      ridgeHalf: 0.46,
      eaveY: postH + 0.05,
      ridgeY: postH + 0.78,
      lift: 0.2,
      trimMaterial: materials.darkWood
    });
    const pavilionPearl = new Mesh(new SphereGeometry(0.055, 8, 6), materials.brass);
    pavilionPearl.position.y = postH + 0.86;
    pavilion.add(pavilionPearl);

    // A bench, a low table and a hanging lamp make it a usable little room.
    const bench = makeBench(materials);
    bench.position.set(0, 0, -0.28);
    bench.scale.setScalar(0.82);
    pavilion.add(bench);
    cylinder(pavilion, materials.benchWood, 0.3, 0.3, 0.05, 16, 0, 0.42, 0.18, { cast: true });
    cylinder(pavilion, materials.darkWood, 0.035, 0.045, 0.4, 6, 0, 0.21, 0.18, { cast: true });
    cylinder(pavilion, materials.terracotta, 0.05, 0.042, 0.09, 8, 0.1, 0.48, 0.18, { cast: false });

    cylinder(pavilion, materials.brass, 0.006, 0.006, 0.42, 4, 0, 1.93, 0, { cast: false });
    const lamp = makePaperLantern(materials, textures, 0.88);
    lamp.group.position.set(0, 1.46, 0);
    pavilion.add(lamp.group);
    const light = new PointLight("#ff9a5a", 4.2, 4.2, 2);
    light.position.set(0, 1.35, 0);
    light.castShadow = false;
    pavilion.add(light);
    this.lanterns.push({ ...lamp, light });
  }

  _buildTeaTower() {
    const { group, materials, textures } = this;
    const tower = new Group();
    tower.position.set(5.88, 0, -0.35);
    group.add(tower);

    const floorY = -0.39;
    // Stone platform stepping up out of the island.
    box(tower, materials.stone, 3.45, 0.3, 4.05, 0, -0.7, 0, { cast: true });
    box(tower, materials.stone, 3.2, 0.18, 3.85, 0, -0.5, 0, { cast: true });
    const rng = mulberry32(8823);
    for (let i = 0; i < 8; i++) {
      const w = 0.62 + rng() * 0.4;
      box(tower, materials.stone, w, 0.16, 0.2, -1.45 + i * 0.42, -0.63, 2.03, { cast: false });
    }
    // Timber deck.
    box(tower, materials.deck, 2.92, 0.11, 3.58, 0, floorY + 0.055, 0, { cast: true });
    for (const side of [-1, 1]) {
      box(tower, materials.darkWood, 3.0, 0.08, 0.12, 0, floorY - 0.01, side * 1.8, { cast: false });
    }

    // Front steps down to the ground.
    for (let i = 0; i < 3; i++) {
      box(tower, materials.stone, 1.15, 0.1, 0.3, 0, -0.56 - i * 0.13, 2.12 + i * 0.2, { cast: true });
    }

    // Open ground-floor colonnade.
    const postH = 2.41;
    const postTop = floorY + postH;
    const posts = [
      [-1.38, -1.62], [0, -1.62], [1.38, -1.62],
      [-1.38, 1.62], [0, 1.62], [1.38, 1.62],
      [-1.38, 0], [1.38, 0]
    ];
    for (const [x, z] of posts) {
      box(tower, materials.stone, 0.3, 0.16, 0.3, x, floorY + 0.07, z, { cast: false });
      box(tower, materials.darkWood, 0.15, postH, 0.15, x, floorY + postH / 2, z, { cast: true });
      box(tower, materials.darkWood, 0.24, 0.07, 0.24, x, 0.55, z, { cast: false });
      box(tower, materials.darkWood, 0.22, 0.07, 0.22, x, postTop - 0.2, z, { cast: false });
    }
    box(tower, materials.darkWood, 3.02, 0.15, 0.16, 0, postTop + 0.02, -1.62, { cast: true });
    box(tower, materials.darkWood, 3.02, 0.15, 0.16, 0, postTop + 0.02, 1.62, { cast: true });
    box(tower, materials.darkWood, 0.16, 0.15, 3.4, -1.38, postTop + 0.02, 0, { cast: true });
    box(tower, materials.darkWood, 0.16, 0.15, 3.4, 1.38, postTop + 0.02, 0, { cast: true });

    // Low balustrade, open at the front centre and on the link side.
    const baluster = (x, z, w, d) => {
      box(tower, materials.darkWood, w, 0.9, d, x, floorY + 0.45, z, { cast: false });
      box(tower, materials.darkWood, w + 0.04, 0.05, d + 0.04, x, floorY + 0.9, z, { cast: false });
    };
    for (const x of [-1.2, -0.68, 0.68, 1.2]) {
      baluster(x, 1.62, 0.07, 0.07);
    }
    for (const side of [-1, 1]) {
      box(tower, materials.darkWood, 0.76, 0.055, 0.075, side * 0.94, floorY + 0.78, 1.62, { cast: false });
      box(tower, materials.darkWood, 0.76, 0.04, 0.06, side * 0.94, floorY + 0.48, 1.62, { cast: false });
    }
    // Right side is fully balustraded; the left leaves a gap for the covered link.
    for (const z of [-1.25, -0.8, 0.8, 1.25]) {
      baluster(1.38, z, 0.07, 0.07);
    }
    for (const z of [-1.25, -0.8, -0.3]) {
      baluster(-1.38, z, 0.07, 0.07);
    }
    box(tower, materials.darkWood, 0.075, 0.055, 2.5, 1.38, floorY + 0.78, 0, { cast: false });
    box(tower, materials.darkWood, 0.06, 0.04, 2.5, 1.38, floorY + 0.48, 0, { cast: false });
    box(tower, materials.darkWood, 0.075, 0.055, 1.5, -1.38, floorY + 0.78, -0.6, { cast: false });
    box(tower, materials.darkWood, 0.06, 0.04, 1.5, -1.38, floorY + 0.48, -0.6, { cast: false });

    // Lattice screen across the back of the tea room.
    box(tower, materials.darkWood, 2.3, 1.55, 0.06, 0, floorY + 1.15, -1.5, { cast: false });
    box(tower, materials.latticePaper, 2.12, 1.4, 0.03, 0, floorY + 1.15, -1.46, { cast: false });
    for (let i = 1; i < 7; i++) {
      box(tower, materials.darkWood, 0.03, 1.4, 0.04, -1.06 + i * 0.3, floorY + 1.15, -1.43, { cast: false });
    }
    for (let i = 1; i < 4; i++) {
      box(tower, materials.darkWood, 2.12, 0.03, 0.04, 0, floorY + 0.45 + i * 0.36, -1.43, { cast: false });
    }

    // Tea table, stools and a little tea set.
    const tableY = floorY + 0.56;
    box(tower, materials.benchWood, 1.28, 0.07, 0.72, 0, tableY, 0.12, { cast: true });
    for (const x of [-0.5, 0.5]) {
      for (const z of [-0.18, 0.42]) {
        box(tower, materials.darkWood, 0.07, 0.54, 0.07, x, floorY + 0.28, z, { cast: true });
      }
    }
    cylinder(tower, materials.terracotta, 0.07, 0.055, 0.16, 10, -0.2, tableY + 0.11, 0.1, { cast: false });
    cylinder(tower, materials.terracotta, 0.06, 0.06, 0.05, 10, -0.02, tableY + 0.065, 0.16, { cast: false });
    for (const [x, z] of [[-0.02, 0.3], [0.22, 0.02]]) {
      cylinder(tower, materials.flowerCream, 0.035, 0.028, 0.05, 8, x, tableY + 0.055, z, { cast: false });
    }
    for (const [x, z] of [[-0.68, 0.55], [0.68, 0.55], [-0.68, -0.45], [0.68, -0.45]]) {
      cylinder(tower, materials.cushion, 0.18, 0.2, 0.08, 10, x, floorY + 0.34, z, { cast: false });
      cylinder(tower, materials.darkWood, 0.04, 0.05, 0.32, 6, x, floorY + 0.17, z, { cast: false });
    }
    const teaLight = new PointLight("#ff9d5c", 6.5, 6, 2);
    teaLight.position.set(0, 1.55, 0);
    teaLight.castShadow = false;
    tower.add(teaLight);

    // Upper floor slab and the wide ring eave around it.
    box(tower, materials.darkWood, 2.7, 0.14, 3.2, 0, postTop + 0.16, 0, { cast: true });
    box(tower, materials.deck, 2.62, 0.06, 3.1, 0, postTop + 0.26, 0, { cast: false });
    buildRingRoof(tower, materials.roof, {
      outerX: 2.02,
      outerZ: 2.22,
      innerX: 1.1,
      innerZ: 1.4,
      eaveY: postTop + 0.06,
      innerY: postTop + 0.46,
      lift: 0.19,
      trimMaterial: materials.darkWood
    });

    // Upper storey: white plaster box locked in a dark timber frame.
    box(tower, materials.plaster, 2.16, 1.6, 2.86, 0, postTop + 0.36 + 0.8, 0, { cast: true });
    for (const x of [-1.08, 1.08]) {
      for (const z of [-1.43, 1.43]) {
        box(tower, materials.darkWood, 0.13, 1.72, 0.13, x, postTop + 0.36 + 0.86, z, { cast: true });
      }
    }
    box(tower, materials.darkWood, 2.3, 0.12, 0.14, 0, postTop + 0.55, 1.45, { cast: true });
    box(tower, materials.darkWood, 2.3, 0.12, 0.14, 0, postTop + 1.96, 1.45, { cast: true });
    box(tower, materials.darkWood, 2.3, 0.12, 0.14, 0, postTop + 0.55, -1.45, { cast: true });
    box(tower, materials.darkWood, 2.3, 0.12, 0.14, 0, postTop + 1.96, -1.45, { cast: true });
    // A timber transom band keeps the plaster from reading as a blank box.
    for (const z of [-1.45, 1.45]) {
      box(tower, materials.darkWood, 2.3, 0.09, 0.13, 0, postTop + 1.48, z, { cast: true });
      box(tower, materials.darkWood, 2.3, 0.07, 0.12, 0, postTop + 1.83, z, { cast: false });
    }
    for (const x of [-1.09, 1.09]) {
      box(tower, materials.darkWood, 0.13, 0.09, 2.86, x, postTop + 1.48, 0, { cast: true });
    }
    for (const x of [-0.82, -0.41, 0, 0.41, 0.82]) {
      box(tower, materials.darkWood, 0.034, 0.32, 0.045, x, postTop + 1.655, 1.47, { cast: false });
    }

    // Front balcony.
    box(tower, materials.deck, 2.34, 0.08, 0.46, 0, postTop + 0.55, 1.68, { cast: true });
    for (let i = 0; i < 5; i++) {
      box(tower, materials.darkWood, 0.05, 0.42, 0.05, -1.08 + i * 0.54, postTop + 0.78, 1.86, { cast: false });
    }
    box(tower, materials.darkWood, 2.24, 0.05, 0.07, 0, postTop + 0.98, 1.86, { cast: true });
    box(tower, materials.darkWood, 2.2, 0.04, 0.055, 0, postTop + 0.74, 1.86, { cast: false });
    for (const x of [-0.9, 0, 0.9]) {
      box(tower, materials.darkWood, 0.07, 0.36, 0.3, x, postTop + 0.4, 1.52, { cast: false });
    }

    // Lattice windows on three sides of the upper storey.
const upperY = postTop + 0.95;
    for (const x of [-0.51, 0.51]) {
      const win = makeWindow(materials, textures, 0.84, 1.02, false);
      win.position.set(x, upperY, 1.48);
      tower.add(win);
    }
    const sideWin = makeWindow(materials, textures, 0.8, 0.98, false);
    sideWin.rotation.y = Math.PI / 2;
    sideWin.position.set(1.115, upperY, 0.45);
    tower.add(sideWin);
    const sideWin2 = makeWindow(materials, textures, 0.8, 0.98, false);
    sideWin2.rotation.y = -Math.PI / 2;
    sideWin2.position.set(-1.115, upperY, 0.45);
    tower.add(sideWin2);

    // Top roof.
    const upperEave = postTop + 2.0;
    const upperRoof = buildHipRoof(tower, materials.roof, {
      eaveX: 1.74,
      eaveZ: 2.06,
      ridgeHalf: 0.62,
      eaveY: upperEave,
      ridgeY: upperEave + 0.92,
      lift: 0.27,
      trimMaterial: materials.darkWood
    });
    for (const side of [-1, 1]) {
      addFlyingTip(
        upperRoof,
        materials.darkWood,
        new Vector3(side * 0.7, upperEave + 0.98, 0),
        side,
        0,
        1.0
      );
    }
    // Brass finial.
    cylinder(tower, materials.brass, 0.045, 0.06, 0.46, 8, 0, upperEave + 1.18, 0, { cast: true });
    for (const [y, r] of [[upperEave + 1.12, 0.14], [upperEave + 1.24, 0.1], [upperEave + 1.34, 0.07]]) {
      const ring = new Mesh(new TorusGeometry(r, 0.016, 5, 14), materials.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      tower.add(ring);
    }
    const finial = new Mesh(new SphereGeometry(0.09, 10, 8), materials.brass);
    finial.position.y = upperEave + 1.5;
    tower.add(finial);

    // Red paper lanterns at the four corners of the lower eave.
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      cylinder(tower, materials.brass, 0.005, 0.005, 0.28, 4, sx * 1.72, postTop - 0.16, sz * 1.94, { cast: false });
      const lamp = makePaperLantern(materials, textures, 1.02);
      lamp.group.position.set(sx * 1.72, postTop - 0.44, sz * 1.94);
      tower.add(lamp.group);
      let light = null;
      if (sz > 0) {
        light = new PointLight("#ff8f54", 5.5, 5.5, 2);
        light.position.set(sx * 1.72, postTop - 0.42, sz * 2.2);
        light.castShadow = false;
        tower.add(light);
      }
      this.lanterns.push({ ...lamp, light });
    }

    // Covered link from the porch to the tower.
    const linkZ = 1.0;
    box(group, materials.deck, 1.0, 0.1, 1.2, 3.82, 0.33, linkZ, { cast: true });
    for (let i = 0; i < 3; i++) {
      box(group, materials.deck, 0.22, 0.09, 1.16, 4.14 + i * 0.18, 0.16 - i * 0.19, linkZ, { cast: true });
    }
    for (const z of [-0.58, 0.58]) {
      box(group, materials.darkWood, 0.12, 1.92, 0.12, 4.47, 1.34, linkZ + z, { cast: true });
      box(group, materials.darkWood, 0.07, 0.88, 0.07, 3.52, 0.78, linkZ + z, { cast: false });
      box(group, materials.darkWood, 0.94, 0.055, 0.075, 3.98, 1.2, linkZ + z, { cast: false });
      box(group, materials.darkWood, 0.94, 0.045, 0.06, 3.98, 0.92, linkZ + z, { cast: false });
    }
    box(group, materials.darkWood, 0.12, 0.12, 1.3, 4.47, 2.3, linkZ, { cast: true });
    const linkRoof = new Group();
    linkRoof.position.set(3.9, 0, linkZ);
    linkRoof.rotation.y = Math.PI / 2;
    group.add(linkRoof);
    buildShedRoof(linkRoof, materials.roof, {
      halfWidth: 0.76,
      backZ: -0.62,
      frontZ: 0.64,
      backY: 2.62,
      frontY: 2.34,
      lift: 0.13,
      trimMaterial: materials.darkWood
    });
  }

  _buildStoneLantern(x, y, z) {
    const { group, materials, textures } = this;
    const lantern = new Group();
    lantern.position.set(x, y, z);
    group.add(lantern);

    box(lantern, materials.stone, 0.62, 0.13, 0.62, 0, 0.065, 0, { cast: true });
    box(lantern, materials.stone, 0.44, 0.18, 0.44, 0, 0.21, 0, { cast: true });
    cylinder(lantern, materials.stone, 0.13, 0.18, 0.56, 8, 0, 0.56, 0, { cast: true });
    box(lantern, materials.stone, 0.5, 0.09, 0.5, 0, 0.88, 0, { cast: true });

    const chamber = new Group();
    chamber.position.y = 1.08;
    lantern.add(chamber);
    const stoneGlass = new MeshBasicMaterial({ color: new Color("#ffc078") });
    this.stoneLanternGlassMaterial = stoneGlass;
    box(chamber, stoneGlass, 0.31, 0.35, 0.31, 0, 0, 0, { cast: false });
    for (const px of [-0.16, 0.16]) {
      for (const pz of [-0.16, 0.16]) {
        box(chamber, materials.stone, 0.05, 0.41, 0.05, px, 0, pz, { cast: false });
      }
    }
    box(chamber, materials.stone, 0.46, 0.06, 0.46, 0, -0.205, 0, { cast: true });
    box(chamber, materials.stone, 0.46, 0.06, 0.46, 0, 0.205, 0, { cast: true });
    const cap = new Mesh(new ConeGeometry(0.45, 0.26, 4), materials.stone);
    cap.position.y = 0.35;
    cap.rotation.y = Math.PI / 4;
    cap.castShadow = true;
    chamber.add(cap);
    const finial = new Mesh(new SphereGeometry(0.07, 8, 6), materials.stone);
    finial.position.y = 0.51;
    chamber.add(finial);

    const glow = createGlowSprite(textures.glow, { color: "#ffbd75", scale: 1.05, opacity: 0.5 });
    glow.position.y = 1.08;
    lantern.add(glow);
    const light = new PointLight("#ffb369", 6, 5, 2);
    light.position.set(0, 1.1, 0);
    light.castShadow = false;
    lantern.add(light);
    this.stoneLanternLight = light;
    this.stoneLanternGlow = glow;

    const mossGeometry = new IcosahedronGeometry(0.18, 1);
    for (let i = 0; i < 4; i++) {
      const moss = new Mesh(mossGeometry, materials.leaf);
      moss.position.set((i - 1.5) * 0.16, 0.02, 0.33 + (i % 2) * 0.04);
      moss.scale.set(0.7, 0.2, 0.5);
      lantern.add(moss);
    }
  }

  _addRopeSpan(start, end, sag, height) {
    // Timber handrail: the old rope spans are retained as call sites, but the
    // new-Chinese house uses a straight walnut rail with a small cap.
    void sag;
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const length = Math.hypot(dx, dz);
    const rail = box(
      this.group,
      this.materials.darkWood,
      0.075,
      0.07,
      length + 0.04,
      (start.x + end.x) / 2,
      height,
      (start.z + end.z) / 2,
      { cast: true }
    );
    rail.rotation.y = Math.atan2(dx, dz);
    box(
      this.group,
      this.materials.darkWood,
      0.105,
      0.028,
      length + 0.04,
      (start.x + end.x) / 2,
      height + 0.045,
      (start.z + end.z) / 2,
      { cast: false }
    ).rotation.y = Math.atan2(dx, dz);
  }

  _addPot(position, radius, height) {
    const pot = new Group();
    pot.position.copy(position);
    this.group.add(pot);
    const body = cylinder(pot, this.materials.terracotta, radius * 0.82, radius, height, 12, 0, height / 2, 0, { cast: true });
    void body;
    cylinder(pot, this.materials.soil, radius * 0.86, radius * 0.86, 0.035, 12, 0, height - 0.01, 0, { cast: false });
    const rng = mulberry32(500 + Math.floor(radius * 1000));
    for (let i = 0; i < 5; i++) {
      const leaf = new Mesh(new IcosahedronGeometry(0.13 + rng() * 0.1, 1), this.materials.leaf);
      leaf.position.set((rng() - 0.5) * 0.3, height + 0.16 + rng() * 0.34, (rng() - 0.5) * 0.3);
      leaf.scale.set(1.1, 0.7 + rng() * 0.5, 1.0);
      leaf.castShadow = false;
      pot.add(leaf);
    }
    for (let i = 0; i < 5; i++) {
      const flower = new Mesh(new IcosahedronGeometry(0.035, 0), i % 2 ? this.materials.flowerCream : this.materials.flowerRose);
      flower.position.set((rng() - 0.5) * 0.32, height + 0.25 + rng() * 0.4, (rng() - 0.5) * 0.32);
      pot.add(flower);
    }
    return pot;
  }

  _buildStringLights() {
    const { group, materials } = this;
    const points = [
      new Vector3(-3.28, 2.39, 4.37),
      new Vector3(-2.1, 2.23, 4.42),
      new Vector3(-0.9, 2.32, 4.44),
      new Vector3(0.2, 2.18, 4.45),
      new Vector3(1.4, 2.32, 4.44),
      new Vector3(2.6, 2.21, 4.41),
      new Vector3(3.28, 2.39, 4.37)
    ];
    const curve = new CatmullRomCurve3(points, false, "centripetal");
    const wire = new Mesh(new TubeGeometry(curve, 44, 0.0075, 4, false), materials.darkMetal);
    wire.castShadow = false;
    group.add(wire);

    const count = 17;
    const bulbGeometry = new SphereGeometry(0.033, 8, 6);
    this.bulbs = [];
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const p = curve.getPoint(t);
      const bulb = new Mesh(bulbGeometry, this.bulbMaterial);
      bulb.position.set(p.x, p.y - 0.05, p.z);
      group.add(bulb);
      const glow = new Sprite(this.bulbGlowMaterial);
      glow.position.copy(bulb.position);
      glow.scale.setScalar(0.4);
      group.add(glow);
      this.bulbs.push(bulb);
    }
    // A second, shorter swag across the sheltered end of the porch.
    const second = new CatmullRomCurve3([
      new Vector3(-3.28, 2.36, 2.4),
      new Vector3(-1.8, 2.2, 2.7),
      new Vector3(-0.25, 2.34, 2.9)
    ], false, "centripetal");
    const wire2 = new Mesh(new TubeGeometry(second, 24, 0.006, 4, false), materials.darkMetal);
    group.add(wire2);
    for (let i = 1; i < 9; i++) {
      const p = second.getPoint(i / 9);
      const bulb = new Mesh(bulbGeometry, this.bulbMaterial);
      bulb.position.set(p.x, p.y - 0.045, p.z);
      group.add(bulb);
      const glow = new Sprite(this.bulbGlowMaterial);
      glow.position.copy(bulb.position);
      glow.scale.setScalar(0.34);
      group.add(glow);
      this.bulbs.push(bulb);
    }
  }

  _buildDetails() {
    const { group, materials } = this;
    const deckTop = 0.38;
    // Hanging lanterns under the veranda.
    for (const [x, z] of [[-2.1, 3.8], [2.05, 3.9]]) {
      const hanger = new Group();
      hanger.position.set(x, 2.35, z);
      group.add(hanger);
      const link = cylinder(hanger, materials.brass, 0.006, 0.006, 0.34, 4, 0, -0.17, 0, { cast: false });
      void link;
      const lamp = makePaperLantern(materials, this.textures, 1.18);
      lamp.group.position.set(0, -0.46, 0);
      lamp.group.rotation.x = 0;
      hanger.add(lamp.group);
      this.lanterns.push({ ...lamp, light: null });
    }

    // Firewood stack tucked against the left wall.
    const logMat = new MeshStandardMaterial({
      map: cloneTexture(this.textures.timber, 0.6, 1.2),
      color: new Color("#8c674a"),
      roughness: 0.95
    });
    const logGeo = new CylinderGeometry(0.09, 0.1, 0.8, 7);
    for (let i = 0; i < 12; i++) {
      const log = new Mesh(logGeo, logMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = 0.04;
      log.position.set(-3.5, 0.28 + Math.floor(i / 4) * 0.16, 1.36 + (i % 4) * 0.21);
      log.castShadow = i < 6;
      group.add(log);
    }
    // Driftwood leaning at the corner.
    // The old white driftwood capsule read as a stray pipe from the garden,
    // so the porch keeps only the low firewood stack for loose clutter.

    // A small shell on the railing cap.
    const shell = new Mesh(new SphereGeometry(0.06, 8, 6), materials.flowerCream);
    shell.scale.set(1.2, 0.35, 1);
    shell.position.set(0.96, deckTop + 1.08, 4.4);
    group.add(shell);

    // Rain chain at the far eave.
    for (let i = 0; i < 7; i++) {
      const ring = new Mesh(new TorusGeometry(0.03, 0.006, 5, 8), materials.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(3.4, 2.3 - i * 0.16, 2.8);
      group.add(ring);
    }

    // A little wind chime hanging near the door.
    const chimeGroup = new Group();
    chimeGroup.position.set(1.55, 2.36, 3.9);
    group.add(chimeGroup);
    for (let i = 0; i < 4; i++) {
      const chime = new Mesh(new CylinderGeometry(0.012, 0.012, 0.24 + i * 0.04, 5), materials.brass);
      chime.position.set((i - 1.5) * 0.045, -0.16 - i * 0.04, 0);
      chimeGroup.add(chime);
    }
    const chimeTop = new Mesh(new CylinderGeometry(0.016, 0.016, 0.06, 6), materials.darkWood);
    chimeTop.position.y = 0.02;
    chimeGroup.add(chimeTop);
  }

  _buildSmoke() {
    this.smoke = makeSmoke(this.textures);
    this.smoke.position.set(2.35, 5.34, -1.3);
    this.group.add(this.smoke);
  }

  applyMood(mood) {
    this.mood = mood;
    const glow = 0.42 + mood.interior * 0.78;
    this.windowGlowMaterial.color.setRGB(glow * 1.1, glow * 0.78, glow * 0.46);
    this.lanternGlassMaterial.color.setRGB(
      0.75 + mood.lamp * 0.55,
      0.5 + mood.lamp * 0.35,
      0.27 + mood.lamp * 0.18
    );
    const bulbGlow = 0.55 + mood.stringLights * 0.7;
    this.bulbMaterial.color.setRGB(bulbGlow * 1.16, bulbGlow * 0.87, bulbGlow * 0.56);
    this.bulbGlowMaterial.opacity = 0.18 + mood.stringLights * 0.62;
    const lightIntensity = mood.lamp;
    for (const lantern of this.lanterns) {
      if (lantern.light) lantern.light.intensity = 3.2 * lightIntensity;
      lantern.glow.material.opacity = (lantern.light ? 0.34 : 0.25) + mood.lamp * 0.2;
    }
    if (this.interiorLight) this.interiorLight.intensity = 2.0 + mood.interior * 4.5;
    if (this.interiorLampLight) this.interiorLampLight.intensity = 0.9 + mood.interior * 2.2;
    if (this.stoneLanternLight) this.stoneLanternLight.intensity = 1.1 + mood.lamp * 4.8;
    if (this.stoneLanternGlow) this.stoneLanternGlow.material.opacity = 0.14 + mood.lamp * 0.32;
    if (this.stoneLanternGlassMaterial) {
      this.stoneLanternGlassMaterial.color.setRGB(
        Math.min(1, 0.82 + mood.lamp * 0.16),
        Math.min(1, 0.52 + mood.lamp * 0.15),
        Math.min(1, 0.3 + mood.lamp * 0.08)
      );
    }
    if (this.materials.paperRed) {
      this.materials.paperRed.emissiveIntensity = 0.2 + mood.lamp * 0.42;
      this.materials.latticePaper.color.setRGB(
        0.58 + mood.interior * 0.17,
        0.4 + mood.interior * 0.14,
        0.24 + mood.interior * 0.1
      );
    }
    const smokeColor = new Color("#8e8173").lerp(new Color("#34414b"), mood.stars * 0.75);
    this.smoke.material.uniforms.uColor.value.copy(smokeColor);
    this.smoke.material.uniforms.uOpacity.value = 0.15 + mood.stars * 0.08;
  }

  setProjectionScale(scale) {
    if (this.smoke) this.smoke.material.uniforms.uProjectionScale.value = scale;
  }

  toggleDoor(force = null) {
    this.doorOpen = force === null ? !this.doorOpen : Boolean(force);
    this.doorTarget = this.doorOpen ? -1.78 : 0;
    return this.doorOpen;
  }

  toggleLights(force = null) {
    // Reserved for a future UI control; mood lighting remains ambient.
    void force;
  }

  update(dt, elapsed) {
    this._time += dt;
    this.doorOpenAmount = dampAngle(this.doorOpenAmount, this.doorTarget, 4.2, dt);
    this.doorPivot.rotation.y = this.doorOpenAmount;

    // A gentle, almost subconscious set of movements.
    if (this.cat) {
      this.cat.userData.body.scale.y = 0.62 + Math.sin(this._time * 1.3) * 0.012;
      this.cat.userData.head.rotation.z = 0.25 + Math.sin(this._time * 1.1 + 0.8) * 0.018;
    }
    if (this.weatherArrow) {
      this.weatherArrow.rotation.y = Math.sin(this._time * 0.12) * 0.32 + 0.4;
    }
    this._lanternFlicker += dt;
    const flicker = 1 + Math.sin(this._lanternFlicker * 6.2) * 0.018 + Math.sin(this._lanternFlicker * 17.3) * 0.009;
    for (const lantern of this.lanterns) {
      if (lantern.light) lantern.light.intensity = (this.mood?.lamp ?? 1) * 3.2 * flicker;
      if (lantern.glow) lantern.glow.material.opacity = (lantern.light ? 0.34 : 0.25) + (this.mood?.lamp ?? 1) * 0.2 * flicker;
    }
    if (this.interiorLight) this.interiorLight.intensity = (2.0 + (this.mood?.interior ?? 1) * 4.5) * (0.98 + Math.sin(this._time * 2.7) * 0.02);
    if (this.stoneLanternLight) {
      const stoneFlicker = 1 + Math.sin(this._time * 4.1 + 1.2) * 0.035 + Math.sin(this._time * 11.7) * 0.016;
      this.stoneLanternLight.intensity = (1.1 + (this.mood?.lamp ?? 1) * 4.8) * stoneFlicker;
      if (this.stoneLanternGlow) {
        this.stoneLanternGlow.material.opacity = (0.14 + (this.mood?.lamp ?? 1) * 0.32) * stoneFlicker;
      }
    }
    if (this.smoke) this.smoke.material.uniforms.uTime.value = elapsed;
    // Lanterns on the porch sway a millimetre or two.
    for (const lantern of this.lanterns) {
      if (lantern.body) lantern.body.rotation.z = Math.sin(this._time * 0.85 + lantern.body.position.x) * 0.012;
    }
  }

  get doorWorldPosition() {
    return new Vector3(0, BASE_Y + this.lift + 1.55, -1.2 + 2.2);
  }
}