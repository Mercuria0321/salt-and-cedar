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
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3
} from "three";
import { BASE_Y } from "./config.js";
import { cloneTexture } from "./textures.js";
import { createRockMaterial } from "./terrain.js";
import {
  createGlowSprite,
  makeRockGeometry,
  mulberry32,
  smoothstep
} from "./utils.js";

const DEG = Math.PI / 180;

export const COVE = {
  startAngle: 96 * DEG,
  endAngle: 176 * DEG,
  innerRadius: 10.9,
  stairStartAngle: 112 * DEG,
  stairEndAngle: 154 * DEG,
  stairTop: BASE_Y - 0.08,
  stairBottom: 0.52,
  stairCount: 25,
  lighthouse: { angle: 170.5 * DEG, radius: 14.55 }
};

export function coveOuterRadius(angle) {
  const span = COVE.endAngle - COVE.startAngle;
  const t = Math.min(1, Math.max(0, (angle - COVE.startAngle) / span));
  const bulge = Math.sin(t * Math.PI);
  return COVE.innerRadius + 4.15 + bulge * 1.45 + Math.sin(t * Math.PI * 5.2) * 0.32;
}

export function coveSandY(angle, radius) {
  const outer = coveOuterRadius(angle);
  const t = Math.min(1, Math.max(0, (radius - COVE.innerRadius) / (outer - COVE.innerRadius)));
  const ripple =
    Math.sin(angle * 9.3 + radius * 2.1) * 0.035 +
    Math.sin(radius * 5.4 - angle * 3.2) * 0.022;
  return 1.15 - t * 1.5 + ripple * (0.25 + t * 0.75);
}

// Approximate the cliff silhouette (absolute y, radius) so stairs can hug it.
const CLIFF_PROFILE = [
  [BASE_Y, 10.55],
  [BASE_Y - 0.18, 10.92],
  [BASE_Y - 0.56, 11.22],
  [BASE_Y - 1.16, 11.52],
  [BASE_Y - 1.92, 11.86],
  [BASE_Y - 2.82, 12.2],
  [BASE_Y - 3.78, 12.48],
  [BASE_Y - 4.85, 12.72]
];

function cliffRadiusAtY(y) {
  if (y >= CLIFF_PROFILE[0][0]) return CLIFF_PROFILE[0][1];
  for (let i = 0; i < CLIFF_PROFILE.length - 1; i++) {
    const [y0, r0] = CLIFF_PROFILE[i];
    const [y1, r1] = CLIFF_PROFILE[i + 1];
    if (y <= y0 && y >= y1) {
      const t = (y0 - y) / (y0 - y1);
      return r0 + (r1 - r0) * t;
    }
  }
  return CLIFF_PROFILE[CLIFF_PROFILE.length - 1][1];
}

export function stairSample(u) {
  const angle = COVE.stairStartAngle + (COVE.stairEndAngle - COVE.stairStartAngle) * u;
  const y = COVE.stairTop + (COVE.stairBottom - COVE.stairTop) * u;
  const radius = cliffRadiusAtY(y) + 0.72;
  return {
    angle,
    y,
    radius,
    x: Math.cos(angle) * radius,
    z: Math.sin(angle) * radius
  };
}

function beachPoint(angle, radius, lift = 0) {
  return new Vector3(
    Math.cos(angle) * radius,
    coveSandY(angle, radius) + lift,
    Math.sin(angle) * radius
  );
}

function beamBetween(parent, start, end, radius, material, segments = 6) {
  const direction = new Vector3().subVectors(end, start);
  const length = direction.length();
  if (length < 0.001) return null;
  const mesh = new Mesh(new CylinderGeometry(radius, radius, length, segments), material);
  mesh.position.copy(start).addScaledVector(direction, 0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.clone().normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildBeachGeometry() {
  const segments = 88;
  const rings = 26;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const rng = mulberry32(2093);
  const color = new Color();
  const dry = new Color("#d4c29f");
  const dryWarm = new Color("#c1ac88");
  const wet = new Color("#94866e");
  const deepWet = new Color("#6e695b");
  const span = COVE.endAngle - COVE.startAngle;

  for (let ri = 0; ri <= rings; ri++) {
    const t = ri / rings;
    for (let s = 0; s <= segments; s++) {
      const angle = COVE.startAngle + (s / segments) * span;
      const outer = coveOuterRadius(angle);
      const radius = COVE.innerRadius + (outer - COVE.innerRadius) * t;
      const y = coveSandY(angle, radius);
      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      uvs.push((s / segments) * 3.2, t * 2.6);

      color.copy(dry).lerp(dryWarm, 0.28 + Math.sin(angle * 7.1 + t * 4.0) * 0.2);
      color.lerp(wet, smoothstep(0.56, 0.82, t) * 0.72);
      color.lerp(deepWet, smoothstep(0.84, 1.0, t) * 0.72);
      const variation = 0.94 + rng() * 0.12;
      colors.push(color.r * variation, color.g * variation, color.b * variation);
    }
  }

  for (let ri = 0; ri < rings; ri++) {
    for (let s = 0; s < segments; s++) {
      const a = ri * (segments + 1) + s;
      const b = a + 1;
      const c = a + segments + 2;
      const d = a + segments + 1;
      indices.push(a, b, d, b, c, d);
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

function createBeach(textures) {
  const material = new MeshStandardMaterial({
    map: cloneTexture(textures.sand, 5.2, 3.4),
    bumpMap: cloneTexture(textures.sand, 5.2, 3.4, false),
    bumpScale: 0.045,
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    side: DoubleSide
  });
  const mesh = new Mesh(buildBeachGeometry(), material);
  mesh.name = "cove-sand";
  mesh.receiveShadow = true;
  return mesh;
}

function createStairs(textures) {
  const group = new Group();
  group.name = "cove-stairs";
  const wood = new MeshStandardMaterial({
    map: cloneTexture(textures.deck, 1.1, 1.1),
    color: new Color("#8d7457"),
    roughness: 0.84
  });
  const darkWood = new MeshStandardMaterial({
    map: cloneTexture(textures.timber, 0.7, 1.4),
    color: new Color("#5a4632"),
    roughness: 0.9
  });
  const rope = new MeshStandardMaterial({ color: "#b8a98b", roughness: 0.98 });
  const iron = new MeshStandardMaterial({ color: "#2c3433", metalness: 0.55, roughness: 0.46 });
  const glass = new MeshBasicMaterial({
    color: new Color("#ffd59b"),
    transparent: true,
    opacity: 0.72,
    toneMapped: false
  });

  const treads = [];
  const count = COVE.stairCount;
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const p = stairSample(u);
    const tread = new Mesh(new BoxGeometry(1.42, 0.15, 0.48), wood);
    tread.position.set(p.x, p.y - 0.075, p.z);
    tread.rotation.y = -p.angle - Math.PI / 2;
    tread.castShadow = true;
    tread.receiveShadow = true;
    group.add(tread);
    treads.push(p);

    if (i % 2 === 0) {
      const riser = new Mesh(new BoxGeometry(1.36, 0.19, 0.07), darkWood);
      riser.position.set(
        Math.cos(p.angle) * (p.radius + 0.19),
        p.y - 0.17,
        Math.sin(p.angle) * (p.radius + 0.19)
      );
      riser.rotation.y = -p.angle - Math.PI / 2;
      riser.castShadow = true;
      group.add(riser);
    }
  }

  // Two continuous stringers underneath the treads.
  for (const offset of [-0.64, 0.64]) {
    const points = treads.map((p, i) => {
      const tangentX = -Math.sin(p.angle);
      const tangentZ = Math.cos(p.angle);
      return new Vector3(
        p.x + tangentX * offset,
        p.y - (i === 0 ? 0.18 : 0.22),
        p.z + tangentZ * offset
      );
    });
    const curve = new CatmullRomCurve3(points);
    const stringer = new Mesh(new TubeGeometry(curve, 46, 0.065, 6, false), darkWood);
    stringer.castShadow = true;
    stringer.receiveShadow = true;
    group.add(stringer);
  }

  // Diagonal brackets tie the flight back into the cliff.
  for (let i = 3; i < count; i += 5) {
    const p = treads[i];
    const anchor = new Vector3(
      Math.cos(p.angle) * (p.radius - 0.58),
      p.y - 0.62,
      Math.sin(p.angle) * (p.radius - 0.58)
    );
    const foot = new Vector3(
      Math.cos(p.angle) * (p.radius + 0.18),
      p.y - 0.22,
      Math.sin(p.angle) * (p.radius + 0.18)
    );
    beamBetween(group, anchor, foot, 0.045, darkWood, 5);
  }

  // Rope railings on both sides, with lantern posts on the seaward side.
  const lanterns = [];
  for (const side of [-1, 1]) {
    const postPoints = [];
    for (let i = 0; i < count; i += 3) {
      const p = treads[i];
      const tangentX = -Math.sin(p.angle);
      const tangentZ = Math.cos(p.angle);
      const px = p.x + tangentX * 0.68 * side;
      const pz = p.z + tangentZ * 0.68 * side;
      const post = new Mesh(new BoxGeometry(0.065, 0.98, 0.065), darkWood);
      post.position.set(px, p.y + 0.46, pz);
      post.rotation.y = -p.angle;
      post.castShadow = true;
      group.add(post);
      postPoints.push(new Vector3(px, p.y + 0.94, pz));
    }
    for (const height of [0.38, 0.78]) {
      const points = postPoints.map((point) => point.clone().setY(point.y - (0.94 - height)));
      const curve = new CatmullRomCurve3(points);
      const rail = new Mesh(new TubeGeometry(curve, 52, 0.021, 5, false), rope);
      rail.castShadow = true;
      group.add(rail);
    }
  }

  // Four oil lanterns guide the descent.
  for (const u of [0.03, 0.34, 0.65, 0.95]) {
    const p = stairSample(u);
    const tangentX = -Math.sin(p.angle);
    const tangentZ = Math.cos(p.angle);
    const lx = p.x + tangentX * 0.68;
    const lz = p.z + tangentZ * 0.68;
    const pole = new Mesh(new CylinderGeometry(0.035, 0.05, 1.38, 6), iron);
    pole.position.set(lx, p.y + 0.68, lz);
    group.add(pole);
    const cap = new Mesh(new ConeGeometry(0.14, 0.13, 6), iron);
    cap.position.set(lx, p.y + 1.48, lz);
    group.add(cap);
    const body = new Mesh(new CylinderGeometry(0.075, 0.09, 0.22, 6), glass);
    body.position.set(lx, p.y + 1.26, lz);
    group.add(body);
    const base = new Mesh(new CylinderGeometry(0.1, 0.1, 0.05, 6), iron);
    base.position.set(lx, p.y + 1.13, lz);
    group.add(base);
    const glow = createGlowSprite(textures.glow, { color: "#ffc47a", scale: 0.95, opacity: 0.36 });
    glow.position.set(lx, p.y + 1.27, lz);
    group.add(glow);
    lanterns.push({ glow, body });
  }

  // Landing at the cliff edge, tying the path to the first tread.
  const top = stairSample(0);
  const landing = new Mesh(new BoxGeometry(1.62, 0.16, 2.85), wood);
  landing.position.set(
    Math.cos(top.angle) * (top.radius - 0.7),
    BASE_Y - 0.04,
    Math.sin(top.angle) * (top.radius - 0.7)
  );
  landing.rotation.y = -top.angle - Math.PI / 2;
  landing.castShadow = true;
  landing.receiveShadow = true;
  group.add(landing);
  for (const side of [-1, 1]) {
    const tx = -Math.sin(top.angle) * 0.78 * side;
    const tz = Math.cos(top.angle) * 0.78 * side;
    for (let k = 0; k < 3; k++) {
      const inset = 0.85 - k * 0.72;
      const px = Math.cos(top.angle) * (top.radius - 0.7 - inset) + tx;
      const pz = Math.sin(top.angle) * (top.radius - 0.7 - inset) + tz;
      const post = new Mesh(new BoxGeometry(0.06, 0.92, 0.06), darkWood);
      post.position.set(px, BASE_Y + 0.44, pz);
      group.add(post);
    }
    const inner = new Vector3(
      Math.cos(top.angle) * (top.radius - 1.55) + tx,
      BASE_Y + 0.9,
      Math.sin(top.angle) * (top.radius - 1.55) + tz
    );
    const outer = new Vector3(
      Math.cos(top.angle) * (top.radius + 0.25) + tx,
      BASE_Y + 0.9,
      Math.sin(top.angle) * (top.radius + 0.25) + tz
    );
    beamBetween(group, inner, outer, 0.028, rope, 5);
  }

  // A small deck where boots meet sand.
  const bottom = stairSample(1);
  const bottomDeck = new Mesh(new BoxGeometry(1.9, 0.14, 1.55), wood);
  bottomDeck.position.set(
    bottom.x + Math.cos(bottom.angle) * 0.35,
    bottom.y - 0.02,
    bottom.z + Math.sin(bottom.angle) * 0.35
  );
  bottomDeck.rotation.y = -bottom.angle - Math.PI / 2;
  bottomDeck.castShadow = true;
  bottomDeck.receiveShadow = true;
  group.add(bottomDeck);
  for (const sx of [-0.72, 0.72]) {
    for (const sz of [-0.5, 0.5]) {
      const px = bottomDeck.position.x + sx;
      const pz = bottomDeck.position.z + sz;
      const sand = coveSandY(bottom.angle, Math.hypot(px, pz));
      beamBetween(
        group,
        new Vector3(px, sand, pz),
        new Vector3(px, bottom.y + 0.2, pz),
        0.045,
        darkWood,
        5
      );
    }
  }

  return { group, lanterns, glass };
}

function createLighthouse(textures) {
  const group = new Group();
  group.name = "cove-lighthouse";
  const { angle, radius } = COVE.lighthouse;
  const baseY = coveSandY(angle, radius) + 0.08;
  group.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
  group.rotation.y = Math.PI / 2 - angle;

  const stone = createRockMaterial(textures, { color: "#8f8879", mapRepeat: [1.5, 1.1] });
  const white = new MeshStandardMaterial({ color: "#e4dccb", roughness: 0.82 });
  const band = new MeshStandardMaterial({ color: "#8e443a", roughness: 0.86 });
  const dark = new MeshStandardMaterial({ color: "#2a3231", metalness: 0.55, roughness: 0.42 });
  const brass = new MeshStandardMaterial({ color: "#b28b55", metalness: 0.72, roughness: 0.32 });
  const windowMat = new MeshBasicMaterial({ color: new Color("#ffdc9f"), toneMapped: false });

  // Weathered rocks bed the plinth into the tideline.
  const baseRockMaterial = createRockMaterial(textures, { color: "#6f6a5e", mapRepeat: [1.2, 1.0] });
  const baseRng = mulberry32(5521);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + baseRng() * 0.4;
    const rock = new Mesh(makeRockGeometry(8800 + i, 1, 0.34), baseRockMaterial);
    const s = 0.55 + baseRng() * 0.55;
    rock.scale.set(s * 1.5, s * 0.8, s * 1.3);
    rock.position.set(
      Math.cos(a) * (1.1 + baseRng() * 0.5),
      -0.12 + baseRng() * 0.14,
      Math.sin(a) * (1.1 + baseRng() * 0.5)
    );
    rock.rotation.set(baseRng() * Math.PI, baseRng() * Math.PI, baseRng() * Math.PI);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  const plinth = new Mesh(new CylinderGeometry(1.24, 1.42, 0.72, 16), stone);
  plinth.position.y = 0.36;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const tower = new Mesh(new CylinderGeometry(0.56, 0.98, 6.7, 16), white);
  tower.position.y = 0.72 + 3.35;
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  for (const [y, height] of [[2.15, 0.52], [5.05, 0.58]]) {
    const t = (y - 0.72) / 6.7;
    const r = 0.98 + (0.56 - 0.98) * t + 0.018;
    const stripe = new Mesh(new CylinderGeometry(r - 0.03, r, height, 16), band);
    stripe.position.y = y;
    stripe.castShadow = true;
    group.add(stripe);
  }

  // Door, steps and small dark windows on the cove-facing side.
  const door = new Mesh(new BoxGeometry(0.42, 0.8, 0.08), dark);
  door.position.set(0, 1.25, 0.95);
  group.add(door);
  const lintel = new Mesh(new BoxGeometry(0.52, 0.09, 0.14), stone);
  lintel.position.set(0, 1.7, 0.95);
  group.add(lintel);
  const step = new Mesh(new BoxGeometry(0.66, 0.12, 0.34), stone);
  step.position.set(0, 0.78, 1.05);
  step.castShadow = true;
  group.add(step);

  for (const [y, w, h] of [[3.05, 0.19, 0.3], [4.25, 0.16, 0.25], [5.55, 0.14, 0.22]]) {
    const t = (y - 0.72) / 6.7;
    const r = 0.98 + (0.56 - 0.98) * t + 0.02;
    const win = new Mesh(new BoxGeometry(w, h, 0.06), windowMat);
    win.position.set(0, y, r);
    group.add(win);
    const frame = new Mesh(new BoxGeometry(w + 0.07, h + 0.07, 0.035), brass);
    frame.position.set(0, y, r - 0.035);
    group.add(frame);
  }

  // Gallery deck and railing.
  const gallery = new Mesh(new CylinderGeometry(0.88, 0.88, 0.14, 16), dark);
  gallery.position.y = 7.35;
  gallery.castShadow = true;
  group.add(gallery);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const post = new Mesh(new CylinderGeometry(0.014, 0.014, 0.48, 5), dark);
    post.position.set(Math.cos(a) * 0.82, 7.62, Math.sin(a) * 0.82);
    group.add(post);
  }
  const rail = new Mesh(new TorusGeometry(0.82, 0.018, 5, 32), dark);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 7.86;
  group.add(rail);

  // Lantern room: warm glass, mullions, roof and finial.
  const lanternGlass = new Mesh(
    new CylinderGeometry(0.48, 0.5, 0.82, 12),
    new MeshBasicMaterial({
      color: new Color("#ffd7a0"),
      transparent: true,
      opacity: 0.7,
      toneMapped: false
    })
  );
  lanternGlass.position.y = 7.86;
  group.add(lanternGlass);
  const lens = new Mesh(new SphereGeometry(0.22, 10, 8), new MeshBasicMaterial({
    color: new Color("#fff2cc"),
    toneMapped: false
  }));
  lens.position.y = 7.86;
  group.add(lens);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mullion = new Mesh(new BoxGeometry(0.025, 0.84, 0.025), dark);
    mullion.position.set(Math.cos(a) * 0.49, 7.86, Math.sin(a) * 0.49);
    group.add(mullion);
  }
  const roof = new Mesh(new ConeGeometry(0.72, 0.55, 12), band);
  roof.position.y = 8.54;
  roof.castShadow = true;
  group.add(roof);
  const finial = new Mesh(new SphereGeometry(0.09, 8, 6), brass);
  finial.position.y = 8.88;
  group.add(finial);
  const rod = new Mesh(new CylinderGeometry(0.016, 0.016, 0.42, 5), dark);
  rod.position.y = 9.08;
  group.add(rod);

  const lampGlow = createGlowSprite(textures.glow, { color: "#ffd8a2", scale: 2.8, opacity: 0.38 });
  lampGlow.position.y = 7.88;
  group.add(lampGlow);

  // Rotating beams, invisible in daylight.
  const beamGroup = new Group();
  beamGroup.position.y = 7.9;
  group.add(beamGroup);
  const beamMaterial = new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color("#ffe1ac") },
      uOpacity: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float fade = smoothstep(0.0, 0.94, vUv.y);
        fade *= fade;
        gl_FragColor = vec4(uColor, fade * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    toneMapped: false
  });
  for (let i = 0; i < 2; i++) {
    const geometry = new ConeGeometry(0.85, 20, 18, 1, true);
    geometry.translate(0, -10, 0);
    geometry.rotateX(Math.PI / 2);
    const beam = new Mesh(geometry, beamMaterial);
    beam.rotation.y = i * Math.PI;
    beamGroup.add(beam);
  }

  // Keeper's shed tucked behind the tower.
  const shed = new Group();
  shed.position.set(-1.55, 0, -0.8);
  shed.rotation.y = 0.12;
  group.add(shed);
  const shedFooting = new Mesh(new BoxGeometry(1.95, 0.24, 1.75), stone);
  shedFooting.position.y = 0.04;
  shedFooting.receiveShadow = true;
  shed.add(shedFooting);
  const shedBody = new Mesh(new BoxGeometry(1.75, 1.45, 1.55), white);
  shedBody.position.y = 0.72;
  shedBody.castShadow = true;
  shedBody.receiveShadow = true;
  shed.add(shedBody);
  for (const side of [-1, 1]) {
    const slope = new Mesh(new BoxGeometry(1.95, 0.08, 0.95), band);
    slope.position.set(0, 1.58, side * 0.4);
    slope.rotation.x = side * 0.5;
    slope.castShadow = true;
    shed.add(slope);
  }
  const shedDoor = new Mesh(new BoxGeometry(0.42, 0.78, 0.06), dark);
  shedDoor.position.set(0.36, 0.42, 0.79);
  shed.add(shedDoor);
  const shedWin = new Mesh(new BoxGeometry(0.26, 0.22, 0.05), windowMat);
  shedWin.position.set(-0.34, 0.86, 0.79);
  shed.add(shedWin);

  // White picket fence with a gap for the path.
  const fence = new Group();
  group.add(fence);
  const fenceRadius = 2.25;
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const deg = (a / DEG) % 360;
    if (deg > 68 && deg < 112) continue;
    const x = Math.cos(a) * fenceRadius;
    const z = Math.sin(a) * fenceRadius;
    const post = new Mesh(new BoxGeometry(0.06, 0.62, 0.06), white);
    post.position.set(x, 0.34, z);
    group.add(post);
    if (i % 2 === 0) {
      const nextA = ((i + 2) / 22) * Math.PI * 2;
      const nx = Math.cos(nextA) * fenceRadius;
      const nz = Math.sin(nextA) * fenceRadius;
      const degNext = (nextA / DEG) % 360;
      if (!(degNext > 68 && degNext < 112)) {
        beamBetween(
          group,
          new Vector3(x, 0.52, z),
          new Vector3(nx, 0.52, nz),
          0.018,
          white,
          5
        );
        beamBetween(
          group,
          new Vector3(x, 0.3, z),
          new Vector3(nx, 0.3, nz),
          0.014,
          white,
          5
        );
      }
    }
  }

  return {
    group,
    beamGroup,
    beamMaterial,
    lampGlow,
    lanternGlass,
    lens,
    baseY
  };
}

function createTidePools(textures) {
  const group = new Group();
  const water = new MeshStandardMaterial({
    color: new Color("#235b61"),
    roughness: 0.09,
    metalness: 0.45,
    transparent: true,
    opacity: 0.92
  });
  const wetRim = new MeshStandardMaterial({
    color: new Color("#7b715e"),
    roughness: 1
  });
  const rockMaterial = createRockMaterial(textures, { color: "#777164", mapRepeat: [1.1, 0.9] });
  const rng = mulberry32(3401);
  const pools = [
    { angle: 131 * DEG, radius: 13.25, sx: 1.25, sz: 0.72, rotation: 0.5 },
    { angle: 157 * DEG, radius: 13.9, sx: 0.92, sz: 0.58, rotation: -0.7 }
  ];
  for (let i = 0; i < pools.length; i++) {
    const pool = pools[i];
    const center = beachPoint(pool.angle, pool.radius);
    const rim = new Mesh(new CircleGeometry(1.16, 28), wetRim);
    rim.rotation.x = -Math.PI / 2;
    rim.scale.set(pool.sx, pool.sz, 1);
    rim.position.set(center.x, center.y + 0.012, center.z);
    rim.rotation.z = pool.rotation;
    group.add(rim);

    const surface = new Mesh(new CircleGeometry(1.0, 28), water);
    surface.rotation.x = -Math.PI / 2;
    surface.scale.set(pool.sx, pool.sz, 1);
    surface.position.set(center.x, center.y + 0.035, center.z);
    surface.rotation.z = pool.rotation;
    group.add(surface);

    const stones = 15;
    for (let s = 0; s < stones; s++) {
      const a = (s / stones) * Math.PI * 2 + rng() * 0.2;
      const stone = new Mesh(makeRockGeometry(5100 + i * 30 + s, 1, 0.3), rockMaterial);
      const scale = 0.1 + rng() * 0.18;
      stone.scale.set(scale * 1.3, scale * 0.8, scale * 1.1);
      stone.position.set(
        center.x + Math.cos(a) * pool.sx * 1.08,
        center.y + 0.05,
        center.z + Math.sin(a) * pool.sz * 1.08
      );
      stone.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      stone.castShadow = true;
      group.add(stone);
    }
  }
  return { group, water };
}

function createBeachProps(textures) {
  const group = new Group();
  const driftwoodMaterial = new MeshStandardMaterial({
    color: "#a28d73",
    roughness: 0.98,
    flatShading: true
  });
  const seaweedMaterial = new MeshStandardMaterial({ color: "#414a35", roughness: 1 });
  const rng = mulberry32(7281);

  const logs = [
    { angle: 121 * DEG, radius: 13.45, rot: 0.7, length: 2.6 },
    { angle: 146 * DEG, radius: 14.05, rot: -0.4, length: 2.0 }
  ];
  for (let i = 0; i < logs.length; i++) {
    const log = logs[i];
    const base = beachPoint(log.angle, log.radius, 0.13);
    const dir = new Vector3(Math.cos(log.rot), 0, Math.sin(log.rot));
    const points = [
      base.clone().addScaledVector(dir, -log.length * 0.5),
      base.clone().add(new Vector3(0, 0.09, 0)).addScaledVector(dir, -log.length * 0.15),
      base.clone().add(new Vector3(0, 0.05, 0)).addScaledVector(dir, log.length * 0.5)
    ];
    const curve = new CatmullRomCurve3(points);
    const tube = new Mesh(new TubeGeometry(curve, 16, 0.105 + i * 0.02, 7, false), driftwoodMaterial);
    tube.castShadow = true;
    tube.receiveShadow = true;
    group.add(tube);
    for (let b = 0; b < 3; b++) {
      const t = 0.2 + b * 0.26;
      const at = curve.getPoint(t);
      const stub = new Mesh(new CylinderGeometry(0.022, 0.055, 0.6, 5), driftwoodMaterial);
      stub.position.copy(at);
      stub.position.y += 0.22;
      stub.rotation.set(0.7 + rng() * 0.3, b * 2.1, 0.8);
      group.add(stub);
    }
  }

  // Faded buoys left above the tide line.
  const buoyMats = [
    new MeshStandardMaterial({ color: "#a5503f", roughness: 0.88 }),
    new MeshStandardMaterial({ color: "#d8c7a4", roughness: 0.9 })
  ];
  const buoys = [
    { angle: 138 * DEG, radius: 14.35, mat: 0 },
    { angle: 128 * DEG, radius: 14.55, mat: 1 }
  ];
  for (let i = 0; i < buoys.length; i++) {
    const b = buoys[i];
    const p = beachPoint(b.angle, b.radius, 0.18);
    const body = new Mesh(new SphereGeometry(0.2, 9, 7), buoyMats[b.mat]);
    body.scale.set(1, 1.45, 1);
    body.position.copy(p);
    body.rotation.z = 0.35;
    body.castShadow = true;
    group.add(body);
    const stick = new Mesh(new CylinderGeometry(0.018, 0.022, 0.5, 5), driftwoodMaterial);
    stick.position.set(p.x, p.y + 0.34, p.z);
    stick.rotation.z = 0.3;
    group.add(stick);
  }

  // Strands of weed trace the last high-water line.
  for (let i = 0; i < 7; i++) {
    const angle = (102 + i * 10.4) * DEG;
    const p = beachPoint(angle, 14.85 + rng() * 0.55, 0.035);
    const dir = new Vector3(Math.cos(angle + 1.2), 0, Math.sin(angle + 1.2));
    const curve = new CatmullRomCurve3([
      p.clone().addScaledVector(dir, -0.8 - rng() * 0.6),
      p.clone().add(new Vector3(0, 0.01, 0)),
      p.clone().addScaledVector(dir, 0.75 + rng() * 0.6)
    ]);
    const weed = new Mesh(new TubeGeometry(curve, 10, 0.018, 4, false), seaweedMaterial);
    group.add(weed);
  }

  return group;
}

function createHeadlands(textures) {
  const group = new Group();
  const darkRock = createRockMaterial(textures, { color: "#6e6b61", mapRepeat: [2.1, 1.4] });
  const wetRock = createRockMaterial(textures, { color: "#565b57", mapRepeat: [1.6, 1.2] });
  const rng = mulberry32(9917);
  const clusters = [
    { angle: 95 * DEG, count: 9, radius: 12.0 },
    { angle: 177 * DEG, count: 11, radius: 13.4 }
  ];
  for (let c = 0; c < clusters.length; c++) {
    const cluster = clusters[c];
    for (let i = 0; i < cluster.count; i++) {
      const angle = cluster.angle + (rng() - 0.5) * 0.24;
      const radius = cluster.radius + rng() * 4.2;
      const size = 0.55 + Math.pow(rng(), 1.5) * 2.5;
      const rock = new Mesh(makeRockGeometry(6100 + c * 40 + i, 1, 0.34), i % 3 === 0 ? wetRock : darkRock);
      rock.scale.set(size * (0.8 + rng() * 0.7), size * (0.55 + rng() * 0.8), size * (0.8 + rng() * 0.7));
      rock.position.set(
        Math.cos(angle) * radius,
        -0.5 + size * (0.3 + rng() * 0.34),
        Math.sin(angle) * radius
      );
      rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }
  }

  // A sea stack beyond the lighthouse anchors the western end of the cove.
  const stackAngle = 181 * DEG;
  const stack = new Mesh(makeRockGeometry(6431, 2, 0.36), darkRock);
  stack.scale.set(2.3, 4.4, 2.0);
  stack.position.set(Math.cos(stackAngle) * 17.4, 1.0, Math.sin(stackAngle) * 17.4);
  stack.rotation.y = 0.7;
  stack.castShadow = true;
  stack.receiveShadow = true;
  group.add(stack);

  return group;
}

function createBeachRocks(textures) {
  const group = new Group();
  const material = createRockMaterial(textures, { color: "#80796a", mapRepeat: [1.2, 0.9] });
  const rng = mulberry32(4319);
  for (let i = 0; i < 26; i++) {
    const angle = COVE.startAngle + rng() * (COVE.endAngle - COVE.startAngle);
    const outer = coveOuterRadius(angle);
    const radius = 12.2 + rng() * (outer - 12.0);
    const size = 0.12 + Math.pow(rng(), 2.2) * 0.55;
    const rock = new Mesh(makeRockGeometry(7200 + i, 1, 0.32), material);
    rock.scale.set(size * (1.1 + rng() * 0.7), size * (0.55 + rng() * 0.5), size * (1.1 + rng() * 0.6));
    rock.position.set(
      Math.cos(angle) * radius,
      coveSandY(angle, radius) + size * 0.3,
      Math.sin(angle) * radius
    );
    rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }
  return group;
}

function createFoam(textures) {
  const group = new Group();
  const material = new MeshBasicMaterial({
    map: textures.foam,
    color: new Color("#f4eee0"),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false
  });
  const rng = mulberry32(8831);
  const geometry = new PlaneGeometry(1, 1);
  const span = COVE.endAngle - COVE.startAngle;
  for (let i = 0; i < 24; i++) {
    const angle = COVE.startAngle + (i / 24) * span + (rng() - 0.5) * 0.02;
    const outer = coveOuterRadius(angle);
    const radius = outer + 0.15 + rng() * 0.7;
    const patch = new Mesh(geometry, material);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rng() * Math.PI;
    patch.position.set(Math.cos(angle) * radius, 0.045 + rng() * 0.012, Math.sin(angle) * radius);
    patch.scale.set(1.6 + rng() * 2.6, 0.5 + rng() * 1.1, 1);
    group.add(patch);
  }
  // A second, thinner line where the sand is still wet.
  for (let i = 0; i < 12; i++) {
    const angle = COVE.startAngle + ((i + 0.4) / 12) * span;
    const outer = coveOuterRadius(angle);
    const t = 1.15 / 1.5;
    const radius = COVE.innerRadius + (outer - COVE.innerRadius) * (t - 0.035);
    const patch = new Mesh(geometry, material);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rng() * Math.PI;
    patch.position.set(Math.cos(angle) * radius, 0.05, Math.sin(angle) * radius);
    patch.scale.set(1.3 + rng() * 1.8, 0.2 + rng() * 0.28, 1);
    group.add(patch);
  }
  return { group, material };
}

function createSteppingPath(textures) {
  const group = new Group();
  const material = new MeshStandardMaterial({
    map: cloneTexture(textures.stone, 1.2, 1.2),
    color: new Color("#8f8a7e"),
    roughness: 0.94,
    flatShading: true
  });
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const angle = (154 + u * 13) * DEG;
    const radius = 13.1 + u * 0.55;
    const stone = new Mesh(makeRockGeometry(8100 + i, 1, 0.2), material);
    const p = beachPoint(angle, radius, 0.055);
    stone.position.copy(p);
    stone.scale.set(0.28 + (i % 3) * 0.04, 0.06, 0.22 + (i % 2) * 0.04);
    stone.rotation.y = angle + i;
    stone.receiveShadow = true;
    group.add(stone);
  }
  return group;
}

export function createCove(scene, textures) {
  const group = new Group();
  group.name = "sheltered-cove";

  const beach = createBeach(textures);
  group.add(beach);
  const stairs = createStairs(textures);
  group.add(stairs.group);
  const lighthouse = createLighthouse(textures);
  group.add(lighthouse.group);
  const pools = createTidePools(textures);
  group.add(pools.group);
  group.add(createBeachProps(textures));
  group.add(createHeadlands(textures));
  group.add(createBeachRocks(textures));
  group.add(createSteppingPath(textures));
  const foam = createFoam(textures);
  group.add(foam.group);

  scene.add(group);

  let lanternFlicker = 1;
  let lampMood = 0.85;
  let foamMood = 0.13;
  const api = {
    group,
    beach,
    stairs: stairs.group,
    lighthouse: lighthouse.group,
    dynamicRoots: [lighthouse.beamGroup],
    applyMood(mood) {
      const stars = mood.stars ?? 0;
      const lamp = mood.lamp ?? 1;
      lampMood = lamp;
      foamMood = 0.13 + stars * 0.03;
      lighthouse.beamMaterial.uniforms.uOpacity.value = stars * 0.09;
      lighthouse.beamGroup.visible = stars > 0.05;
      lighthouse.lampGlow.material.opacity = 0.16 + stars * 0.62;
      lighthouse.lanternGlass.material.opacity = 0.55 + stars * 0.38;
      lighthouse.lens.material.color.setRGB(0.8 + stars * 0.2, 0.68 + stars * 0.26, 0.44 + stars * 0.3);
      for (const lantern of stairs.lanterns) {
        lantern.glow.material.opacity = 0.25 + lamp * 0.22;
      }
      stairs.glass.opacity = 0.45 + lamp * 0.14;
      foam.material.opacity = foamMood;
    },
    update(dt, elapsed) {
      lighthouse.beamGroup.rotation.y = elapsed * 0.15;
      lanternFlicker =
        0.84 +
        Math.sin(elapsed * 9.1) * 0.08 +
        Math.sin(elapsed * 17.3 + 1.4) * 0.05 +
        Math.sin(elapsed * 3.7 + 0.6) * 0.03;
      stairs.glass.opacity = 0.45 + lampMood * 0.14 + lanternFlicker * 0.03;
      for (let i = 0; i < stairs.lanterns.length; i++) {
        const lantern = stairs.lanterns[i];
        lantern.glow.material.opacity = (0.25 + lampMood * 0.22) * lanternFlicker;
        lantern.glow.scale.setScalar(0.95 + Math.sin(elapsed * 7.2 + i * 1.7) * 0.05);
      }
      foam.material.opacity = foamMood + Math.sin(elapsed * 0.47) * 0.035;
    }
  };

  api.applyMood({ stars: 0, lamp: 0.85 });
  return api;
}