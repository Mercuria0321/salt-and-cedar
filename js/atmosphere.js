import {
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3
} from "three";
import { createGlowSprite } from "./utils.js";

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uHaze;
  uniform vec3 uSunGlow;
  uniform vec3 uSunDisk;
  uniform vec3 uSunDir;
  uniform float uGlowStrength;
  uniform float uDiskStrength;
  uniform float uSunSize;
  varying vec3 vDirection;

  void main() {
    vec3 dir = normalize(vDirection);
    float h = dir.y;

    float upper = smoothstep(0.02, 0.36, max(h, 0.0));
    vec3 color = mix(uHorizon, uMid, smoothstep(0.0, 0.13, max(h, 0.0)));
    color = mix(color, uTop, upper);

    float horizonHaze = pow(1.0 - clamp(max(h, 0.0), 0.0, 1.0), 6.0);
    color = mix(color, uHaze, horizonHaze * 0.34);

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float broadGlow = pow(sunDot, 14.0) * 0.52;
    float tightGlow = pow(sunDot, 130.0) * 1.25;
    color += uSunGlow * (broadGlow + tightGlow) * uGlowStrength;

    float disk = smoothstep(uSunSize, uSunSize + 0.000045, sunDot);
    float halo = smoothstep(uSunSize - 0.00035, uSunSize + 0.00008, sunDot) * 0.22;
    color += uSunDisk * disk * uDiskStrength;
    color += uSunDisk * halo * uGlowStrength;

    // Below the horizon: a deep, hazy band; the ocean covers almost all of it.
    if (h < 0.0) {
      vec3 below = mix(uHorizon * 0.76, uHaze * 0.44, smoothstep(-0.22, 0.0, h));
      color = below;
    }

    // A subtle atmospheric lift keeps the dome from banding.
    float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    color += (dither - 0.5) * 0.003;

    gl_FragColor = vec4(color, 1.0);
  }
`;

const STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float twinkle = 0.68 + 0.32 * sin(uTime * (0.55 + aPhase * 0.7) + aPhase * 19.0);
    vAlpha = twinkle;
    vColor = aColor;
    gl_PointSize = aSize * uPixelRatio * (220.0 / max(-mvPosition.z, 1.0));
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float alpha = tex.a * vAlpha * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(vColor * tex.rgb * 1.35, alpha);
  }
`;

function createStars(texture) {
  const count = 1500;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  let seed = 9983;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const color = new Color();
  for (let i = 0; i < count; i++) {
    const theta = random() * Math.PI * 2;
    let y = random() * 0.98 + 0.01;
    // A loose galactic band across the sky.
    if (i > count * 0.74) {
      const band = random();
      y = 0.2 + Math.abs(Math.sin(theta * 1.07 + 0.8)) * 0.55 + (band - 0.5) * 0.1;
    }
    const radius = 430 + random() * 32;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    positions[i * 3] = Math.cos(theta) * r * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = Math.sin(theta) * r * radius;

    const bandStar = i > count * 0.74;
    sizes[i] = bandStar ? 0.9 + random() * 1.4 : 0.65 + random() * 1.8;
    phases[i] = random();
    color.setHSL(0.55 + random() * 0.1, bandStar ? 0.3 : 0.2, 0.72 + random() * 0.23);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aSize", new Float32BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new Float32BufferAttribute(phases, 1));
  geometry.setAttribute("aColor", new Float32BufferAttribute(colors, 3));

  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: 1 },
      uMap: { value: texture }
    },
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending
  });

  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -90;
  return points;
}

function createClouds(textures) {
  const group = new Group();
  const random = (() => {
    let seed = 2221;
    return () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
  })();

  const items = [];
  const specs = [
    // angle, radius, height, width, height, opacity, variant
    [-2.55, 210, 46, 150, 44, 0.8, 0],
    [-2.25, 238, 37, 112, 34, 0.56, 1],
    [-2.02, 195, 52, 190, 52, 0.68, 2],
    [-1.7, 260, 31, 130, 30, 0.38, 0],
    [-1.36, 220, 61, 170, 48, 0.58, 1],
    [-1.08, 250, 44, 100, 26, 0.4, 2],
    [-0.72, 240, 71, 125, 36, 0.32, 0],
    [-0.42, 265, 54, 170, 42, 0.44, 1],
    [0.1, 250, 63, 150, 38, 0.34, 2],
    [0.52, 238, 42, 115, 30, 0.38, 0],
    [0.92, 252, 75, 180, 46, 0.3, 1],
    [1.34, 235, 54, 130, 34, 0.34, 2],
    [1.8, 250, 39, 160, 36, 0.4, 0],
    [2.18, 205, 62, 120, 32, 0.28, 1],
    [2.52, 248, 34, 135, 26, 0.35, 2],
    [2.92, 235, 52, 105, 30, 0.28, 0],
    [3.24, 245, 68, 150, 40, 0.26, 1]
  ];

  for (let i = 0; i < specs.length; i++) {
    const [angle, radius, height, width, tall, opacity, variant] = specs[i];
    const material = new SpriteMaterial({
      map: textures.clouds[variant],
      color: new Color("#ffd9c0"),
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
      opacity: opacity * 0.72,
      toneMapped: false
    });
    const sprite = new Sprite(material);
    sprite.position.set(
      Math.cos(angle) * radius,
      height,
      Math.sin(angle) * radius
    );
    sprite.scale.set(width, tall, 1);
    sprite.userData.baseOpacity = opacity * 0.72;
    sprite.userData.drift = 0.0007 + random() * 0.0007;
    sprite.userData.angle = angle;
    sprite.userData.radius = radius;
    group.add(sprite);
    items.push(sprite);

    // Add a smaller echo above some banks for a layered, painterly sky.
    if (i % 4 === 0) {
      const echoMat = material.clone();
      echoMat.opacity = material.opacity * 0.45;
      const echo = new Sprite(echoMat);
      echo.position.set(
        Math.cos(angle + 0.06) * (radius + 26),
        height + tall * 0.8,
        Math.sin(angle + 0.06) * (radius + 26)
      );
      echo.scale.set(width * 0.8, tall * 0.54, 1);
      echo.userData.baseOpacity = material.opacity * 0.45;
      echo.userData.drift = 0.0004;
      echo.userData.angle = angle + 0.06;
      echo.userData.radius = radius + 26;
      group.add(echo);
      items.push(echo);
    }
  }

  group.userData.items = items;
  group.renderOrder = -95;
  return group;
}

export class Atmosphere {
  constructor(scene, renderer, textures, camera) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.textures = textures;

    this.skyUniforms = {
      uTop: { value: new Color("#3f7792") },
      uMid: { value: new Color("#8db5bd") },
      uHorizon: { value: new Color("#f6c795") },
      uHaze: { value: new Color("#efb98c") },
      uSunGlow: { value: new Color("#ffd6a0") },
      uSunDisk: { value: new Color("#fff6d8") },
      uSunDir: { value: new Vector3(-0.82, 0.095, -0.56).normalize() },
      uGlowStrength: { value: 1.05 },
      uDiskStrength: { value: 4.4 },
      uSunSize: { value: 0.99982 }
    };

    const skyMaterial = new ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false
    });
    this.sky = new Mesh(new SphereGeometry(520, 48, 24), skyMaterial);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    scene.add(this.sky);

    this.stars = createStars(textures.star);
    scene.add(this.stars);

    this.sun = createGlowSprite(textures.glow, {
      color: "#ffd6a0",
      scale: 60,
      opacity: 0.9
    });
    this.sun.material.depthTest = true;
    this.sun.renderOrder = 18;
    scene.add(this.sun);

    this.sunCore = createGlowSprite(textures.glow, {
      color: "#fff7dd",
      scale: 15,
      opacity: 0.9
    });
    this.sunCore.material.depthTest = true;
    this.sunCore.renderOrder = 19;
    scene.add(this.sunCore);

    this.clouds = createClouds(textures);
    scene.add(this.clouds);

    this.hemi = new HemisphereLight("#b7d4dc", "#5c4a38", 1.18);
    scene.add(this.hemi);

    this.ambient = new AmbientLight("#a4b9b8", 0.3);
    scene.add(this.ambient);

    this.key = new DirectionalLight("#ffd0a0", 3.35);
    this.key.position.copy(new Vector3(-0.62, 0.34, -0.53).normalize().multiplyScalar(52));
    this.key.target.position.set(0, 2.4, 0);
    this.key.castShadow = true;
    const shadowSize = window.matchMedia?.("(pointer: coarse)").matches ? 1024 : 2048;
    this.key.shadow.mapSize.set(shadowSize, shadowSize);
    this.key.shadow.camera.near = 6;
    this.key.shadow.camera.far = 115;
    this.key.shadow.camera.left = -19;
    this.key.shadow.camera.right = 19;
    this.key.shadow.camera.top = 19;
    this.key.shadow.camera.bottom = -19;
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.035;
    this.key.shadow.radius = 2.2;
    scene.add(this.key, this.key.target);

    this.fill = new DirectionalLight("#ffd9c0", 0.58);
    this.fill.position.set(10, 9, 22);
    this.fill.target.position.set(0, 2.5, 0);
    scene.add(this.fill, this.fill.target);

    // The key sits behind the island and the warm fill comes from the east,
    // which leaves the south-facing cliff between them in a lightless gap.
    // A cool bounce off the water keeps the shore boulders readable instead
    // of letting them collapse into black shards against the bright sea.
    this.seaFill = new DirectionalLight("#9fc6c4", 1.0);
    this.seaFill.position.set(2, 5, 26);
    this.seaFill.target.position.set(0, 0.5, 0);
    scene.add(this.seaFill, this.seaFill.target);

    this.scene.fog = new FogExp2("#d0b69e", 0.0038);
    this._sunDir = new Vector3();
    this._time = 0;
    this._cloudAngle = 0;
  }

  applyPalette(palette) {
    const sky = palette.sky;
    this.skyUniforms.uTop.value.set(sky.top);
    this.skyUniforms.uMid.value.set(sky.mid);
    this.skyUniforms.uHorizon.value.set(sky.horizon);
    this.skyUniforms.uHaze.value.set(sky.haze);
    this.skyUniforms.uSunGlow.value.set(sky.sunGlow);
    this.skyUniforms.uSunDisk.value.set(sky.sunDisk);
    this.skyUniforms.uGlowStrength.value = sky.glowStrength;
    this.skyUniforms.uDiskStrength.value = sky.diskStrength;
    this.skyUniforms.uSunSize.value = sky.sunSize;
    this._sunDir.set(...palette.sunDir).normalize();
    this.skyUniforms.uSunDir.value.copy(this._sunDir);

    this.sun.position.copy(this._sunDir).multiplyScalar(430);
    this.sunCore.position.copy(this.sun.position).multiplyScalar(1.001);
    const celestial = 58 - palette.stars * 32;
    this.sun.scale.set(celestial, celestial, 1);
    this.sunCore.scale.set(celestial * 0.21, celestial * 0.21, 1);
    this.sun.material.color.set(sky.sunGlow);
    this.sunCore.material.color.set(sky.sunDisk);
    this.sun.material.opacity = 0.4 + sky.glowStrength * 0.32;
    this.sunCore.material.opacity = 0.58 + sky.diskStrength * 0.06;

    this.stars.material.uniforms.uOpacity.value = palette.stars;
    this.stars.visible = palette.stars > 0.01;

    for (const cloud of this.clouds.userData.items) {
      cloud.material.color.set(palette.clouds.color);
      cloud.material.opacity = cloud.userData.baseOpacity * (palette.clouds.opacity / 0.52);
    }

    this.hemi.color.set(palette.light.hemiSky);
    this.hemi.groundColor.set(palette.light.hemiGround);
    this.hemi.intensity = palette.light.hemiIntensity;
    this.ambient.color.set(palette.light.ambientColor);
    this.ambient.intensity = palette.light.ambientIntensity;

    this.key.color.set(palette.light.keyColor);
    this.key.intensity = palette.light.keyIntensity;
    this.key.position.set(...palette.light.keyDir).normalize().multiplyScalar(52);
    this.key.target.position.set(0, 2.4, 0);

    this.fill.color.set(palette.light.fillColor);
    this.fill.intensity = palette.light.fillIntensity;
    // Scale the sea bounce with the general fill so night stays moody; it is
    // only meant to lift the seaward rock faces out of pure black.
    this.seaFill.intensity = palette.light.fillIntensity * 0.3;

    this.scene.fog.color.set(palette.fog.color);
    this.scene.fog.density = palette.fog.density;
    this.renderer.toneMappingExposure = palette.exposure;
  }

  setPixelRatio(pixelRatio) {
    this.stars.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  update(dt, elapsed) {
    this._time += dt;
    this.stars.material.uniforms.uTime.value = this._time;
    // Very slow, almost imperceptible sky drift.
    this._cloudAngle += dt * 0.00045;
    this.clouds.rotation.y = this._cloudAngle;
  }
}