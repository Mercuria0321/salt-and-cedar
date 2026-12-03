import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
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
  PointLight,
  Points,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector3
} from "three";
import { BASE_Y } from "./config.js";
import { cloneTexture } from "./textures.js";
import { createRockMaterial } from "./terrain.js";
import { coveSandY } from "./coast.js";
import {
  createGlowSprite,
  damp,
  makeRockGeometry,
  mulberry32
} from "./utils.js";

function orientedCylinder(parent, start, end, radiusTop, radiusBottom, material, segments = 8) {
  const direction = new Vector3().subVectors(end, start);
  const length = direction.length();
  const mesh = new Mesh(new CylinderGeometry(radiusTop, radiusBottom, length, segments), material);
  mesh.position.copy(start).addScaledVector(direction, 0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.clone().normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function createChair(materials) {
  const chair = new Group();
  const wood = materials.chairWood;
  const cushion = materials.cushion;
  // Legs.
  for (const x of [-0.31, 0.31]) {
    const leg = new Mesh(new CylinderGeometry(0.028, 0.036, 0.48, 5), wood);
    leg.position.set(x, 0.24, 0.1);
    leg.rotation.x = 0.18;
    leg.castShadow = true;
    chair.add(leg);
    const backLeg = new Mesh(new CylinderGeometry(0.028, 0.036, 0.58, 5), wood);
    backLeg.position.set(x, 0.27, -0.2);
    backLeg.rotation.x = -0.2;
    backLeg.castShadow = true;
    chair.add(backLeg);
  }
  // Wide slatted seat.
  for (let i = 0; i < 4; i++) {
    const slat = new Mesh(new BoxGeometry(0.67, 0.035, 0.12), wood);
    slat.position.set(0, 0.44, -0.2 + i * 0.13);
    slat.castShadow = true;
    chair.add(slat);
  }
  // Sloping back.
  for (let i = 0; i < 6; i++) {
    const slat = new Mesh(new BoxGeometry(0.66, 0.075, 0.035), wood);
    slat.position.set(0, 0.56 + i * 0.115, -0.25 - i * 0.027);
    slat.castShadow = true;
    chair.add(slat);
  }
  // Arms.
  for (const x of [-0.38, 0.38]) {
    const arm = new Mesh(new BoxGeometry(0.12, 0.035, 0.62), wood);
    arm.position.set(x, 0.65, 0.02);
    arm.castShadow = true;
    chair.add(arm);
    const support = new Mesh(new BoxGeometry(0.05, 0.22, 0.05), wood);
    support.position.set(x, 0.54, 0.28);
    support.castShadow = true;
    chair.add(support);
  }
  const seatCushion = new Mesh(new BoxGeometry(0.58, 0.05, 0.45), cushion);
  seatCushion.position.set(0, 0.48, 0.02);
  chair.add(seatCushion);
  return chair;
}

function createFirepit(materials, textures) {
  const group = new Group();
  const rng = mulberry32(3312);
  const stoneGeo = makeRockGeometry(6001, 1, 0.3);
  for (let i = 0; i < 11; i++) {
    const angle = (i / 11) * Math.PI * 2;
    const stone = new Mesh(stoneGeo, materials.fireStone);
    const size = 0.28 + rng() * 0.18;
    stone.scale.set(size * 1.3, size * 0.7, size * 0.9);
    stone.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    stone.position.set(Math.cos(angle) * 0.85, 0.15, Math.sin(angle) * 0.85);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }
  // Ash and ember bed.
  const ash = new Mesh(new CircleGeometry(0.72, 32), materials.ash);
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 0.05;
  group.add(ash);
  const emberBed = new Mesh(new CircleGeometry(0.62, 32), materials.emberBed);
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.y = 0.065;
  group.add(emberBed);

  const logGeo = new CylinderGeometry(0.085, 0.1, 1.05, 7);
  const logs = [];
  for (let i = 0; i < 5; i++) {
    const log = new Mesh(logGeo, materials.charredWood);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i / 5) * Math.PI + 0.15;
    log.rotation.x = (rng() - 0.5) * 0.35;
    log.position.set((rng() - 0.5) * 0.22, 0.17 + i * 0.09, (rng() - 0.5) * 0.22);
    log.castShadow = true;
    group.add(log);
    logs.push(log);
  }

  const flameMaterial = new MeshBasicMaterial({
    map: textures.flame,
    color: new Color("#ffcf91"),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    toneMapped: false
  });
  const flames = [];
  for (let i = 0; i < 3; i++) {
    const flame = new Mesh(new PlaneGeometry(0.82, 1.48), flameMaterial);
    flame.position.set(0, 0.84, 0);
    flame.rotation.y = (i / 3) * Math.PI;
    group.add(flame);
    flames.push(flame);
  }
  const fireGlow = createGlowSprite(textures.glow, { color: "#ff9d48", scale: 2.9, opacity: 0.45 });
  fireGlow.position.set(0, 0.52, 0);
  group.add(fireGlow);
  const fireLight = new PointLight("#ff9445", 0, 8.5, 2);
  fireLight.position.set(0, 0.8, 0);
  group.add(fireLight);

  // Rising embers.
  const emberCount = 46;
  const positions = new Float32Array(emberCount * 3);
  const phases = new Float32Array(emberCount);
  const sizes = new Float32Array(emberCount);
  const rr = mulberry32(77);
  for (let i = 0; i < emberCount; i++) {
    positions[i * 3] = (rr() - 0.5) * 0.6;
    positions[i * 3 + 1] = 0.2 + rr() * 0.2;
    positions[i * 3 + 2] = (rr() - 0.5) * 0.6;
    phases[i] = rr();
    sizes[i] = 0.025 + rr() * 0.045;
  }
  const emberGeo = new BufferGeometry();
  emberGeo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  emberGeo.setAttribute("aPhase", new Float32BufferAttribute(phases, 1));
  emberGeo.setAttribute("aSize", new Float32BufferAttribute(sizes, 1));
  const emberMat = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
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
        float life = fract(aPhase + uTime * (0.14 + aPhase * 0.08));
        vec3 p = position;
        p.y += life * 2.6;
        p.x += sin(life * 5.0 + aPhase * 40.0) * 0.22 * life;
        p.z += cos(life * 4.0 + aPhase * 24.0) * 0.18 * life;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uProjectionScale / max(-mv.z, 1.0);
        vAlpha = smoothstep(0.0, 0.1, life) * (1.0 - life);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float alpha = tex.a * vAlpha * uOpacity;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(1.0, 0.45, 0.12, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending
  });
  const embers = new Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  group.add(embers);

  // Invisible but raycastable click target.
  const hitbox = new Mesh(
    new SphereGeometry(0.85, 8, 6),
    new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
  );
  hitbox.position.y = 0.65;
  const interaction = { type: "fire", label: "点燃 / 熄灭 炉火" };
  hitbox.userData.interaction = interaction;
  group.add(hitbox);

  return {
    group,
    flames,
    flameMaterial,
    fireLight,
    fireGlow,
    embers,
    emberBed,
    hitbox,
    interaction
  };
}

function createTelescope(materials) {
  const group = new Group();
  const brass = materials.brass;
  const dark = materials.darkMetal;
  const apex = new Vector3(0, 1.15, 0);
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.4;
    const base = new Vector3(Math.cos(angle) * 0.45, 0, Math.sin(angle) * 0.45);
    orientedCylinder(group, base, apex, 0.02, 0.026, dark, 5);
  }
  // A pivot and a brass barrel aimed out to sea.
  const pivot = new Mesh(new SphereGeometry(0.09, 8, 6), brass);
  pivot.position.copy(apex);
  group.add(pivot);
  const start = new Vector3(-0.08, 1.25, 0.36);
  const end = new Vector3(-0.05, 1.48, -0.82);
  orientedCylinder(group, start, end, 0.075, 0.11, brass, 12);
  const lens = new Mesh(new CircleGeometry(0.085, 16), materials.lens);
  lens.position.copy(end);
  lens.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), end.clone().sub(start).normalize());
  group.add(lens);
  // Focus wheel.
  const wheel = new Mesh(new CylinderGeometry(0.07, 0.07, 0.025, 14), dark);
  wheel.position.set(0.04, 1.33, -0.14);
  wheel.rotation.z = Math.PI / 2;
  group.add(wheel);
  return group;
}

function createLookout(materials) {
  const group = new Group();
  const bench = new Group();
  group.add(bench);
  const wood = materials.driftwood;
  for (const x of [-0.7, 0.7]) {
    const leg = new Mesh(new CylinderGeometry(0.08, 0.1, 0.48, 6), wood);
    leg.position.set(x, 0.24, 0);
    leg.rotation.z = x * 0.09;
    leg.castShadow = true;
    bench.add(leg);
  }
  const seat = new Mesh(new BoxGeometry(1.8, 0.16, 0.55), wood);
  seat.position.set(0, 0.53, 0);
  seat.rotation.z = -0.01;
  seat.castShadow = true;
  bench.add(seat);
  const back = new Mesh(new BoxGeometry(1.8, 0.55, 0.12), wood);
  back.position.set(0, 0.82, -0.28);
  back.rotation.x = -0.18;
  back.castShadow = true;
  bench.add(back);
  const blanket = new Mesh(new BoxGeometry(0.55, 0.035, 0.4), materials.cushion);
  blanket.position.set(-0.5, 0.62, 0.02);
  blanket.rotation.y = 0.15;
  bench.add(blanket);
  return group;
}

function createSignpost(materials) {
  const group = new Group();
  const post = new Mesh(new CylinderGeometry(0.055, 0.075, 1.45, 6), materials.driftwood);
  post.position.y = 0.72;
  post.castShadow = true;
  group.add(post);
  const board = new Mesh(
    new PlaneGeometry(0.95, 0.48),
    new MeshStandardMaterial({ map: materials.pathSign, roughness: 0.8 })
  );
  board.position.set(0.2, 1.34, 0.06);
  board.rotation.y = 0.2;
  group.add(board);
  const boardBack = new Mesh(new BoxGeometry(1.0, 0.52, 0.05), materials.driftwood);
  boardBack.position.set(0.2, 1.34, 0.02);
  boardBack.rotation.y = 0.2;
  group.add(boardBack);
  return group;
}

function createSailboat(materials, textures) {
  const boat = new Group();
  const hullMaterial = new MeshStandardMaterial({ color: "#e6dfd1", roughness: 0.62 });
  const trimMaterial = new MeshStandardMaterial({ color: "#344d4c", roughness: 0.55 });
  const sailMaterial = new MeshStandardMaterial({
    color: "#f1e5d0",
    roughness: 0.8,
    side: DoubleSide
  });
  const hull = new Mesh(new SphereGeometry(1, 20, 12), hullMaterial);
  hull.scale.set(1.6, 0.42, 0.47);
  hull.position.y = 0.04;
  boat.add(hull);
  const deck = new Mesh(new BoxGeometry(2.4, 0.09, 0.6), trimMaterial);
  deck.position.y = 0.3;
  boat.add(deck);
  const cabin = new Mesh(new BoxGeometry(0.7, 0.28, 0.45), hullMaterial);
  cabin.position.set(-0.4, 0.47, 0);
  boat.add(cabin);
  const cabinRoof = new Mesh(new BoxGeometry(0.78, 0.06, 0.52), trimMaterial);
  cabinRoof.position.set(-0.4, 0.63, 0);
  boat.add(cabinRoof);
  const mast = new Mesh(new CylinderGeometry(0.03, 0.045, 4.9, 6), trimMaterial);
  mast.position.set(0.35, 2.75, 0);
  boat.add(mast);
  const boom = new Mesh(new CylinderGeometry(0.022, 0.022, 2.2, 5), trimMaterial);
  boom.rotation.z = Math.PI / 2;
  boom.position.set(-0.7, 1.05, 0);
  boat.add(boom);

  function sailGeometry(points, belly = 0.25) {
    const shape = new Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
    shape.closePath();
    const geometry = new ShapeGeometry(shape, 8);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, Math.sin((x + 2) * 1.4 + y * 0.2) * belly);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  const mainSail = new Mesh(sailGeometry([
    [0.35, 1.1], [0.35, 5.05], [-1.3, 1.2]
  ], 0.36), sailMaterial);
  boat.add(mainSail);
  const jib = new Mesh(sailGeometry([
    [0.37, 4.8], [0.37, 1.4], [1.65, 1.25]
  ], 0.28), sailMaterial);
  boat.add(jib);
  const pennant = new Mesh(sailGeometry([
    [0.35, 5.1], [0.35, 4.88], [0.82, 4.99]
  ], 0.02), new MeshStandardMaterial({ color: "#b5503d", side: DoubleSide, roughness: 0.8 }));
  boat.add(pennant);

  // Rigging.
  const lines = [
    [new Vector3(0.35, 5.12, 0), new Vector3(1.5, 0.35, 0)],
    [new Vector3(0.35, 5.12, 0), new Vector3(-1.4, 0.38, 0)],
    [new Vector3(0.35, 4.8, 0), new Vector3(1.5, 0.32, 0.2)]
  ];
  const lineMaterial = new MeshBasicMaterial({ color: "#4b4a40", transparent: true, opacity: 0.55 });
  for (const [a, b] of lines) {
    orientedCylinder(boat, a, b, 0.006, 0.006, lineMaterial, 4);
  }
  const wakeMat = new MeshBasicMaterial({
    map: textures.foam,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    color: "#f3eee0"
  });
  const wake = new Mesh(new PlaneGeometry(2.6, 3.2), wakeMat);
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(-2.2, 0.05, 0);
  boat.add(wake);
  return boat;
}

function createRowboat(materials) {
  const group = new Group();
  const hullMaterial = new MeshStandardMaterial({ color: "#47645d", roughness: 0.84 });
  const interior = new MeshStandardMaterial({ color: "#6c553d", roughness: 0.96 });
  const hull = new Mesh(new SphereGeometry(1, 16, 10), hullMaterial);
  hull.scale.set(1.15, 0.28, 0.48);
  hull.position.y = 0.12;
  group.add(hull);
  const inside = new Mesh(new SphereGeometry(1, 16, 10), interior);
  inside.scale.set(0.98, 0.17, 0.38);
  inside.position.y = 0.19;
  group.add(inside);
  for (const x of [-0.5, 0.2]) {
    const thwart = new Mesh(new BoxGeometry(0.14, 0.05, 0.76), interior);
    thwart.position.set(x, 0.29, 0);
    group.add(thwart);
  }
  for (const side of [-1, 1]) {
    const oar = new Mesh(new CylinderGeometry(0.018, 0.02, 1.6, 5), materials.driftwood);
    oar.rotation.z = 1.25;
    oar.position.set(0.1, 0.35, side * 0.36);
    group.add(oar);
  }
  return group;
}

function createLighthouse(materials, textures) {
  const group = new Group();
  const rockMaterial = new MeshStandardMaterial({ color: "#354347", roughness: 0.98, flatShading: true });
  const rng = mulberry32(885);
  for (let i = 0; i < 5; i++) {
    const rock = new Mesh(makeRockGeometry(500 + i, 1, 0.38), rockMaterial);
    rock.scale.set(15 + rng() * 12, 5 + rng() * 5, 10 + rng() * 8);
    rock.position.set((rng() - 0.5) * 18, -1 + rng() * 2, (rng() - 0.5) * 10);
    rock.rotation.y = rng() * 3;
    group.add(rock);
  }
  const baseY = 4.2;
  const towerMaterial = new MeshStandardMaterial({ color: "#d8d1c3", roughness: 0.82 });
  const bandMaterial = new MeshStandardMaterial({ color: "#8f453b", roughness: 0.84 });
  const tower = new Mesh(new CylinderGeometry(0.72, 1.15, 7.4, 12), towerMaterial);
  tower.position.set(2.5, baseY + 3.7, 0);
  group.add(tower);
  for (const [y, h] of [[baseY + 1.2, 0.8], [baseY + 4.2, 0.9]]) {
    const band = new Mesh(new CylinderGeometry(1.0 - (y - baseY) * 0.055, 1.08 - (y - baseY) * 0.055, h, 12), bandMaterial);
    band.position.set(2.5, y, 0);
    group.add(band);
  }
  const gallery = new Mesh(new CylinderGeometry(1.06, 1.06, 0.18, 12), new MeshStandardMaterial({ color: "#303a3c", roughness: 0.6, metalness: 0.4 }));
  gallery.position.set(2.5, baseY + 7.45, 0);
  group.add(gallery);
  const lantern = new Mesh(new CylinderGeometry(0.52, 0.58, 0.65, 10), new MeshBasicMaterial({ color: new Color("#ffd89d"), toneMapped: false }));
  lantern.position.set(2.5, baseY + 7.85, 0);
  group.add(lantern);
  const lampCap = new Mesh(new ConeGeometry(0.65, 0.55, 10), bandMaterial);
  lampCap.position.set(2.5, baseY + 8.45, 0);
  group.add(lampCap);
  const lampGlow = createGlowSprite(textures.glow, { color: "#ffd8a0", scale: 3.2, opacity: 0.4 });
  lampGlow.position.set(2.5, baseY + 7.85, 0);
  group.add(lampGlow);

  // Rotating beams, only strong at night.
  const beamGroup = new Group();
  beamGroup.position.set(2.5, baseY + 7.9, 0);
  group.add(beamGroup);
  const beamMaterial = new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color("#ffe0ac") },
      uOpacity: { value: 0.03 }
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
    const geometry = new ConeGeometry(2.4, 30, 16, 1, true);
    geometry.translate(0, -15, 0);
    geometry.rotateX(Math.PI / 2);
    const beam = new Mesh(geometry, beamMaterial);
    beam.rotation.y = i * Math.PI;
    beam.position.z = 0;
    beamGroup.add(beam);
  }
  return { group, beamGroup, beamMaterial, lampGlow, lantern, baseY };
}

function createDistantStacks(textures) {
  const group = new Group();
  const material = createRockMaterial(textures, { color: "#5f6a62", mapRepeat: [1.8, 1.5] });
  // Two stacked masses per stack: the old single spikes read as grey sails.
  const specs = [
    [-58, -0.6, -84, 7.5, 3.2, 8],
    [-49, -0.5, -92, 4.2, 2.4, 5],
    [42, -0.7, -120, 12, 3.6, 13],
    [93, -1, -155, 22, 4.2, 18]
  ];
  for (const [x, y, z, sx, sy, sz] of specs) {
    const base = new Mesh(makeRockGeometry(700 + sx, 1, 0.4), material);
    base.position.set(x, y, z);
    base.scale.set(sx, sy, sz);
    base.rotation.y = sx;
    group.add(base);

    const crown = new Mesh(makeRockGeometry(760 + sx, 1, 0.34), material);
    crown.position.set(x + sx * 0.1, y + sy * 0.86, z - sz * 0.06);
    crown.scale.set(sx * 0.58, sy * 0.55, sz * 0.52);
    crown.rotation.y = sx * 0.7 + 0.6;
    group.add(crown);

    // A low broken shoulder keeps the silhouette from looking like a ship.
    const shoulder = new Mesh(makeRockGeometry(820 + sx, 1, 0.4), material);
    shoulder.position.set(x - sx * 0.78, y + sy * 0.18, z + sz * 0.12);
    shoulder.scale.set(sx * 0.42, sy * 0.35, sz * 0.36);
    shoulder.rotation.y = 0.4 + sx * 0.2;
    group.add(shoulder);
  }
  return group;
}

function createGulls() {
  const birds = [];
  const group = new Group();
  const white = new MeshStandardMaterial({ color: "#e8e1d2", roughness: 0.8, side: DoubleSide });
  const grey = new MeshStandardMaterial({ color: "#9fa7a3", roughness: 0.8, side: DoubleSide });
  const dark = new MeshStandardMaterial({ color: "#3b4040", roughness: 0.8 });

  const wingGeometry = new BufferGeometry();
  const wingPositions = [
    0, 0, 0.07,
    0.42, 0.035, 0.16,
    0.74, -0.02, 0.05,
    0.38, 0.02, -0.12,
    0, 0, -0.07
  ];
  wingGeometry.setAttribute("position", new Float32BufferAttribute(wingPositions, 3));
  wingGeometry.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 4]);
  wingGeometry.computeVertexNormals();

  const rng = mulberry32(1011);
  for (let i = 0; i < 7; i++) {
    const bird = new Group();
    const body = new Mesh(new CapsuleGeometry(0.045, 0.2, 3, 5), white);
    body.rotation.x = Math.PI / 2;
    bird.add(body);
    const head = new Mesh(new SphereGeometry(0.06, 6, 5), white);
    head.position.set(0, 0.04, 0.14);
    bird.add(head);
    const beak = new Mesh(new ConeGeometry(0.02, 0.07, 4), new MeshStandardMaterial({ color: "#d1a25f", roughness: 0.8 }));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.035, 0.21);
    bird.add(beak);
    const wingPivotL = new Group();
    const wingL = new Mesh(wingGeometry, white);
    wingL.scale.x = -1;
    wingPivotL.add(wingL);
    bird.add(wingPivotL);
    const wingPivotR = new Group();
    const wingR = new Mesh(wingGeometry, white);
    wingPivotR.add(wingR);
    bird.add(wingPivotR);
    const tipL = new Mesh(wingGeometry, dark);
    tipL.scale.set(-0.4, 1, 1);
    tipL.position.x = -0.55;
    wingPivotL.add(tipL);
    const tipR = new Mesh(wingGeometry, dark);
    tipR.scale.set(0.4, 1, 1);
    tipR.position.x = 0.55;
    wingPivotR.add(tipR);
    bird.scale.setScalar(0.8 + rng() * 0.35);
    bird.userData = {
      radius: 13 + rng() * 18,
      height: 8 + rng() * 7,
      phase: rng() * Math.PI * 2,
      speed: 0.035 + rng() * 0.03,
      flap: 2.2 + rng() * 2.0,
      wingL: wingPivotL,
      wingR: wingPivotR,
      drift: rng() * 0.04
    };
    group.add(bird);
    birds.push(bird);
  }
  return { group, birds, grey };
}

export function createDetails(scene, textures) {
  const materials = {
    fireStone: createRockMaterial(textures, { color: "#777368", mapRepeat: [0.7, 0.7] }),
    ash: new MeshStandardMaterial({ color: "#2d2a25", roughness: 1 }),
    emberBed: new MeshBasicMaterial({ color: "#3b1c0d", toneMapped: false }),
    charredWood: new MeshStandardMaterial({
      map: cloneTexture(textures.timber, 0.6, 1.4),
      color: new Color("#34281e"),
      roughness: 0.98
    }),
    chairWood: new MeshStandardMaterial({
      map: cloneTexture(textures.timber, 0.8, 1.6),
      color: new Color("#a48461"),
      roughness: 0.86
    }),
    cushion: new MeshStandardMaterial({
      map: cloneTexture(textures.linen, 1.3, 1.3),
      color: new Color("#b7a88c"),
      roughness: 0.98
    }),
    brass: new MeshStandardMaterial({ color: "#b08a54", metalness: 0.75, roughness: 0.32 }),
    darkMetal: new MeshStandardMaterial({ color: "#26302f", metalness: 0.55, roughness: 0.5 }),
    lens: new MeshStandardMaterial({ color: "#285250", metalness: 0.2, roughness: 0.08 }),
    driftwood: new MeshStandardMaterial({ color: "#a28e75", roughness: 0.96, flatShading: true }),
    pathSign: textures.pathSign
  };

  const group = new Group();
  group.name = "shore-life";
  const firepitData = createFirepit(materials, textures);
  const firepit = firepitData.group;
  firepit.position.set(6.1, BASE_Y, 4.5);
  group.add(firepit);

  // Chairs facing the fire.
  const chairPositions = [
    [4.7, 3.4, 0.08],
    [7.45, 3.15, -0.08]
  ];
  for (const [x, z, rot] of chairPositions) {
    const chair = createChair(materials);
    chair.position.set(x, BASE_Y - 0.01, z);
    chair.rotation.y = Math.atan2(6.1 - x, 4.5 - z) + rot;
    group.add(chair);
  }
  const sideTable = new Group();
  sideTable.position.set(7.55, BASE_Y, 4.0);
  group.add(sideTable);
  const tableTop = new Mesh(new CylinderGeometry(0.3, 0.3, 0.05, 12), materials.driftwood);
  tableTop.position.y = 0.48;
  sideTable.add(tableTop);
  const tableLeg = new Mesh(new CylinderGeometry(0.035, 0.05, 0.47, 6), materials.driftwood);
  tableLeg.position.y = 0.24;
  sideTable.add(tableLeg);
  const mug = new Mesh(new CylinderGeometry(0.05, 0.045, 0.1, 8), materials.cushion);
  mug.position.set(0.12, 0.56, 0.06);
  sideTable.add(mug);
  const firewood = new Group();
  firewood.position.set(6.95, BASE_Y, 5.45);
  group.add(firewood);
  for (let i = 0; i < 5; i++) {
    const log = new Mesh(new CylinderGeometry(0.075, 0.085, 0.65, 6), materials.charredWood);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i / 5) * Math.PI;
    log.position.set((i % 2) * 0.1, 0.08 + i * 0.12, (i % 3) * 0.1);
    firewood.add(log);
  }

  // Lookout, telescope and signpost.
  const lookout = createLookout(materials);
  lookout.position.set(-4.55, BASE_Y - 0.01, 8.25);
  lookout.rotation.y = Math.PI - 0.12;
  group.add(lookout);
  const telescope = createTelescope(materials);
  telescope.position.set(-5.55, BASE_Y, 7.45);
  telescope.rotation.y = -0.75;
  group.add(telescope);
  const signpost = createSignpost(materials);
  signpost.position.set(-4.82, BASE_Y, 6.28);
  signpost.rotation.y = 0.55;
  group.add(signpost);

  // Beached rowboat, pulled up between the tide pools.
  const rowboat = createRowboat(materials);
  const boatAngle = 144 * (Math.PI / 180);
  const boatRadius = 13.7;
  rowboat.position.set(
    Math.cos(boatAngle) * boatRadius,
    coveSandY(boatAngle, boatRadius) + 0.16,
    Math.sin(boatAngle) * boatRadius
  );
  rowboat.rotation.y = boatAngle + 0.35;
  rowboat.rotation.z = 0.07;
  group.add(rowboat);

  // Sailboat and distant coast.
  const sailboat = createSailboat(materials, textures);
  sailboat.position.set(-18.5, 0, -27);
  sailboat.rotation.y = 0.22;
  group.add(sailboat);

  const lighthouseData = createLighthouse(materials, textures);
  lighthouseData.group.position.set(-25, -2.4, -80);
  lighthouseData.group.rotation.y = -0.12;
  group.add(lighthouseData.group);
  group.add(createDistantStacks(textures));

  const gullsData = createGulls();
  group.add(gullsData.group);

  scene.add(group);

  // Fire starts lit.
  let fireOn = true;
  let fireAmount = 1;
  let mood = { fire: 0.82, stars: 0 };
  const flameRandom = mulberry32(551);
  const flameSeeds = Array.from({ length: firepitData.flames.length }, () => flameRandom() * 10);

  const hitbox = firepitData.hitbox;
  const interactables = [hitbox];

  const api = {
    group,
    interactables,
    dynamicRoots: [
      firepitData.hitbox,
      ...firepitData.flames,
      gullsData.group,
      sailboat,
      rowboat,
      lighthouseData.beamGroup
    ],
    mergeExtras: [sailboat, rowboat],
    isFireOn: () => fireOn,
    toggleFire(force = null) {
      fireOn = force === null ? !fireOn : Boolean(force);
      return fireOn;
    },
    applyMood(nextMood) {
      mood = nextMood;
      lighthouseData.beamMaterial.uniforms.uOpacity.value = nextMood.stars * 0.085;
      lighthouseData.beamGroup.visible = nextMood.stars > 0.08;
      lighthouseData.lampGlow.material.opacity = 0.2 + nextMood.stars * 0.6;
      lighthouseData.lantern.material.color.setRGB(
        0.65 + nextMood.stars * 0.5,
        0.5 + nextMood.stars * 0.35,
        0.28 + nextMood.stars * 0.14
      );
    },
    setProjectionScale(scale) {
      firepitData.embers.material.uniforms.uProjectionScale.value = scale;
    },
    update(dt, elapsed) {
      fireAmount = damp(fireAmount, fireOn ? 1 : 0, 3.2, dt);
      const flicker =
        0.82 +
        Math.sin(elapsed * 12.4) * 0.1 +
        Math.sin(elapsed * 21.7 + 1.2) * 0.06 +
        Math.sin(elapsed * 5.1 + 0.3) * 0.04;
      firepitData.fireLight.intensity = fireAmount * (mood.fire ?? 1) * 38 * flicker;
      firepitData.fireGlow.material.opacity = fireAmount * (0.3 + flicker * 0.18);
      firepitData.flameMaterial.opacity = fireAmount * 0.82;
      firepitData.flames.forEach((flame, i) => {
        const seed = flameSeeds[i];
        const scaleY = (0.76 + Math.sin(elapsed * 7.3 + seed) * 0.18 + Math.sin(elapsed * 13.1 + seed * 2) * 0.08) * fireAmount;
        const scaleX = (0.84 + Math.sin(elapsed * 5.2 + seed * 1.7) * 0.12) * fireAmount;
        flame.scale.set(scaleX, Math.max(0.001, scaleY), 1);
        flame.rotation.y = seed * 0.7 + Math.sin(elapsed * 0.7 + seed) * 0.2;
        flame.visible = fireAmount > 0.015;
      });
      firepitData.embers.material.uniforms.uTime.value = elapsed;
      firepitData.embers.material.uniforms.uOpacity.value = fireAmount * (0.5 + flicker * 0.5);
      firepitData.embers.visible = fireAmount > 0.02;
      firepitData.emberBed.material.color.setRGB(0.08 + fireAmount * 0.36, 0.02 + fireAmount * 0.09, 0.005 + fireAmount * 0.02);

      // Gulls trace slow, uneven thermals.
      for (const bird of gullsData.birds) {
        const d = bird.userData;
        const t = elapsed * d.speed + d.phase;
        bird.position.set(
          Math.cos(t) * d.radius,
          d.height + Math.sin(t * 1.7 + d.phase) * 1.1,
          Math.sin(t) * d.radius - 2
        );
        bird.rotation.y = -t + Math.PI / 2;
        bird.rotation.z = Math.sin(t * 1.2 + d.phase) * 0.08;
        const flap = Math.sin(elapsed * d.flap + d.phase) * 0.52;
        d.wingL.rotation.z = flap;
        d.wingR.rotation.z = -flap;
      }

      sailboat.position.y = Math.sin(elapsed * 0.45) * 0.11;
      sailboat.rotation.z = Math.sin(elapsed * 0.33 + 1.2) * 0.035;
      sailboat.rotation.x = Math.sin(elapsed * 0.27) * 0.018;

      lighthouseData.beamGroup.rotation.y = elapsed * 0.12;
    }
  };

  api.applyMood(mood);
  api.update(0, 0);
  return api;
}