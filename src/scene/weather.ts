import * as THREE from 'three';

const _dummy = new THREE.Object3D();

interface CloudCluster {
  group: THREE.Group;
  orbitAngle: number;
  orbitRadius: number;
  height: number;
  speed: number;
  baseScale: number;
}

interface BirdInstance {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  orbitAngle: number;
  orbitRadius: number;
  height: number;
  speed: number;
  flapOffset: number;
}

export interface WeatherSystemHandle {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    params: {
      windSpeed: number;
      cloudCover: number;
      rainIntensity: number;
      snowIntensity: number;
      cloudColor: THREE.Color;
    }
  ) => void;
  dispose: () => void;
}

export function createWeatherSystem(isSoftwareGl: boolean): WeatherSystemHandle {
  const group = new THREE.Group();

  // 1. Sculpted drifting cloud clusters
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
    transparent: true,
    opacity: 0.85,
  });
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  const clouds: CloudCluster[] = [];
  const cloudCount = 10;

  for (let i = 0; i < cloudCount; i++) {
    const cg = new THREE.Group();
    const puffs = [
      { x: 0, y: 0.1, z: 0, sx: 1.5, sy: 0.8, sz: 1.1 },
      { x: 1.05, y: -0.05, z: 0.15, sx: 1.1, sy: 0.65, sz: 0.9 },
      { x: -1.0, y: -0.08, z: -0.1, sx: 1.15, sy: 0.62, sz: 0.85 },
      { x: 0.35, y: 0.32, z: -0.2, sx: 0.95, sy: 0.72, sz: 0.8 },
    ];
    puffs.forEach((p) => {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set(p.x, p.y, p.z);
      m.scale.set(p.sx, p.sy, p.sz);
      m.castShadow = false;
      cg.add(m);
    });
    const angle = (i / cloudCount) * Math.PI * 2 + (i % 3) * 0.2;
    const radius = 12 + (i % 4) * 6.5;
    const height = 10.5 + (i % 3) * 2.2;
    const baseScale = 0.85 + (i % 4) * 0.25;
    cg.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    cg.scale.setScalar(baseScale);
    group.add(cg);

    clouds.push({
      group: cg,
      orbitAngle: angle,
      orbitRadius: radius,
      height,
      speed: 0.025 + (i % 3) * 0.012,
      baseScale,
    });
  }

  // 2. Instanced Rain Streaks
  const rainCount = isSoftwareGl ? 320 : 580;
  const rainGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.72, 4);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xc8dff5,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  group.add(rainMesh);

  const rainPositions = new Float32Array(rainCount * 3);
  const rainSpeeds = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 34;
    rainPositions[i * 3 + 1] = Math.random() * 18;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 34;
    rainSpeeds[i] = 18 + Math.random() * 8;
  }

  // 3. Instanced Drifting Snowflakes
  const snowCount = isSoftwareGl ? 240 : 420;
  const snowGeo = new THREE.OctahedronGeometry(0.065, 0);
  const snowMat = new THREE.MeshBasicMaterial({
    color: 0xf4f8ff,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const snowMesh = new THREE.InstancedMesh(snowGeo, snowMat, snowCount);
  snowMesh.frustumCulled = false;
  snowMesh.visible = false;
  group.add(snowMesh);

  const snowPositions = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 32;
    snowPositions[i * 3 + 1] = Math.random() * 16;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
    snowSpeeds[i] = 2.0 + Math.random() * 1.4;
  }

  // 4. Composite 3-part gliding seabirds
  const birdBodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.7 });
  const birdBodyGeo = new THREE.ConeGeometry(0.045, 0.24, 5);
  birdBodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(0.24, 0.014, 0.09);
  wingGeo.translate(0.12, 0, 0);

  const birds: BirdInstance[] = [];
  for (let b = 0; b < 5; b++) {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(birdBodyGeo, birdBodyMat);
    const leftWing = new THREE.Mesh(wingGeo, birdBodyMat);
    leftWing.rotation.y = Math.PI;
    const rightWing = new THREE.Mesh(wingGeo, birdBodyMat);
    bg.add(body, leftWing, rightWing);
    group.add(bg);
    birds.push({
      group: bg,
      leftWing,
      rightWing,
      orbitAngle: (b / 5) * Math.PI * 2,
      orbitRadius: 6.5 + b * 1.6,
      height: 6.2 + (b % 3) * 0.9,
      speed: 0.28 + (b % 2) * 0.08,
      flapOffset: b * 1.3,
    });
  }

  return {
    group,
    update(dt, elapsed, params) {
      const { windSpeed, cloudCover, rainIntensity, snowIntensity, cloudColor } = params;

      // Update clouds
      cloudMat.color.copy(cloudColor);
      cloudMat.opacity = THREE.MathUtils.clamp(cloudCover * 0.95, 0.08, 0.92);
      clouds.forEach((c, idx) => {
        c.orbitAngle += dt * c.speed * (0.4 + windSpeed * 1.8);
        c.group.position.x = Math.cos(c.orbitAngle) * c.orbitRadius;
        c.group.position.z = Math.sin(c.orbitAngle) * c.orbitRadius;
        c.group.position.y = c.height + Math.sin(elapsed * 0.35 + idx) * 0.25;
        c.group.lookAt(0, c.group.position.y, 0);
        const targetScale = c.baseScale * (0.35 + cloudCover * 1.15);
        c.group.scale.setScalar(targetScale);
        c.group.visible = cloudCover > 0.06;
      });

      // Update rain
      if (rainIntensity > 0.03) {
        rainMesh.visible = true;
        rainMat.opacity = 0.22 + rainIntensity * 0.35;
        const activeCount = Math.floor(rainCount * Math.min(1, rainIntensity * 1.15));
        rainMesh.count = activeCount;
        const windTilt = windSpeed * 0.32;
        for (let i = 0; i < activeCount; i++) {
          const idx = i * 3;
          rainPositions[idx] += dt * windSpeed * 6.5;
          rainPositions[idx + 1] -= dt * rainSpeeds[i];
          if (rainPositions[idx + 1] < 0) {
            rainPositions[idx + 1] = 17.5;
            rainPositions[idx] = (Math.random() - 0.5) * 34;
            rainPositions[idx + 2] = (Math.random() - 0.5) * 34;
          }
          _dummy.position.set(rainPositions[idx], rainPositions[idx + 1], rainPositions[idx + 2]);
          _dummy.rotation.set(0, 0, -windTilt);
          _dummy.scale.set(1, 0.85 + rainIntensity * 0.5, 1);
          _dummy.updateMatrix();
          rainMesh.setMatrixAt(i, _dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      } else {
        rainMesh.visible = false;
      }

      // Update snow
      if (snowIntensity > 0.03) {
        snowMesh.visible = true;
        snowMat.opacity = 0.45 + snowIntensity * 0.45;
        const activeCount = Math.floor(snowCount * Math.min(1, snowIntensity * 1.15));
        snowMesh.count = activeCount;
        for (let i = 0; i < activeCount; i++) {
          const idx = i * 3;
          snowPositions[idx] += (Math.sin(elapsed * 1.6 + i) * 0.65 + windSpeed * 2.2) * dt;
          snowPositions[idx + 1] -= dt * snowSpeeds[i] * (0.7 + snowIntensity * 0.6);
          snowPositions[idx + 2] += Math.cos(elapsed * 1.3 + i * 0.7) * 0.45 * dt;
          if (snowPositions[idx + 1] < 0) {
            snowPositions[idx + 1] = 16;
            snowPositions[idx] = (Math.random() - 0.5) * 32;
            snowPositions[idx + 2] = (Math.random() - 0.5) * 32;
          }
          _dummy.position.set(snowPositions[idx], snowPositions[idx + 1], snowPositions[idx + 2]);
          _dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
          _dummy.scale.setScalar(0.8 + (i % 3) * 0.35);
          _dummy.updateMatrix();
          snowMesh.setMatrixAt(i, _dummy.matrix);
        }
        snowMesh.instanceMatrix.needsUpdate = true;
      } else {
        snowMesh.visible = false;
      }

      // Update seabirds (hide in heavy storm)
      const birdVisible = rainIntensity < 0.55;
      birds.forEach((b) => {
        b.group.visible = birdVisible;
        if (!birdVisible) return;
        b.orbitAngle += dt * b.speed;
        const nx = Math.cos(b.orbitAngle) * b.orbitRadius;
        const nz = Math.sin(b.orbitAngle) * b.orbitRadius;
        const ny = b.height + Math.sin(elapsed * 1.1 + b.flapOffset) * 0.35;
        b.group.position.set(nx, ny, nz);
        b.group.rotation.y = -b.orbitAngle;
        const flap = Math.sin(elapsed * 7.5 + b.flapOffset) * 0.48;
        b.leftWing.rotation.z = -flap;
        b.rightWing.rotation.z = flap;
      });
    },
    dispose() {
      puffGeo.dispose();
      cloudMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      birdBodyGeo.dispose();
      wingGeo.dispose();
      birdBodyMat.dispose();
    },
  };
}
