import {
  Color,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3
} from "three";

const OCEAN_VERTEX = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying float vWave;

  float waveHeight(vec2 p) {
    float h = 0.0;
    h += sin(dot(p, vec2(0.055, 0.022)) * 6.28318 + uTime * 0.52) * 0.23;
    h += sin(dot(p, vec2(-0.037, 0.048)) * 6.28318 + uTime * 0.39 + 1.7) * 0.14;
    h += sin(dot(p, vec2(0.094, -0.071)) * 6.28318 + uTime * 0.83 + 4.2) * 0.055;
    return h;
  }

  void main() {
    vec3 transformed = position;
    float h = waveHeight(position.xz);
    transformed.y += h;

    vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWave = h;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const OCEAN_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uFoam;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uFoamStrength;
  uniform float uGlint;
  uniform float uShoreRadius;

  varying vec3 vWorldPosition;
  varying float vWave;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += valueNoise(p) * amplitude;
      p = p * 2.07 + vec2(11.3, 7.1);
      amplitude *= 0.5;
    }
    return value;
  }

  vec3 waveNormal(vec2 p) {
    vec2 gradient = vec2(0.0);

    vec2 d1 = vec2(0.055, 0.022) * 6.28318;
    float p1 = dot(p, d1) + uTime * 0.52;
    gradient += cos(p1) * 0.23 * d1;

    vec2 d2 = vec2(-0.037, 0.048) * 6.28318;
    float p2 = dot(p, d2) + uTime * 0.39 + 1.7;
    gradient += cos(p2) * 0.14 * d2;

    vec2 d3 = vec2(0.094, -0.071) * 6.28318;
    float p3 = dot(p, d3) + uTime * 0.83 + 4.2;
    gradient += cos(p3) * 0.055 * d3;

    // Small ripples only perturb the shading, not the silhouette.
    vec2 d4 = vec2(0.63, 0.42);
    float p4 = dot(p, d4) + uTime * 1.35;
    gradient += cos(p4) * 0.010 * d4;

    vec2 d5 = vec2(-0.47, 0.58);
    float p5 = dot(p, d5) + uTime * 1.63 + 2.2;
    gradient += cos(p5) * 0.007 * d5;

    return normalize(vec3(-gradient.x, 1.0, -gradient.y));
  }

  void main() {
    vec2 xz = vWorldPosition.xz;
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    vec3 normal = waveNormal(xz);

    // A little geometric choppiness on close crests.
    float detailNoise = fbm(xz * 0.32 + vec2(uTime * 0.07, -uTime * 0.045));
    normal = normalize(normal + vec3((detailNoise - 0.5) * 0.09, 0.0, (detailNoise - 0.5) * 0.06));

    float fresnel = pow(1.0 - clamp(dot(normal, viewDir), 0.0, 1.0), 4.2);
    fresnel = mix(0.035, 1.0, fresnel);

    vec3 reflected = reflect(-viewDir, normal);
    float skyHeight = clamp(reflected.y * 0.9 + 0.08, 0.0, 1.0);
    vec3 reflectedSky = mix(uSky, uFogColor, pow(1.0 - skyHeight, 3.0) * 0.26);

    float radial = length(xz);
    float shoreBlend = smoothstep(28.0, 10.0, radial);
    vec3 body = mix(uDeep, uShallow, shoreBlend * 0.9);
    body = mix(body, uShallow * 1.1, clamp(vWave * 0.4 + 0.12, 0.0, 1.0) * 0.18);

    vec3 color = mix(body, reflectedSky, clamp(fresnel * 0.46, 0.0, 0.62));

    // Warm light filtering through the crests.
    float crest = smoothstep(0.02, 0.25, vWave);
    color += uShallow * crest * 0.055 * (1.0 - fresnel * 0.5);

    // Sun / moon glitter.
    vec3 halfDir = normalize(viewDir + normalize(uSunDir));
    float broadSpec = pow(max(dot(normal, halfDir), 0.0), 120.0) * 0.18;
    float sharpSpec = pow(max(dot(reflect(-viewDir, normal), normalize(uSunDir)), 0.0), 900.0);
    float sparkleMask = smoothstep(0.48, 0.92, fbm(xz * 2.1 + vec2(uTime * 0.21, -uTime * 0.13)));
    float glitter = sharpSpec * (0.35 + sparkleMask * 2.4) * 5.2;
    color += uSunColor * (broadSpec + glitter) * uGlint;

    // Long bands of open-water texture.
    float bandNoise = fbm(xz * 0.045 + vec2(uTime * 0.006, 0.0));
    color += (bandNoise - 0.45) * 0.035 * mix(uDeep, uShallow, 0.45);

    // Foam at the cliff foot, pushed by a long, slow swell.
    float angle = atan(xz.y, xz.x);
    float shore = uShoreRadius
      + sin(angle * 3.0 + 1.2) * 0.58
      + sin(angle * 7.0 + 0.6) * 0.26
      + sin(angle * 13.0 - 1.7) * 0.1;
    float distanceToShore = abs(radial - shore);
    float shorelineBand = exp(-distanceToShore * distanceToShore * 4.4);
    float slowSwell = sin(radial * 3.9 - uTime * 1.1 + angle * 1.7) * 0.5 + 0.5;
    float shoreFoam = shorelineBand * (0.26 + 0.74 * smoothstep(0.16, 0.94, slowSwell));
    shoreFoam *= smoothstep(0.28, 0.72, fbm(xz * 1.8 + vec2(0.0, uTime * 0.15)) + 0.2);

    // A second, broken line further out.
    float outerBand = exp(-pow((radial - shore - 1.4) * 1.3, 2.0));
    shoreFoam += outerBand * smoothstep(0.52, 0.82, fbm(xz * 0.9 + uTime * 0.08)) * 0.36;

    // White caps scattered toward the horizon.
    float caps = smoothstep(0.72, 0.93, fbm(xz * 0.082 + vec2(uTime * 0.025, 0.0)));
    caps *= smoothstep(16.0, 46.0, radial) * 0.18;

    color = mix(color, uFoam, clamp((shoreFoam + caps) * uFoamStrength, 0.0, 0.94));

    // Distance haze.
    float cameraDistance = length(cameraPosition - vWorldPosition);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * cameraDistance * cameraDistance);
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
  }
`;

export class Ocean {
  constructor(scene, palette) {
    const geometry = new PlaneGeometry(1300, 1300, 240, 240);
    geometry.rotateX(-Math.PI / 2);

    this.uniforms = {
      uTime: { value: 0 },
      uDeep: { value: new Color(palette.water.deep) },
      uShallow: { value: new Color(palette.water.shallow) },
      uSky: { value: new Color(palette.water.sky) },
      uFoam: { value: new Color(palette.water.foam) },
      uSunColor: { value: new Color(palette.water.sun) },
      uSunDir: { value: new Vector3(...palette.sunDir).normalize() },
      uFogColor: { value: new Color(palette.fog.color) },
      uFogDensity: { value: palette.fog.density },
      uFoamStrength: { value: palette.water.foamStrength },
      uGlint: { value: palette.water.glint },
      uShoreRadius: { value: 10.6 }
    };

    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: OCEAN_VERTEX,
      fragmentShader: OCEAN_FRAGMENT,
      fog: false
    });

    this.mesh = new Mesh(geometry, material);
    this.mesh.position.y = 0;
    this.mesh.receiveShadow = false;
    this.mesh.castShadow = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.update(0);
  }

  applyPalette(palette) {
    this.uniforms.uDeep.value.set(palette.water.deep);
    this.uniforms.uShallow.value.set(palette.water.shallow);
    this.uniforms.uSky.value.set(palette.water.sky);
    this.uniforms.uFoam.value.set(palette.water.foam);
    this.uniforms.uSunColor.value.set(palette.water.sun);
    this.uniforms.uSunDir.value.set(...palette.sunDir).normalize();
    this.uniforms.uFogColor.value.set(palette.fog.color);
    this.uniforms.uFogDensity.value = palette.fog.density;
    this.uniforms.uFoamStrength.value = palette.water.foamStrength;
    this.uniforms.uGlint.value = palette.water.glint;
  }

  update(elapsed) {
    this.uniforms.uTime.value = elapsed;
  }
}