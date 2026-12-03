export const BASE_Y = 3.15;
export const ISLAND_RADIUS = 10.4;
export const SHORE_RADIUS = 10.8;

/**
 * The whole scene is graded through these palettes. Colors are authored in
 * sRGB and converted by Three.js into the linear working space.
 */
export const PALETTES = {
  golden: {
    label: "GOLDEN HOUR",
    sky: {
      top: "#163f57",
      mid: "#3f7c8f",
      horizon: "#ff9d55",
      haze: "#db794b",
      sunGlow: "#ffb96e",
      sunDisk: "#fff0c4",
      glowStrength: 0.92,
      diskStrength: 3.2,
      sunSize: 0.99987
    },
    sunDir: [-0.82, 0.095, -0.56],
    light: {
      keyColor: "#ffc38d",
      keyIntensity: 3.0,
      keyDir: [-0.62, 0.34, -0.53],
      fillColor: "#ffd6b8",
      fillIntensity: 3.6,
      hemiSky: "#a4cdd5",
      hemiGround: "#8a6f51",
      hemiIntensity: 2.5,
      ambientColor: "#aebfbc",
      ambientIntensity: 0.95
    },
    fog: { color: "#b08a6e", density: 0.0031 },
    water: {
      deep: "#0d5262",
      shallow: "#2aaba7",
      sky: "#74c2ba",
      foam: "#edf0e4",
      sun: "#ffbf85",
      foamStrength: 0.9,
      glint: 0.75
    },
    clouds: { color: "#ffc099", opacity: 0.22 },
    exposure: 1.16,
    bloom: { strength: 0.34, radius: 0.68, threshold: 0.82 },
    stars: 0,
    fireflies: 0.18,
    interior: 0.58,
    lamp: 0.85,
    stringLights: 0.8,
    fire: 0.82
  },

  blue: {
    label: "BLUE HOUR",
    sky: {
      top: "#173a5a",
      mid: "#6f8da6",
      horizon: "#eba087",
      haze: "#9b7885",
      sunGlow: "#ffb78f",
      sunDisk: "#ffe4c4",
      glowStrength: 0.82,
      diskStrength: 2.2,
      sunSize: 0.99986
    },
    sunDir: [-0.9, 0.035, -0.43],
    light: {
      keyColor: "#ffad89",
      keyIntensity: 1.92,
      keyDir: [-0.72, 0.2, -0.4],
      fillColor: "#92b9d6",
      fillIntensity: 0.75,
      hemiSky: "#8fb4ce",
      hemiGround: "#39434b",
      hemiIntensity: 1.0,
      ambientColor: "#7f9bb4",
      ambientIntensity: 0.36
    },
    fog: { color: "#8c8499", density: 0.0042 },
    water: {
      deep: "#072f3b",
      shallow: "#1a6572",
      sky: "#8199a8",
      foam: "#d8d3c9",
      sun: "#ffad8c",
      foamStrength: 0.72,
      glint: 0.7
    },
    clouds: { color: "#e7b4ac", opacity: 0.4 },
    exposure: 1.15,
    bloom: { strength: 0.52, radius: 0.74, threshold: 0.74 },
    stars: 0.16,
    fireflies: 0.42,
    interior: 0.95,
    lamp: 1.1,
    stringLights: 1.05,
    fire: 0.95
  },

  night: {
    label: "STARLIGHT",
    sky: {
      top: "#010713",
      mid: "#0a1f35",
      horizon: "#1c394b",
      haze: "#0b202f",
      sunGlow: "#b6d3ff",
      sunDisk: "#eef5ff",
      glowStrength: 0.45,
      diskStrength: 1.1,
      sunSize: 0.99991
    },
    sunDir: [-0.34, 0.34, -0.88],
    light: {
      keyColor: "#b7d0f4",
      keyIntensity: 1.05,
      keyDir: [-0.26, 0.58, -0.55],
      fillColor: "#5b7d9d",
      fillIntensity: 0.4,
      hemiSky: "#345a7d",
      hemiGround: "#0b161b",
      hemiIntensity: 0.9,
      ambientColor: "#2a4058",
      ambientIntensity: 0.45
    },
    fog: { color: "#0a1f2c", density: 0.0043 },
    water: {
      deep: "#041923",
      shallow: "#0c3c49",
      sky: "#223f52",
      foam: "#aebfc3",
      sun: "#e3efff",
      foamStrength: 0.42,
      glint: 0.42
    },
    clouds: { color: "#31475b", opacity: 0.18 },
    exposure: 1.65,
    bloom: { strength: 0.55, radius: 0.82, threshold: 0.6 },
    stars: 1,
    fireflies: 1,
    interior: 1.85,
    lamp: 1.6,
    stringLights: 1.5,
    fire: 1.05
  }
};

export const VIEWPOINTS = [
  {
    id: "arrival",
    label: "Arrival",
    position: [20.8, 10.3, 28.8],
    target: [0.2, 5.3, -1.1],
    fov: 35.5
  },
  {
    id: "porch",
    label: "The porch",
    position: [9.2, 7.2, 15.0],
    target: [0.0, 5.2, 1.9],
    fov: 36
  },
  {
    id: "tideline",
    label: "Tideline",
    position: [17.9, 3.0, 22.4],
    target: [-0.5, 5.9, -1.5],
    fov: 40
  },
{
      id: "cove",
      label: "The cove",
      position: [-4.2, 8.0, 23.6],
      target: [-12.5, 2.2, 4.5],
      fov: 45
    }
];

export const TIME_ORDER = ["golden", "blue", "night"];

export const COPY = {
  doorOpened: "门开了。海风穿过厅堂，灯芯轻轻晃了一下。",
  doorClosed: "门合上了。潮声被留在外面。",
  fireLit: "炉火醒了。木柴噼啪作响，暮色暖了一点。",
  fireOut: "炉火熄了，只剩几粒暗红的余烬。",
  lightsOn: "檐下的灯串亮了。院子开始等夜晚。",
  lightsOff: "灯灭了，月亮接过了照明。",
  soundOn: "潮声与风，第一次真正进入房间。",
  soundOff: "声音退去，只剩画面里的风。",
  viewChanged: "视角移向",
  telescope: "镜片里，只剩海平线和一艘远帆。",
};