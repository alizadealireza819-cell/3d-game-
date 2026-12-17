import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AtmosphereState,
  BiomeTint,
  CameraPreset,
  DioramaPatch,
  PropKind,
  PropPlacementZone,
  PropSpawnRequest,
  SceneCounts,
} from '../types/diorama';
import { createProceduralTextures } from './textures';
import {
  buildIslandTerrain,
  buildOcean,
  buildSkyDome,
  findPlacementCoordinate,
  getIslandHeight,
  getIslandSlope,
} from './terrain';
import {
  createCottage,
  createLighthouse,
  createOakTree,
  createPalmTree,
  createPier,
  createPineTree,
  createRockCluster,
  createSailboat,
  createTrawler,
  type AnimatedPropHooks,
} from './models';
import { createWeatherSystem } from './weather';
import { DioramaAudio } from './audio';

// Pre-allocated scratch math helpers (zero GC in animation loop)
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

interface SpringValue {
  pos: number;
  vel: number;
  target: number;
  settled: boolean;
}

interface ActiveProp {
  id: string;
  kind: PropKind;
  group: THREE.Group;
  hooks: AnimatedPropHooks;
  spring: SpringValue;
  targetScale: number;
  x: number;
  z: number;
  minDist: number;
}

interface AtmosphereVisualTarget {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimIntensity: number;
  waterShallow: THREE.Color;
  waterDeep: THREE.Color;
  waterFoam: THREE.Color;
  cloudColor: THREE.Color;
  starIntensity: number;
  emissiveBoost: number;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [19.5, 13.5, 21.5], target: [0, 1.1, 0] },
  harbor: { pos: [13.5, 5.2, 12.8], target: [3.2, 0.7, 2.4] },
  summit: { pos: [-11.5, 9.2, 12.5], target: [-2.5, 2.6, 1.4] },
};

function detectSoftwareWebGL(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function getZoneForKind(kind: PropKind, requested?: PropPlacementZone): PropPlacementZone {
  if (requested) return requested;
  switch (kind) {
    case 'lighthouse':
      return 'coast';
    case 'palm':
      return 'beach';
    case 'pine':
    case 'oak':
    case 'cottage':
      return 'hillside';
    case 'pier':
      return 'cove';
    case 'sailboat':
    case 'trawler':
      return 'sea';
    case 'rock':
    default:
      return 'coast';
  }
}

function getMinSpacingForKind(kind: PropKind): number {
  switch (kind) {
    case 'lighthouse':
      return 2.4;
    case 'cottage':
    case 'pier':
      return 2.1;
    case 'sailboat':
    case 'trawler':
      return 2.8;
    case 'oak':
    case 'pine':
    case 'palm':
      return 1.25;
    case 'rock':
    default:
      return 1.05;
  }
}

function computeAtmosphereTarget(state: AtmosphereState): AtmosphereVisualTarget {
  const isStorm = state.weather === 'storm' || state.rainIntensity > 0.65;
  const isRain = state.weather === 'rain' || state.rainIntensity > 0.15;
  const isMisty = state.weather === 'misty' || state.fogDensity > 0.5;
  const isSnow = state.weather === 'snow' || state.snowIntensity > 0.25;

  let skyTop = new THREE.Color('#2764ab');
  let skyHorizon = new THREE.Color('#b8dced');
  let sunDir = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
  let sunColor = new THREE.Color('#fff1d4');
  let sunIntensity = 2.4;
  let hemiSky = new THREE.Color('#9ad0f5');
  let hemiGround = new THREE.Color('#5a503f');
  let hemiIntensity = 0.85;
  let rimIntensity = 0.55;
  let waterShallow = new THREE.Color('#3aa8b8');
  let waterDeep = new THREE.Color('#0c3e61');
  let waterFoam = new THREE.Color('#eef7fc');
  let cloudColor = new THREE.Color('#ffffff');
  let starIntensity = 0;
  let emissiveBoost = 0.15;

  if (state.timeOfDay === 'dawn') {
    skyTop = new THREE.Color('#3d5482');
    skyHorizon = new THREE.Color('#f4bfa3');
    sunDir = new THREE.Vector3(-0.78, 0.22, -0.58).normalize();
    sunColor = new THREE.Color('#ffc491');
    sunIntensity = 1.75;
    hemiSky = new THREE.Color('#d2b2be');
    hemiGround = new THREE.Color('#473b3a');
    hemiIntensity = 0.75;
    waterShallow = new THREE.Color('#3b8a9c');
    waterDeep = new THREE.Color('#143554');
    cloudColor = new THREE.Color('#f7d5c8');
    emissiveBoost = 0.75;
  } else if (state.timeOfDay === 'sunset') {
    skyTop = new THREE.Color('#2c3a6e');
    skyHorizon = new THREE.Color('#f28b5e');
    sunDir = new THREE.Vector3(-0.82, 0.18, 0.54).normalize();
    sunColor = new THREE.Color('#ff9d5c');
    sunIntensity = 2.1;
    hemiSky = new THREE.Color('#e08a72');
    hemiGround = new THREE.Color('#3c2d2e');
    hemiIntensity = 0.72;
    waterShallow = new THREE.Color('#39788f');
    waterDeep = new THREE.Color('#142a4a');
    cloudColor = new THREE.Color('#f5b190');
    emissiveBoost = 0.9;
  } else if (state.timeOfDay === 'night') {
    skyTop = new THREE.Color('#060c1a');
    skyHorizon = new THREE.Color('#182a48');
    sunDir = new THREE.Vector3(0.42, 0.65, -0.63).normalize();
    sunColor = new THREE.Color('#9abcf0');
    sunIntensity = 0.62;
    hemiSky = new THREE.Color('#2b4570');
    hemiGround = new THREE.Color('#141820');
    hemiIntensity = 0.45;
    rimIntensity = 0.35;
    waterShallow = new THREE.Color('#15455e');
    waterDeep = new THREE.Color('#07182b');
    waterFoam = new THREE.Color('#93b5cf');
    cloudColor = new THREE.Color('#2e3d59');
    starIntensity = 1.0;
    emissiveBoost = 1.75;
  }

  // Weather modifiers
  if (isStorm) {
    skyTop.lerp(_colorA.set('#1f2836'), 0.78);
    skyHorizon.lerp(_colorB.set('#465363'), 0.78);
    sunIntensity *= 0.32;
    hemiIntensity *= 0.65;
    waterShallow.lerp(_colorA.set('#2b4d59'), 0.72);
    waterDeep.lerp(_colorB.set('#0e1c29'), 0.72);
    cloudColor.lerp(_colorA.set('#3e4856'), 0.85);
    emissiveBoost = Math.max(emissiveBoost, 1.35);
  } else if (isRain) {
    skyTop.lerp(_colorA.set('#4c5e73'), 0.55);
    skyHorizon.lerp(_colorB.set('#8092a3'), 0.55);
    sunIntensity *= 0.52;
    cloudColor.lerp(_colorA.set('#7a8796'), 0.72);
    emissiveBoost = Math.max(emissiveBoost, 0.85);
  } else if (isSnow) {
    skyTop.lerp(_colorA.set('#6a829c'), 0.48);
    skyHorizon.lerp(_colorB.set('#c4d4e3'), 0.52);
    sunIntensity *= 0.75;
    cloudColor.lerp(_colorA.set('#d7e2ed'), 0.6);
  } else if (isMisty) {
    skyHorizon.lerp(_colorB.set('#b8c6d1'), 0.5);
    sunIntensity *= 0.72;
  }

  const baseFog = 0.0045 + state.fogDensity * 0.022 + (isStorm ? 0.01 : 0);

  return {
    skyTop,
    skyHorizon,
    fogColor: skyHorizon.clone(),
    fogDensity: baseFog,
    sunDir,
    sunColor,
    sunIntensity,
    hemiSky,
    hemiGround,
    hemiIntensity,
    rimIntensity,
    waterShallow,
    waterDeep,
    waterFoam,
    cloudColor,
    starIntensity,
    emissiveBoost,
  };
}

export class DioramaEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ReturnType<typeof createProceduralTextures>;
  private terrain: ReturnType<typeof buildIslandTerrain>;
  private ocean: ReturnType<typeof buildOcean>;
  private skyDome: ReturnType<typeof buildSkyDome>;
  private weatherSystem: ReturnType<typeof createWeatherSystem>;
  private propsRoot = new THREE.Group();
  private props: ActiveProp[] = [];
  private propCounter = 0;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private envTexture: THREE.Texture;

  private atmosphereState: AtmosphereState = {
    timeOfDay: 'day',
    weather: 'breezy',
    biome: 'lush',
    windSpeed: 0.35,
    waveHeight: 0.32,
    cloudCover: 0.35,
    fogDensity: 0.12,
    rainIntensity: 0,
    snowIntensity: 0,
    lightningEnabled: false,
    beaconActive: false,
  };
  private currentSnowMorph = 0;
  private currentBiome: BiomeTint = 'lush';
  private visualTarget: AtmosphereVisualTarget;

  // Smooth camera transition state
  private camAnimActive = false;
  private camTargetPos = new THREE.Vector3();
  private camTargetLook = new THREE.Vector3();

  // Lightning timer
  private lightningTimer = 3.5;
  private lightningFlash = 0;

  // Audio
  public audio = new DioramaAudio();

  // Placement raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private placementTool: PropKind | null = null;
  private pointerDownPos = { x: 0, y: 0 };

  // Loop & lifecycle
  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;
  private onCountsChange: (counts: SceneCounts) => void;
  private onContextStatusChange: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    callbacks: {
      onCountsChange: (counts: SceneCounts) => void;
      onContextStatusChange: (lost: boolean) => void;
    }
  ) {
    this.container = container;
    this.onCountsChange = callbacks.onCountsChange;
    this.onContextStatusChange = callbacks.onContextStatusChange;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Mandatory studio environment reflection via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 360);
    this.camera.position.set(...CAMERA_PRESETS.overview.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.055;
    this.controls.target.set(...CAMERA_PRESETS.overview.target);
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 42;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.65;
    this.controls.addEventListener('start', () => {
      // Cancel scripted camera glide immediately when user takes over
      this.camAnimActive = false;
    });

    // Lighting rig (warm key + cool HemisphereLight fill + subtle rim)
    this.sunLight = new THREE.DirectionalLight(0xfff1d4, 2.4);
    this.sunLight.position.set(14, 18, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 55;
    const d = 19;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x9ad0f5, 0x5a503f, 0.85);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0xb2d8ff, 0.55);
    this.rimLight.position.set(-14, 9, -14);
    this.scene.add(this.rimLight);

    // Horizon-matched exponential fog
    this.fog = new THREE.FogExp2(0xb8dced, 0.007);
    this.scene.fog = this.fog;

    // Procedural textures & world layers
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.skyDome = buildSkyDome();
    this.scene.add(this.skyDome.mesh);

    this.terrain = buildIslandTerrain(this.textures.terrainBump);
    this.scene.add(this.terrain.mesh);

    this.ocean = buildOcean(this.textures.waterBump, this.isSoftwareGl);
    this.scene.add(this.ocean.mesh);

    this.weatherSystem = createWeatherSystem(this.isSoftwareGl);
    this.scene.add(this.weatherSystem.group);

    this.scene.add(this.propsRoot);

    this.visualTarget = computeAtmosphereTarget(this.atmosphereState);

    // Seed an inviting starter miniature island
    this.seedInitialDiorama();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.tick();
  }

  private seedInitialDiorama() {
    this.spawnProps([
      { kind: 'lighthouse', count: 1, zone: 'coast', styleVariant: 'red-white' },
      { kind: 'pine', count: 6, zone: 'summit' },
      { kind: 'oak', count: 4, zone: 'hillside' },
      { kind: 'palm', count: 3, zone: 'beach' },
      { kind: 'cottage', count: 2, zone: 'hillside' },
      { kind: 'pier', count: 1, zone: 'cove' },
      { kind: 'sailboat', count: 2, zone: 'sea' },
      { kind: 'rock', count: 4, zone: 'coast' },
    ]);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.placementTool) return;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return; // User was orbiting, not clicking to place

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const isBoat = this.placementTool === 'sailboat' || this.placementTool === 'trawler';
    const targets = isBoat ? [this.ocean.mesh] : [this.terrain.mesh];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const pt = hits[0].point;
    const h = getIslandHeight(pt.x, pt.z);
    if (isBoat && h > -0.35) return; // Keep boats in water
    if (!isBoat && h < -0.15) return; // Keep land props on island
    if (!isBoat && getIslandSlope(pt.x, pt.z) > 0.72) return;

    const rotY = isBoat || this.placementTool === 'pier' ? Math.atan2(pt.x, pt.z) : Math.random() * Math.PI * 2;
    this.createPropAt(this.placementTool, pt.x, isBoat ? 0 : h, pt.z, rotY, 'default');
    this.emitCounts();
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextStatusChange(true);
  };

  private handleContextRestored = () => {
    this.onContextStatusChange(false);
  };

  public setPlacementTool(tool: PropKind | null) {
    this.placementTool = tool;
    this.renderer.domElement.style.cursor = tool ? 'crosshair' : 'grab';
  }

  public setCameraPreset(preset: CameraPreset) {
    const spec = CAMERA_PRESETS[preset];
    this.camTargetPos.set(...spec.pos);
    this.camTargetLook.set(...spec.target);
    this.camAnimActive = true;
  }

  public setAutoRotate(enabled: boolean) {
    if (this.isSoftwareGl) return;
    this.controls.autoRotate = enabled;
  }

  public getStateSnapshot() {
    return {
      atmosphere: { ...this.atmosphereState },
      counts: this.computeCounts(),
    };
  }

  public updateAtmosphere(patch: Partial<AtmosphereState>) {
    this.atmosphereState = { ...this.atmosphereState, ...patch };
    this.visualTarget = computeAtmosphereTarget(this.atmosphereState);

    if (patch.biome && patch.biome !== this.currentBiome) {
      this.currentBiome = patch.biome;
      this.terrain.updateColors(this.currentBiome, this.currentSnowMorph);
    }
  }

  public applyPatch(patch: DioramaPatch) {
    if (patch.replaceExisting) {
      this.clearAllProps();
    }
    if (patch.atmosphere) {
      this.updateAtmosphere(patch.atmosphere);
    }
    if (patch.removeProps && patch.removeProps.length > 0) {
      patch.removeProps.forEach((rem) => {
        if (rem.kind === 'all') {
          this.clearAllProps();
        } else {
          this.removePropsByKind(rem.kind, rem.count);
        }
      });
    }
    if (patch.addProps && patch.addProps.length > 0) {
      this.spawnProps(patch.addProps);
    }
    this.emitCounts();
  }

  public spawnProps(requests: PropSpawnRequest[]) {
    requests.forEach((req) => {
      const count = Math.max(1, Math.min(20, Math.round(req.count || 1)));
      const zone = getZoneForKind(req.kind, req.zone);
      const minDist = getMinSpacingForKind(req.kind);
      for (let i = 0; i < count; i++) {
        // Keep primary lighthouse perched prominently on the coastal bluff if none exists
        if (
          req.kind === 'lighthouse' &&
          this.props.filter((p) => p.kind === 'lighthouse').length === 0
        ) {
          const lx = -5.1;
          const lz = 4.3;
          const ly = getIslandHeight(lx, lz);
          this.createPropAt('lighthouse', lx, ly, lz, 0.7, req.styleVariant || 'red-white');
          continue;
        }
        const existingCoords = this.props.map((p) => ({ x: p.x, z: p.z, minDist: p.minDist }));
        const coord = findPlacementCoordinate(zone, existingCoords, minDist);
        this.createPropAt(
          req.kind,
          coord.x,
          coord.y,
          coord.z,
          coord.rotationY,
          req.styleVariant || 'default'
        );
      }
    });
    this.emitCounts();
  }

  private createPropAt(
    kind: PropKind,
    x: number,
    y: number,
    z: number,
    rotationY: number,
    styleVariant: string
  ) {
    const seed = ++this.propCounter;
    let built: { group: THREE.Group; hooks: AnimatedPropHooks };

    switch (kind) {
      case 'pine':
        built = createPineTree(this.textures, seed);
        break;
      case 'palm':
        built = createPalmTree(this.textures, seed);
        break;
      case 'oak':
        built = createOakTree(this.textures, styleVariant, seed);
        break;
      case 'lighthouse': {
        const hasPointLight = this.props.some((p) => p.hooks.beaconPointLight !== undefined);
        built = createLighthouse(this.textures, styleVariant, this.isSoftwareGl, !hasPointLight);
        break;
      }
      case 'sailboat':
        built = createSailboat(this.textures, seed);
        break;
      case 'trawler':
        built = createTrawler(this.textures, seed);
        break;
      case 'cottage':
        built = createCottage(this.textures, seed);
        break;
      case 'pier':
        built = createPier(this.textures);
        break;
      case 'rock':
      default:
        built = createRockCluster(this.textures, seed);
        break;
    }

    const { group, hooks } = built;
    const isBoat = kind === 'sailboat' || kind === 'trawler';
    if (isBoat) {
      hooks.boatOrbitAngle = Math.atan2(z, x);
      hooks.boatOrbitRadius = Math.max(12.2, Math.hypot(x, z));
    }

    const variance = kind === 'lighthouse' || kind === 'pier' ? 1 : 0.86 + ((seed * 37) % 28) * 0.01;
    group.position.set(x, y, z);
    group.rotation.y = rotationY;
    group.scale.setScalar(0.01);
    this.propsRoot.add(group);

    this.props.push({
      id: `prop-${seed}`,
      kind,
      group,
      hooks,
      spring: { pos: 0.02, vel: 4.5, target: variance, settled: false },
      targetScale: variance,
      x,
      z,
      minDist: getMinSpacingForKind(kind),
    });
  }

  public removePropsByKind(kind: PropKind, count?: number) {
    const toRemove = count ?? 999;
    let removed = 0;
    for (let i = this.props.length - 1; i >= 0 && removed < toRemove; i--) {
      if (this.props[i].kind === kind) {
        this.disposePropGroup(this.props[i].group);
        this.propsRoot.remove(this.props[i].group);
        this.props.splice(i, 1);
        removed++;
      }
    }
    this.emitCounts();
  }

  public clearAllProps() {
    this.props.forEach((p) => {
      this.disposePropGroup(p.group);
      this.propsRoot.remove(p.group);
    });
    this.props = [];
    this.emitCounts();
  }

  public resetToDefault() {
    this.clearAllProps();
    this.updateAtmosphere({
      timeOfDay: 'day',
      weather: 'breezy',
      biome: 'lush',
      windSpeed: 0.35,
      waveHeight: 0.32,
      cloudCover: 0.35,
      fogDensity: 0.12,
      rainIntensity: 0,
      snowIntensity: 0,
      lightningEnabled: false,
      beaconActive: false,
    });
    this.seedInitialDiorama();
    this.setCameraPreset('overview');
    this.emitCounts();
  }

  private disposePropGroup(group: THREE.Group) {
    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  }

  private computeCounts(): SceneCounts {
    let trees = 0;
    let lighthouses = 0;
    let boats = 0;
    let cottages = 0;
    let piers = 0;
    let rocks = 0;
    for (const p of this.props) {
      if (p.kind === 'pine' || p.kind === 'palm' || p.kind === 'oak') trees++;
      else if (p.kind === 'lighthouse') lighthouses++;
      else if (p.kind === 'sailboat' || p.kind === 'trawler') boats++;
      else if (p.kind === 'cottage') cottages++;
      else if (p.kind === 'pier') piers++;
      else if (p.kind === 'rock') rocks++;
    }
    return { trees, lighthouses, boats, cottages, piers, rocks };
  }

  private emitCounts() {
    this.onCountsChange(this.computeCounts());
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.08);
    this.elapsed += dt;

    // 1. Exponential damping for atmosphere, fog, sky, and ocean uniforms
    const alpha = 1 - Math.exp(-3.0 * dt);
    const skyU = this.skyDome.uniforms;
    skyU.uTopColor.value.lerp(this.visualTarget.skyTop, alpha);
    skyU.uHorizonColor.value.lerp(this.visualTarget.skyHorizon, alpha);
    skyU.uSunDirection.value.lerp(this.visualTarget.sunDir, alpha).normalize();
    skyU.uSunColor.value.lerp(this.visualTarget.sunColor, alpha);
    skyU.uStarIntensity.value = THREE.MathUtils.lerp(skyU.uStarIntensity.value, this.visualTarget.starIntensity, alpha);
    skyU.uCloudCover.value = THREE.MathUtils.lerp(skyU.uCloudCover.value, this.atmosphereState.cloudCover, alpha);
    skyU.uTime.value = this.elapsed;

    this.fog.color.lerp(this.visualTarget.fogColor, alpha);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, this.visualTarget.fogDensity, alpha);

    // Storm lightning flashes
    if (this.atmosphereState.lightningEnabled || this.atmosphereState.weather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 3.2 + Math.random() * 5.5;
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 5.5);

    this.sunLight.position.copy(skyU.uSunDirection.value).multiplyScalar(28);
    this.sunLight.color.copy(_colorA.copy(this.sunLight.color).lerp(this.visualTarget.sunColor, alpha));
    this.sunLight.intensity =
      THREE.MathUtils.lerp(this.sunLight.intensity, this.visualTarget.sunIntensity, alpha) +
      this.lightningFlash * 3.8;

    this.hemiLight.color.lerp(this.visualTarget.hemiSky, alpha);
    this.hemiLight.groundColor.lerp(this.visualTarget.hemiGround, alpha);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(this.hemiLight.intensity, this.visualTarget.hemiIntensity, alpha) +
      this.lightningFlash * 1.1;
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, this.visualTarget.rimIntensity, alpha);

    // Ocean uniforms
    const oceanU = this.ocean.uniforms;
    oceanU.uTime.value = this.elapsed;
    oceanU.uWaveHeight.value = THREE.MathUtils.lerp(oceanU.uWaveHeight.value, this.atmosphereState.waveHeight, alpha);
    oceanU.uWindSpeed.value = THREE.MathUtils.lerp(oceanU.uWindSpeed.value, this.atmosphereState.windSpeed, alpha);
    oceanU.uShallowColor.value.lerp(this.visualTarget.waterShallow, alpha);
    oceanU.uDeepColor.value.lerp(this.visualTarget.waterDeep, alpha);
    oceanU.uFoamColor.value.lerp(this.visualTarget.waterFoam, alpha);

    // Snow accumulation morph on terrain & snow caps
    const targetSnow = this.atmosphereState.snowIntensity;
    if (Math.abs(this.currentSnowMorph - targetSnow) > 0.008) {
      this.currentSnowMorph = THREE.MathUtils.lerp(this.currentSnowMorph, targetSnow, 1 - Math.exp(-1.4 * dt));
      this.terrain.updateColors(this.currentBiome, this.currentSnowMorph);
    }

    // 2. Update weather clouds, rain, snow, seabirds
    _colorB.copy(this.visualTarget.cloudColor);
    if (this.lightningFlash > 0.1) {
      _colorB.lerp(_colorA.set(0xffffff), this.lightningFlash * 0.55);
    }
    this.weatherSystem.update(dt, this.elapsed, {
      windSpeed: oceanU.uWindSpeed.value,
      cloudCover: this.atmosphereState.cloudCover,
      rainIntensity: this.atmosphereState.rainIntensity,
      snowIntensity: this.atmosphereState.snowIntensity,
      cloudColor: _colorB,
    });

    // 3. Animate props (spring pop-in, tree wind sway, lighthouse beacon sweep, boat cruising + wave bob)
    const beaconActive =
      this.atmosphereState.beaconActive ||
      this.atmosphereState.timeOfDay !== 'day' ||
      this.atmosphereState.weather === 'storm' ||
      this.atmosphereState.weather === 'misty';

    const windAmp = 0.018 + oceanU.uWindSpeed.value * 0.095;
    const waveBobAmp = 0.03 + oceanU.uWaveHeight.value * 0.15;

    for (const p of this.props) {
      // Second-order spring pop-in
      if (!p.spring.settled) {
        const force = -165 * (p.spring.pos - p.spring.target);
        const damp = -16 * p.spring.vel;
        p.spring.vel += (force + damp) * dt;
        p.spring.pos += p.spring.vel * dt;
        p.group.scale.setScalar(Math.max(0.01, p.spring.pos));
        if (Math.abs(p.spring.pos - p.spring.target) < 0.002 && Math.abs(p.spring.vel) < 0.01) {
          p.spring.pos = p.spring.target;
          p.spring.settled = true;
          p.group.scale.setScalar(p.targetScale);
        }
      }

      const h = p.hooks;

      // Tree wind sway
      if (h.swayGroup) {
        const gust = Math.sin(this.elapsed * (1.8 + oceanU.uWindSpeed.value * 2.5) + h.swayPhase);
        h.swayGroup.rotation.z = gust * windAmp;
        h.swayGroup.rotation.x = Math.cos(this.elapsed * 1.4 + h.swayPhase) * windAmp * 0.55;
      }

      // Snow caps on pines/oaks/cottages/rocks
      if (h.snowCaps.length > 0) {
        const showSnow = this.currentSnowMorph > 0.05;
        for (const cap of h.snowCaps) {
          cap.visible = showSnow;
          if (showSnow && (cap as THREE.Mesh).material) {
            const mat = (cap as THREE.Mesh).material as THREE.MeshStandardMaterial;
            mat.opacity = Math.min(0.95, this.currentSnowMorph * 1.1);
          }
        }
      }

      // Emissive window/lantern glow
      for (const em of h.emissiveMaterials) {
        em.emissiveIntensity = THREE.MathUtils.lerp(em.emissiveIntensity, this.visualTarget.emissiveBoost, alpha);
      }

      // Lighthouse Fresnel sweep & beam opacity
      if (h.beaconPivot) {
        h.beaconPivot.rotation.y += dt * 1.25;
        if (h.beaconBeam) {
          const beamMat = h.beaconBeam.material as THREE.MeshBasicMaterial;
          const targetBeam = beaconActive ? (this.atmosphereState.timeOfDay === 'night' ? 0.28 : 0.16) : 0.0;
          beamMat.opacity = THREE.MathUtils.lerp(beamMat.opacity, targetBeam, alpha);
          h.beaconBeam.visible = beamMat.opacity > 0.005;
        }
        if (h.beaconPointLight) {
          const targetLight = beaconActive ? (this.atmosphereState.timeOfDay === 'night' ? 14 : 6) : 0;
          h.beaconPointLight.intensity = THREE.MathUtils.lerp(h.beaconPointLight.intensity, targetLight, alpha);
        }
      }

      // Boat cruising & wave bobbing/heeling
      if ((p.kind === 'sailboat' || p.kind === 'trawler') && h.boatOrbitAngle !== undefined && h.boatOrbitRadius !== undefined && h.boatOrbitSpeed !== undefined) {
        const speedMult = p.kind === 'sailboat' ? 0.55 + oceanU.uWindSpeed.value * 1.15 : 0.85;
        h.boatOrbitAngle += dt * h.boatOrbitSpeed * speedMult;
        const bx = Math.cos(h.boatOrbitAngle) * h.boatOrbitRadius;
        const bz = Math.sin(h.boatOrbitAngle) * h.boatOrbitRadius;
        p.x = bx;
        p.z = bz;
        const bob = Math.sin(this.elapsed * 2.1 + h.swayPhase) * waveBobAmp;
        p.group.position.set(bx, bob - 0.02, bz);
        // Tangent heading around the island
        p.group.rotation.y = -h.boatOrbitAngle;
        p.group.rotation.z = Math.sin(this.elapsed * 1.7 + h.swayPhase) * (0.04 + oceanU.uWaveHeight.value * 0.12);
        p.group.rotation.x = Math.cos(this.elapsed * 2.3 + h.swayPhase) * (0.025 + oceanU.uWaveHeight.value * 0.08);
      }
    }

    // 4. Damped camera preset glide
    if (this.camAnimActive) {
      const camAlpha = 1 - Math.exp(-4.5 * dt);
      this.camera.position.lerp(this.camTargetPos, camAlpha);
      this.controls.target.lerp(this.camTargetLook, camAlpha);
      if (
        this.camera.position.distanceTo(this.camTargetPos) < 0.05 &&
        this.controls.target.distanceTo(this.camTargetLook) < 0.05
      ) {
        this.camAnimActive = false;
      }
    }

    this.controls.update();
    this.audio.update(this.elapsed, oceanU.uWaveHeight.value, oceanU.uWindSpeed.value, this.atmosphereState.rainIntensity);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.clearAllProps();
    this.terrain.geometry.dispose();
    this.terrain.material.dispose();
    this.ocean.dispose();
    this.skyDome.dispose();
    this.weatherSystem.dispose();
    this.textures.dispose();
    this.envTexture.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
