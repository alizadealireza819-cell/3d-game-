import * as THREE from 'three';
import type { BiomeTint, PropPlacementZone } from '../types/diorama';

// Deterministic smooth pseudo-noise helpers
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  return (
    valueNoise(x, z) * 0.55 +
    valueNoise(x * 2.1 + 3.7, z * 2.1 - 1.9) * 0.3 +
    valueNoise(x * 4.4 - 5.1, z * 4.4 + 2.3) * 0.15
  );
}

/**
 * Deterministic heightfield for the main island + sheltered cove + satellite sea stack.
 * Sea level is y = 0.0.
 */
export function getIslandHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);

  // Organic coastline modulation
  const coastWarp =
    1.15 * Math.cos(angle * 2 - 0.5) +
    0.85 * Math.sin(angle * 3 + 0.9) +
    (fbm(x * 0.18 + 4.2, z * 0.18 - 2.1) - 0.5) * 2.4;

  // Sheltered crescent harbor cove facing (+X, +Z) around angle ~ 0.65 rad
  const coveAngleDiff = Math.atan2(Math.sin(angle - 0.65), Math.cos(angle - 0.65));
  const coveCarve = Math.exp(-(coveAngleDiff * coveAngleDiff) / 0.24) * 3.4;

  const mainRadius = 11.8 + coastWarp - coveCarve;
  const normalizedR = r / Math.max(4.5, mainRadius);

  // Main island profile: smooth beach collar rising to twin grassy hills & headland
  let mainHeight = -2.8;
  if (normalizedR < 1.35) {
    const falloff = Math.max(0, 1 - normalizedR * normalizedR);
    // Gentle beach shelf around shoreline
    const beachShelf = Math.exp(-Math.pow((normalizedR - 0.88) / 0.18, 2)) * 0.42;
    // Central summit ridge slightly toward (-1.8, -1.2)
    const summitDist = Math.hypot(x + 1.8, z + 1.1);
    const summit = Math.exp(-(summitDist * summitDist) / 26) * 2.65;
    // Lighthouse coastal bluff on (-5.2, 4.6)
    const bluffDist = Math.hypot(x + 5.1, z - 4.3);
    const bluff = Math.exp(-(bluffDist * bluffDist) / 11) * 1.95;
    // Eastern grassy knoll on (4.6, -3.5)
    const knollDist = Math.hypot(x - 4.5, z + 3.4);
    const knoll = Math.exp(-(knollDist * knollDist) / 14) * 1.55;

    const microRelief = (fbm(x * 0.35 + 1.3, z * 0.35 + 7.1) - 0.5) * 0.65;
    mainHeight =
      -2.6 +
      2.65 * Math.pow(falloff, 0.72) +
      beachShelf +
      (summit + bluff + knoll + microRelief) * Math.max(0, 1 - normalizedR * 0.85);
  }

  // Secondary rocky sea-stack islet at (-13.2, -9.2)
  const isletDist = Math.hypot(x + 13.2, z + 9.2);
  const isletRadius = 3.1 + (fbm(x * 0.45, z * 0.45) - 0.5) * 0.9;
  const isletNorm = isletDist / isletRadius;
  const isletHeight =
    isletNorm < 1.3 ? -2.4 + 3.8 * Math.pow(Math.max(0, 1 - isletNorm * isletNorm), 0.75) : -2.8;

  // Seabed floor limit
  const combined = Math.max(mainHeight, isletHeight);
  return Math.max(-3.2, combined);
}

export function getIslandSlope(x: number, z: number): number {
  const eps = 0.35;
  const hx1 = getIslandHeight(x + eps, z);
  const hx0 = getIslandHeight(x - eps, z);
  const hz1 = getIslandHeight(x, z + eps);
  const hz0 = getIslandHeight(x, z - eps);
  const dx = (hx1 - hx0) / (2 * eps);
  const dz = (hz1 - hz0) / (2 * eps);
  return Math.hypot(dx, dz);
}

export function getBiomePalette(biome: BiomeTint) {
  switch (biome) {
    case 'tropical':
      return {
        sand: new THREE.Color('#eed8a4'),
        grassLow: new THREE.Color('#5a9e4b'),
        grassHigh: new THREE.Color('#3f7f3e'),
        rock: new THREE.Color('#77756f'),
      };
    case 'autumn':
      return {
        sand: new THREE.Color('#d8c49a'),
        grassLow: new THREE.Color('#8e8b43'),
        grassHigh: new THREE.Color('#a66f36'),
        rock: new THREE.Color('#6f6b68'),
      };
    case 'nordic':
      return {
        sand: new THREE.Color('#b6b2a4'),
        grassLow: new THREE.Color('#476953'),
        grassHigh: new THREE.Color('#375244'),
        rock: new THREE.Color('#666e77'),
      };
    case 'volcanic':
      return {
        sand: new THREE.Color('#494748'),
        grassLow: new THREE.Color('#4a5f47'),
        grassHigh: new THREE.Color('#3b463b'),
        rock: new THREE.Color('#3f3d42'),
      };
    case 'lush':
    default:
      return {
        sand: new THREE.Color('#e6d4a7'),
        grassLow: new THREE.Color('#548b48'),
        grassHigh: new THREE.Color('#3f6f3b'),
        rock: new THREE.Color('#727579'),
      };
  }
}

export interface IslandTerrainHandle {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  updateColors: (biome: BiomeTint, snowAmount: number) => void;
}

export function buildIslandTerrain(terrainBump: THREE.CanvasTexture): IslandTerrainHandle {
  const size = 40;
  const segments = 156;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const vertexCount = posAttr.count;
  const heights = new Float32Array(vertexCount);
  const slopes = new Float32Array(vertexCount);
  const colors = new Float32Array(vertexCount * 3);

  for (let i = 0; i < vertexCount; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getIslandHeight(x, z);
    posAttr.setY(i, y);
    heights[i] = y;
  }

  geometry.computeVertexNormals();
  const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < vertexCount; i++) {
    const ny = normAttr.getY(i);
    slopes[i] = 1 - Math.max(0, Math.min(1, ny));
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    bumpMap: terrainBump,
    bumpScale: 0.06,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;

  const seabedColor = new THREE.Color('#1f5a67');
  const wetSandColor = new THREE.Color('#b9a47c');
  const snowColor = new THREE.Color('#eff5fb');
  const workColor = new THREE.Color();

  function updateColors(biome: BiomeTint, snowAmount: number) {
    const palette = getBiomePalette(biome);
    const colorAttr = geometry.attributes.color as THREE.BufferAttribute;

    for (let i = 0; i < vertexCount; i++) {
      const y = heights[i];
      const slope = slopes[i];
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const patch = (fbm(x * 0.4 + 9.2, z * 0.4 - 4.1) - 0.5) * 0.16;

      if (y < -0.35) {
        const t = THREE.MathUtils.clamp((y + 2.8) / 2.45, 0, 1);
        workColor.copy(seabedColor).lerp(wetSandColor, t * 0.55);
      } else if (y < 0.18) {
        const t = THREE.MathUtils.clamp((y + 0.35) / 0.53, 0, 1);
        workColor.copy(wetSandColor).lerp(palette.sand, t);
      } else if (y < 0.58) {
        const t = THREE.MathUtils.clamp((y - 0.18) / 0.4, 0, 1);
        workColor.copy(palette.sand).lerp(palette.grassLow, t);
      } else {
        const elevT = THREE.MathUtils.clamp((y - 0.6) / 2.6 + patch, 0, 1);
        workColor.copy(palette.grassLow).lerp(palette.grassHigh, elevT);
      }

      // Steep cliffs expose stone
      const rockMix = THREE.MathUtils.smoothstep(slope, 0.14, 0.36);
      if (y > 0.1 && rockMix > 0.01) {
        workColor.lerp(palette.rock, rockMix * 0.92);
      }

      // Dynamic snowline on upper ground and gentle slopes
      if (snowAmount > 0.01 && y > 0.35) {
        const snowThresh = THREE.MathUtils.lerp(2.7, 0.45, snowAmount);
        const snowMask = THREE.MathUtils.smoothstep(y + patch * 1.4, snowThresh - 0.35, snowThresh + 0.45);
        const flatMask = 1 - THREE.MathUtils.smoothstep(slope, 0.25, 0.58);
        workColor.lerp(snowColor, snowMask * flatMask * Math.min(1, snowAmount * 1.15));
      }

      colorAttr.setXYZ(i, workColor.r, workColor.g, workColor.b);
    }
    colorAttr.needsUpdate = true;
  }

  updateColors('lush', 0);

  return { mesh, geometry, material, updateColors };
}

export interface OceanHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uWaveHeight: { value: number };
    uWindSpeed: { value: number };
    uShallowColor: { value: THREE.Color };
    uDeepColor: { value: THREE.Color };
    uFoamColor: { value: THREE.Color };
  };
  dispose: () => void;
}

export function buildOcean(waterBump: THREE.CanvasTexture, isSoftwareGl: boolean): OceanHandle {
  const geometry = new THREE.PlaneGeometry(340, 340, isSoftwareGl ? 72 : 128, isSoftwareGl ? 72 : 128);
  geometry.rotateX(-Math.PI / 2);

  // Store terrain height near island in a vertex attribute so shader knows shallow water & shoreline foam
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const shoreHeights = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    shoreHeights[i] = Math.hypot(x, z) < 22 ? getIslandHeight(x, z) : -3.2;
  }
  geometry.setAttribute('aShoreHeight', new THREE.BufferAttribute(shoreHeights, 1));

  const uniforms = {
    uTime: { value: 0 },
    uWaveHeight: { value: 0.35 },
    uWindSpeed: { value: 0.35 },
    uShallowColor: { value: new THREE.Color('#3ca3b5') },
    uDeepColor: { value: new THREE.Color('#0c3b5e') },
    uFoamColor: { value: new THREE.Color('#edf7fc') },
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: 0x1b6d8f,
    roughness: 0.16,
    metalness: 0.06,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
    bumpMap: waterBump,
    bumpScale: 0.035,
    transparent: true,
    opacity: 0.92,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWaveHeight = uniforms.uWaveHeight;
    shader.uniforms.uWindSpeed = uniforms.uWindSpeed;
    shader.uniforms.uShallowColor = uniforms.uShallowColor;
    shader.uniforms.uDeepColor = uniforms.uDeepColor;
    shader.uniforms.uFoamColor = uniforms.uFoamColor;

    shader.vertexShader =
      `
      attribute float aShoreHeight;
      uniform float uTime;
      uniform float uWaveHeight;
      uniform float uWindSpeed;
      varying float vShoreHeight;
      varying float vWaveCrest;
      varying vec3 vWorldPos;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vShoreHeight = aShoreHeight;
        float amp = mix(0.04, 0.42, uWaveHeight);
        float spd = mix(0.9, 2.3, uWindSpeed);
        float w1 = sin(position.x * 0.36 + uTime * spd * 1.1) * cos(position.z * 0.28 + uTime * spd * 0.7);
        float w2 = sin((position.x * 0.7 - position.z * 0.55) + uTime * spd * 1.55) * 0.45;
        float w3 = cos(position.z * 1.15 - uTime * spd * 1.8) * 0.2;
        float disp = (w1 + w2 + w3) * amp;
        // Damp waves slightly right at the beach edge
        float shoreDamp = smoothstep(0.05, -1.2, aShoreHeight);
        transformed.y += disp * mix(0.28, 1.0, shoreDamp);
        vWaveCrest = (w1 + w2) * uWaveHeight;
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform float uWaveHeight;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      varying float vShoreHeight;
      varying float vWaveCrest;
      varying vec3 vWorldPos;
      ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float shallowMix = smoothstep(-2.4, -0.1, vShoreHeight);
        vec3 baseWater = mix(uDeepColor, uShallowColor, shallowMix);

        // Animated shoreline foam ring
        float shoreWave = sin(vWorldPos.x * 1.1 + vWorldPos.z * 0.9 - uTime * 2.2) * 0.08;
        float foamBand = smoothstep(-0.38, -0.02, vShoreHeight + shoreWave) * (1.0 - smoothstep(0.02, 0.24, vShoreHeight));
        float crestFoam = smoothstep(0.45, 0.92, vWaveCrest) * 0.45;
        float foam = clamp(foamBand * 0.85 + crestFoam, 0.0, 1.0);

        diffuseColor.rgb = mix(baseWater, uFoamColor, foam);
        diffuseColor.a = mix(0.95, 0.72, shallowMix * (1.0 - foam));
        `
      );
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.position.y = 0;

  return {
    mesh,
    uniforms,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDirection: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uStarIntensity: { value: number };
    uCloudCover: { value: number };
    uTime: { value: number };
  };
  dispose: () => void;
}

export function buildSkyDome(): SkyDomeHandle {
  const geometry = new THREE.SphereGeometry(230, 32, 24);
  const uniforms = {
    uTopColor: { value: new THREE.Color('#2f6db3') },
    uHorizonColor: { value: new THREE.Color('#b6d9ec') },
    uSunDirection: { value: new THREE.Vector3(0.5, 0.55, 0.35).normalize() },
    uSunColor: { value: new THREE.Color('#fff1cc') },
    uStarIntensity: { value: 0 },
    uCloudCover: { value: 0.25 },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDirection;
      uniform vec3 uSunColor;
      uniform float uStarIntensity;
      uniform float uCloudCover;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float grad = pow(h, 0.52);
        vec3 sky = mix(uHorizonColor, uTopColor, grad);

        // Solar / lunar glow
        float sunDot = max(dot(dir, normalize(uSunDirection)), 0.0);
        float sunHalo = pow(sunDot, 10.0) * 0.35 * (1.0 - uCloudCover * 0.7);
        float sunDisc = smoothstep(0.9965, 0.9992, sunDot) * (1.0 - uCloudCover * 0.85);
        sky += uSunColor * (sunHalo + sunDisc * 1.4);

        // Subtle high-altitude sky stars when night
        if (uStarIntensity > 0.01 && dir.y > 0.04) {
          vec3 grid = floor(dir * 190.0);
          float r = hash31(grid);
          if (r > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + r * 60.0);
            sky += vec3(0.92, 0.95, 1.0) * uStarIntensity * twinkle * smoothstep(0.04, 0.3, dir.y) * (1.0 - uCloudCover * 0.85);
          }
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  return {
    mesh,
    uniforms,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * Finds a clean, non-overlapping placement coordinate on the island or ocean for a prop zone.
 */
export function findPlacementCoordinate(
  zone: PropPlacementZone,
  existing: Array<{ x: number; z: number; minDist: number }>,
  preferredMinDist = 1.15
): { x: number; y: number; z: number; rotationY: number } {
  const isBoat = zone === 'sea';

  // Deterministic/randomized search for an aesthetically grounded spot
  for (let attempt = 0; attempt < 90; attempt++) {
    let x = 0;
    let z = 0;

    if (zone === 'summit') {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.4 + Math.random() * 4.4;
      x = -1.6 + Math.cos(ang) * rad;
      z = -0.6 + Math.sin(ang) * rad;
    } else if (zone === 'coast') {
      const ang = Math.random() * Math.PI * 2;
      const rad = 6.2 + Math.random() * 4.2;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else if (zone === 'beach') {
      const ang = Math.random() * Math.PI * 2;
      const rad = 7.8 + Math.random() * 4.4;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else if (zone === 'cove') {
      const ang = 0.15 + Math.random() * 1.05;
      const rad = 5.6 + Math.random() * 3.8;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else if (zone === 'sea') {
      const ang = Math.random() * Math.PI * 2;
      const rad = 14.5 + Math.random() * 9.5;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else {
      // hillside
      const ang = Math.random() * Math.PI * 2;
      const rad = 1.2 + Math.random() * 7.8;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    }

    const h = getIslandHeight(x, z);
    const slope = getIslandSlope(x, z);

    let valid = false;
    if (isBoat) {
      valid = h < -0.75;
    } else if (zone === 'cove') {
      valid = h >= -0.35 && h <= 0.65 && slope < 0.45;
    } else if (zone === 'beach') {
      valid = h >= 0.08 && h <= 0.62 && slope < 0.35;
    } else if (zone === 'summit') {
      valid = h >= 1.75 && slope < 0.42;
    } else if (zone === 'coast') {
      valid = h >= 0.32 && h <= 2.25 && slope < 0.48;
    } else {
      valid = h >= 0.42 && slope < 0.45;
    }

    if (!valid) continue;

    const tooClose = existing.some((item) => {
      const d = Math.hypot(item.x - x, item.z - z);
      return d < Math.max(preferredMinDist, item.minDist);
    });
    if (tooClose) continue;

    // Orient piers / coastal items toward the sea
    const rotationY =
      zone === 'cove' || zone === 'beach'
        ? Math.atan2(x, z)
        : Math.random() * Math.PI * 2;

    return { x, y: isBoat ? 0 : h, z, rotationY };
  }

  // Fallback safe point
  if (isBoat) {
    const ang = Math.random() * Math.PI * 2;
    return {
      x: Math.cos(ang) * 17.5,
      y: 0,
      z: Math.sin(ang) * 17.5,
      rotationY: ang + Math.PI / 2,
    };
  }
  if (zone === 'cove') {
    const x = 6.2;
    const z = 4.6;
    return { x, y: Math.max(-0.1, getIslandHeight(x, z)), z, rotationY: Math.atan2(x, z) };
  }
  const fx = -5.1;
  const fz = 4.3;
  return { x: fx, y: getIslandHeight(fx, fz), z: fz, rotationY: Math.random() * Math.PI * 2 };
}
