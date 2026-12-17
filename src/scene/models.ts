import * as THREE from 'three';
import type { PropKind } from '../types/diorama';
import type { ProceduralTextureSet } from './textures';

export interface AnimatedPropHooks {
  kind: PropKind;
  swayGroup?: THREE.Object3D;
  swayPhase: number;
  beaconPivot?: THREE.Object3D;
  beaconBeam?: THREE.Mesh;
  beaconPointLight?: THREE.PointLight;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  snowCaps: THREE.Object3D[];
  boatOrbitAngle?: number;
  boatOrbitRadius?: number;
  boatOrbitSpeed?: number;
  baseY: number;
}

function addContactShadow(group: THREE.Group, textures: ProceduralTextureSet, radius: number, opacity = 0.42) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.position.y = 0.02;
  group.add(shadow);
}

export function createPineTree(
  textures: ProceduralTextureSet,
  seed: number
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();
  addContactShadow(group, textures, 0.85, 0.4);

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5d402b,
    roughness: 0.92,
    metalness: 0.02,
  });
  const foliageHue = 0.34 + ((seed % 7) - 3) * 0.01;
  const needleColor = new THREE.Color().setHSL(foliageHue, 0.46, 0.24 + (seed % 5) * 0.02);
  const needleMat = new THREE.MeshStandardMaterial({
    color: needleColor,
    roughness: 0.82,
    metalness: 0.02,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf1f6fb,
    roughness: 0.72,
    metalness: 0.0,
    transparent: true,
    opacity: 0,
  });

  // Flared root collar (Lathe)
  const rootPts = [
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.18, 0.08),
    new THREE.Vector2(0.12, 0.22),
    new THREE.Vector2(0.1, 0.35),
  ];
  const rootMesh = new THREE.Mesh(new THREE.LatheGeometry(rootPts, 10), barkMat);
  rootMesh.castShadow = true;
  rootMesh.receiveShadow = true;
  group.add(rootMesh);

  // Main trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.95, 8), barkMat);
  trunk.position.y = 0.47;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Swaying foliage crown
  const swayGroup = new THREE.Group();
  swayGroup.position.y = 0.55;
  group.add(swayGroup);

  const snowCaps: THREE.Object3D[] = [];
  const tiers = [
    { r: 0.72, h: 0.95, y: 0.45 },
    { r: 0.56, h: 0.85, y: 0.95 },
    { r: 0.4, h: 0.72, y: 1.42 },
    { r: 0.24, h: 0.52, y: 1.82 },
  ];

  tiers.forEach((tier, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), needleMat);
    cone.position.y = tier.y;
    cone.rotation.y = i * 0.45;
    cone.castShadow = true;
    cone.receiveShadow = true;
    swayGroup.add(cone);

    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r * 0.78, tier.h * 0.52, 9),
      snowMat
    );
    snowCap.position.y = tier.y + tier.h * 0.26;
    snowCap.rotation.y = i * 0.45;
    snowCap.visible = false;
    swayGroup.add(snowCap);
    snowCaps.push(snowCap);
  });

  return {
    group,
    hooks: {
      kind: 'pine',
      swayGroup,
      swayPhase: seed * 1.7,
      emissiveMaterials: [],
      snowCaps,
      baseY: 0,
    },
  };
}

export function createPalmTree(
  textures: ProceduralTextureSet,
  seed: number
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();
  addContactShadow(group, textures, 0.75, 0.35);

  const leanX = Math.sin(seed * 2.1) * 0.42;
  const leanZ = Math.cos(seed * 1.4) * 0.35;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.25, 0.75, leanZ * 0.25),
    new THREE.Vector3(leanX * 0.75, 1.55, leanZ * 0.75),
    new THREE.Vector3(leanX, 2.25, leanZ),
  ]);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x8a6b4a,
    roughness: 0.9,
    metalness: 0.02,
  });
  const trunkGeo = new THREE.TubeGeometry(curve, 14, 0.09, 8, false);
  // Taper trunk slightly near top
  const pos = trunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / 2.25, 0, 1);
    const center = curve.getPoint(t);
    const factor = THREE.MathUtils.lerp(1.28, 0.62, t);
    pos.setX(i, center.x + (pos.getX(i) - center.x) * factor);
    pos.setZ(i, center.z + (pos.getZ(i) - center.z) * factor);
  }
  trunkGeo.computeVertexNormals();

  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  const crown = new THREE.Group();
  crown.position.set(leanX, 2.22, leanZ);
  group.add(crown);

  // Coconut cluster
  const coconutMat = new THREE.MeshStandardMaterial({
    color: 0x4e3522,
    roughness: 0.65,
    metalness: 0.04,
  });
  const coconutGeo = new THREE.SphereGeometry(0.085, 8, 8);
  for (let c = 0; c < 3; c++) {
    const coco = new THREE.Mesh(coconutGeo, coconutMat);
    const a = (c / 3) * Math.PI * 2;
    coco.position.set(Math.cos(a) * 0.1, -0.06, Math.sin(a) * 0.1);
    coco.castShadow = true;
    crown.add(coco);
  }

  // Arched extruded palm fronds
  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.35, 0.16, 0.98, 0.03);
  frondShape.quadraticCurveTo(0.38, -0.14, 0, 0);
  const frondGeo = new THREE.ExtrudeGeometry(frondShape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Bend frond downward into natural arch
  const fPos = frondGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fPos.count; i++) {
    const fx = fPos.getX(i);
    const fy = fPos.getY(i);
    const fz = fPos.getZ(i);
    const drop = -0.38 * fx * fx;
    fPos.setXYZ(i, fx, fz + drop, fy);
  }
  frondGeo.computeVertexNormals();

  const frondMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(0.28 + (seed % 3) * 0.02, 0.56, 0.36),
    roughness: 0.72,
    metalness: 0.02,
  });

  const frondCount = 7;
  for (let f = 0; f < frondCount; f++) {
    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.rotation.y = (f / frondCount) * Math.PI * 2 + (seed % 2) * 0.3;
    frond.rotation.z = 0.24 + (f % 2) * 0.14;
    frond.castShadow = true;
    crown.add(frond);
  }

  return {
    group,
    hooks: {
      kind: 'palm',
      swayGroup: crown,
      swayPhase: seed * 2.3,
      emissiveMaterials: [],
      snowCaps: [],
      baseY: 0,
    },
  };
}

export function createOakTree(
  textures: ProceduralTextureSet,
  variant: string,
  seed: number
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();
  addContactShadow(group, textures, 0.95, 0.42);

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4230,
    roughness: 0.92,
    metalness: 0.02,
  });

  const trunkPts = [
    new THREE.Vector2(0.22, 0),
    new THREE.Vector2(0.14, 0.22),
    new THREE.Vector2(0.11, 0.78),
    new THREE.Vector2(0.08, 1.05),
  ];
  const trunk = new THREE.Mesh(new THREE.LatheGeometry(trunkPts, 9), barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Two angled structural limbs
  const limbGeo = new THREE.CylinderGeometry(0.04, 0.075, 0.55, 7);
  const limb1 = new THREE.Mesh(limbGeo, barkMat);
  limb1.position.set(0.15, 0.95, 0.06);
  limb1.rotation.z = -0.55;
  limb1.castShadow = true;
  group.add(limb1);

  const limb2 = new THREE.Mesh(limbGeo, barkMat);
  limb2.position.set(-0.14, 0.92, -0.08);
  limb2.rotation.z = 0.52;
  limb2.rotation.x = -0.3;
  limb2.castShadow = true;
  group.add(limb2);

  let canopyColor = new THREE.Color().setHSL(0.3 + (seed % 4) * 0.015, 0.48, 0.34);
  if (variant === 'autumn') {
    const hues = [0.06, 0.09, 0.03, 0.11];
    canopyColor = new THREE.Color().setHSL(hues[seed % hues.length], 0.72, 0.46);
  } else if (variant === 'blossom') {
    canopyColor = new THREE.Color().setHSL(0.93, 0.68, 0.76);
  }

  const canopyMat = new THREE.MeshStandardMaterial({
    color: canopyColor,
    roughness: 0.84,
    metalness: 0.0,
    flatShading: true,
  });

  const swayGroup = new THREE.Group();
  swayGroup.position.y = 1.08;
  group.add(swayGroup);

  const lobes = [
    { x: 0, y: 0.35, z: 0, r: 0.56 },
    { x: 0.36, y: 0.16, z: 0.15, r: 0.42 },
    { x: -0.34, y: 0.18, z: -0.14, r: 0.44 },
    { x: 0.06, y: 0.22, z: -0.34, r: 0.38 },
    { x: -0.08, y: 0.56, z: 0.12, r: 0.35 },
  ];
  const snowCaps: THREE.Object3D[] = [];
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf1f6fb,
    roughness: 0.72,
    metalness: 0.0,
    transparent: true,
    opacity: 0,
  });

  lobes.forEach((l) => {
    const geo = new THREE.IcosahedronGeometry(l.r, 1);
    const mesh = new THREE.Mesh(geo, canopyMat);
    mesh.position.set(l.x, l.y, l.z);
    mesh.scale.set(1.05, 0.82, 1.02);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    swayGroup.add(mesh);

    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(l.r * 0.78, 1), snowMat);
    cap.position.set(l.x, l.y + l.r * 0.32, l.z);
    cap.scale.set(0.92, 0.42, 0.92);
    cap.visible = false;
    swayGroup.add(cap);
    snowCaps.push(cap);
  });

  return {
    group,
    hooks: {
      kind: 'oak',
      swayGroup,
      swayPhase: seed * 1.3,
      emissiveMaterials: [],
      snowCaps,
      baseY: 0,
    },
  };
}

export function createLighthouse(
  textures: ProceduralTextureSet,
  variant: string,
  isSoftwareGl: boolean,
  withPointLight: boolean
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();
  addContactShadow(group, textures, 1.35, 0.48);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x797d82,
    roughness: 0.9,
    metalness: 0.04,
  });

  // 1. Octagonal masonry foundation plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.98, 0.48, 8), stoneMat);
  plinth.position.y = 0.24;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Tapered masonry tower (LatheGeometry)
  const towerPts = [
    new THREE.Vector2(0.7, 0.48),
    new THREE.Vector2(0.64, 1.25),
    new THREE.Vector2(0.54, 2.3),
    new THREE.Vector2(0.45, 3.25),
    new THREE.Vector2(0.42, 3.45),
  ];
  const towerGeo = new THREE.LatheGeometry(towerPts, 20);
  const towerMat = new THREE.MeshStandardMaterial({
    map: variant === 'stone' ? textures.lighthouseStone : textures.lighthouseRedWhite,
    roughness: 0.78,
    metalness: 0.04,
  });
  const tower = new THREE.Mesh(towerGeo, towerMat);
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  // 3. Corbelled gallery deck
  const deckPts = [
    new THREE.Vector2(0.42, 3.45),
    new THREE.Vector2(0.62, 3.62),
    new THREE.Vector2(0.62, 3.72),
    new THREE.Vector2(0.0, 3.72),
  ];
  const galleryDeck = new THREE.Mesh(new THREE.LatheGeometry(deckPts, 16), stoneMat);
  galleryDeck.castShadow = true;
  galleryDeck.receiveShadow = true;
  group.add(galleryDeck);

  // 4. Cast-iron gallery railing & stanchions
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262c34,
    roughness: 0.28,
    metalness: 0.85,
  });
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.02, 8, 24), ironMat);
  railRing.rotation.x = Math.PI / 2;
  railRing.position.y = 3.94;
  group.add(railRing);

  const postGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const post = new THREE.Mesh(postGeo, ironMat);
    post.position.set(Math.cos(ang) * 0.58, 3.83, Math.sin(ang) * 0.58);
    group.add(post);
  }

  // 5. Glass lantern housing (multi-layer transparency sorting)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff4ff,
    roughness: 0.06,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.86,
    ior: 1.5,
    thickness: 0.2,
    transparent: true,
    opacity: isSoftwareGl ? 0.36 : 1,
    depthWrite: false,
  });
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.54, 16), glassMat);
  lanternGlass.position.y = 3.99;
  lanternGlass.renderOrder = 2;
  group.add(lanternGlass);

  // 6. Rotating Fresnel beacon core + light cone beam
  const beaconPivot = new THREE.Group();
  beaconPivot.position.y = 4.0;
  group.add(beaconPivot);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b3,
    emissive: 0xffc857,
    emissiveIntensity: 0.3,
    roughness: 0.2,
    metalness: 0.1,
  });
  const fresnelCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 10), bulbMat);
  beaconPivot.add(fresnelCore);

  const beamGeo = new THREE.ConeGeometry(1.45, 9.5, 18, 1, true);
  beamGeo.translate(0, -4.75, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffdf85,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beaconBeam = new THREE.Mesh(beamGeo, beamMat);
  beaconBeam.position.z = 0.14;
  beaconBeam.renderOrder = 3;
  beaconPivot.add(beaconBeam);

  let beaconPointLight: THREE.PointLight | undefined;
  if (withPointLight) {
    beaconPointLight = new THREE.PointLight(0xffcf6b, 0, 18, 1.6);
    beaconPointLight.position.set(0, 0, 0.45);
    beaconPivot.add(beaconPointLight);
  }

  // 7. Domed copper cupola roof + finial spire
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0x3b7a6c,
    roughness: 0.32,
    metalness: 0.82,
  });
  const roofPts = [
    new THREE.Vector2(0.42, 4.26),
    new THREE.Vector2(0.36, 4.44),
    new THREE.Vector2(0.2, 4.62),
    new THREE.Vector2(0.03, 4.74),
    new THREE.Vector2(0.0, 4.95),
  ];
  const cupola = new THREE.Mesh(new THREE.LatheGeometry(roofPts, 16), copperMat);
  cupola.castShadow = true;
  group.add(cupola);

  // 8. Keeper's attached cottage wing + warm glowing window
  const wingWallMat = new THREE.MeshStandardMaterial({
    color: 0xf0ece2,
    roughness: 0.86,
    metalness: 0.02,
  });
  const wingBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.72), wingWallMat);
  wingBody.position.set(0.75, 0.36, 0);
  wingBody.castShadow = true;
  wingBody.receiveShadow = true;
  group.add(wingBody);

  const roofSlopeMat = new THREE.MeshStandardMaterial({
    color: 0xb04338,
    roughness: 0.68,
    metalness: 0.05,
  });
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.42, 0);
  roofShape.lineTo(0, 0.34);
  roofShape.lineTo(0.42, 0);
  roofShape.closePath();
  const wingRoofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 0.96,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  wingRoofGeo.rotateY(Math.PI / 2);
  wingRoofGeo.center();
  const wingRoof = new THREE.Mesh(wingRoofGeo, roofSlopeMat);
  wingRoof.position.set(0.77, 0.85, 0);
  wingRoof.castShadow = true;
  group.add(wingRoof);

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffb84d,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  const wingWindow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.04), windowMat);
  wingWindow.position.set(0.78, 0.38, 0.36);
  group.add(wingWindow);

  return {
    group,
    hooks: {
      kind: 'lighthouse',
      swayPhase: 0,
      beaconPivot,
      beaconBeam,
      beaconPointLight,
      emissiveMaterials: [bulbMat, windowMat],
      snowCaps: [],
      baseY: 0,
    },
  };
}

export function createSailboat(
  textures: ProceduralTextureSet,
  seed: number
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();

  // 1. Sculpted extruded boat hull
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 0.95); // bow
  hullShape.quadraticCurveTo(0.38, 0.35, 0.34, -0.75);
  hullShape.lineTo(-0.34, -0.75);
  hullShape.quadraticCurveTo(-0.38, 0.35, 0, 0.95);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.16, 0);

  const hullPalette = [0x1f4b7a, 0xa83834, 0x26635b, 0xd4a24c];
  const hullMat = new THREE.MeshStandardMaterial({
    color: hullPalette[seed % hullPalette.length],
    roughness: 0.3,
    metalness: 0.12,
  });
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // 2. Teak deck inlay
  const deckGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.03,
    bevelEnabled: false,
  });
  deckGeo.rotateX(Math.PI / 2);
  deckGeo.scale(0.84, 1, 0.88);
  deckGeo.translate(0, 0.24, 0);
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    roughness: 0.8,
    metalness: 0.02,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.receiveShadow = true;
  group.add(deck);

  // 3. White cabin coachroof + brass portholes
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    roughness: 0.45,
    metalness: 0.05,
  });
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.48), cabinMat);
  cabin.position.set(0, 0.31, -0.08);
  cabin.castShadow = true;
  group.add(cabin);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    roughness: 0.24,
    metalness: 0.86,
  });
  const porthole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8), brassMat);
  porthole.rotation.z = Math.PI / 2;
  porthole.position.set(0, 0.31, -0.05);
  group.add(porthole);

  // 4. Mast & boom
  const mastMat = new THREE.MeshStandardMaterial({
    color: 0xd2d6dc,
    roughness: 0.34,
    metalness: 0.65,
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 1.85, 8), mastMat);
  mast.position.set(0, 1.15, 0.05);
  mast.castShadow = true;
  group.add(mast);

  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.85, 8), mastMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 0.48, -0.35);
  group.add(boom);

  // 5. Billowing mainsail & foresail
  const sailMat = new THREE.MeshStandardMaterial({
    color: 0xfaf6ec,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mainSailShape = new THREE.Shape();
  mainSailShape.moveTo(0, 0);
  mainSailShape.lineTo(0, 1.48);
  mainSailShape.quadraticCurveTo(0.45, 0.72, 0.78, 0.05);
  mainSailShape.closePath();

  const mainSailGeo = new THREE.ShapeGeometry(mainSailShape, 10);
  // Subtle wind belly camber
  const msPos = mainSailGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < msPos.count; i++) {
    const sx = msPos.getX(i);
    const sy = msPos.getY(i);
    const camber = Math.sin((sx / 0.78) * Math.PI) * Math.sin((sy / 1.48) * Math.PI) * 0.14;
    msPos.setZ(i, camber);
  }
  mainSailGeo.computeVertexNormals();
  mainSailGeo.rotateY(Math.PI / 2);
  const mainSail = new THREE.Mesh(mainSailGeo, sailMat);
  mainSail.position.set(0, 0.5, 0.02);
  mainSail.castShadow = true;
  group.add(mainSail);

  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0);
  jibShape.lineTo(0, 1.25);
  jibShape.lineTo(-0.56, 0.05);
  jibShape.closePath();
  const jibGeo = new THREE.ShapeGeometry(jibShape, 6);
  jibGeo.rotateY(Math.PI / 2);
  const jib = new THREE.Mesh(jibGeo, sailMat);
  jib.position.set(0, 0.42, 0.09);
  jib.castShadow = true;
  group.add(jib);

  // 6. Pennant flag & warm stern lantern
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xe35548,
    roughness: 0.85,
  });
  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.22), flagMat);
  pennant.position.set(0, 2.04, -0.06);
  group.add(pennant);

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffe49c,
    emissive: 0xffb347,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), lanternMat);
  lantern.position.set(0, 0.38, -0.68);
  group.add(lantern);

  const ang = seed * 1.9;
  return {
    group,
    hooks: {
      kind: 'sailboat',
      swayPhase: seed * 1.5,
      emissiveMaterials: [lanternMat],
      snowCaps: [],
      boatOrbitAngle: ang,
      boatOrbitRadius: 14.5 + (seed % 5) * 1.6,
      boatOrbitSpeed: 0.085 + (seed % 3) * 0.025,
      baseY: 0,
    },
  };
}

export function createTrawler(
  textures: ProceduralTextureSet,
  seed: number
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();

  // 1. Broad trawler hull
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.05);
  hullShape.quadraticCurveTo(0.48, 0.45, 0.42, -0.9);
  hullShape.lineTo(-0.42, -0.9);
  hullShape.quadraticCurveTo(-0.48, 0.45, 0, 1.05);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.2, 0);

  const hullMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x35586c : 0x7c3e36,
    roughness: 0.48,
    metalness: 0.08,
  });
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // 2. Planked aft deck
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.04, 1.25),
    new THREE.MeshStandardMaterial({ map: textures.woodPlank, roughness: 0.84 })
  );
  deck.position.set(0, 0.26, -0.15);
  group.add(deck);

  // 3. Wheelhouse cabin + windows
  const wheelhouseMat = new THREE.MeshStandardMaterial({
    color: 0xeae5da,
    roughness: 0.55,
    metalness: 0.04,
  });
  const wheelhouse = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.52), wheelhouseMat);
  wheelhouse.position.set(0, 0.51, 0.2);
  wheelhouse.castShadow = true;
  group.add(wheelhouse);

  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffb347,
    emissiveIntensity: 0.25,
    roughness: 0.14,
    metalness: 0.25,
  });
  const cabinWindow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.36), windowGlassMat);
  cabinWindow.position.set(0, 0.58, 0.24);
  group.add(cabinWindow);

  // 4. Smokestack & gantry mast
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x30363d,
    roughness: 0.36,
    metalness: 0.78,
  });
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8), steelMat);
  stack.position.set(0, 0.86, 0.04);
  stack.castShadow = true;
  group.add(stack);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.9, 8), steelMat);
  mast.position.set(0, 0.72, -0.35);
  group.add(mast);

  // 5. Cargo crate & deck lamp
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xb6844b, roughness: 0.85 });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), crateMat);
  crate.position.set(-0.14, 0.36, -0.52);
  crate.castShadow = true;
  group.add(crate);

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b3,
    emissive: 0xffbe55,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), lampMat);
  lamp.position.set(0, 1.15, -0.35);
  group.add(lamp);

  return {
    group,
    hooks: {
      kind: 'trawler',
      swayPhase: seed * 1.1,
      emissiveMaterials: [windowGlassMat, lampMat],
      snowCaps: [],
      boatOrbitAngle: seed * 2.4 + 0.8,
      boatOrbitRadius: 13.8 + (seed % 4) * 1.5,
      boatOrbitSpeed: 0.055 + (seed % 3) * 0.015,
      baseY: 0,
    },
  };
}

export function createCottage(
  textures: ProceduralTextureSet,
  seed: number
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();
  addContactShadow(group, textures, 1.0, 0.44);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x767a7e, roughness: 0.9 });
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 0.94), stoneMat);
  foundation.position.y = 0.11;
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  group.add(foundation);

  const wallColors = [0xf2ede0, 0xe8dfd1, 0xdbe3e6];
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColors[seed % wallColors.length],
    roughness: 0.84,
    metalness: 0.02,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.68, 0.84), wallMat);
  body.position.y = 0.54;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Gabled beveled roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.52, 0);
  roofShape.lineTo(0, 0.48);
  roofShape.lineTo(0.52, 0);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  roofGeo.rotateY(Math.PI / 2);
  roofGeo.center();
  const roofMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x9b453a : 0x455666,
    roughness: 0.68,
    metalness: 0.06,
  });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 1.1;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Brick chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.52, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x8d4b42, roughness: 0.88 })
  );
  chimney.position.set(0.32, 1.24, -0.18);
  chimney.castShadow = true;
  group.add(chimney);

  // Front door + glowing windows
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.38, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.78 })
  );
  door.position.set(-0.2, 0.39, 0.42);
  group.add(door);

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffb347,
    emissiveIntensity: 0.3,
    roughness: 0.2,
  });
  const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.04), windowMat);
  win1.position.set(0.24, 0.54, 0.42);
  group.add(win1);

  const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.24), windowMat);
  win2.position.set(0.53, 0.54, 0);
  group.add(win2);

  const snowCap = new THREE.Mesh(roofGeo.clone(), new THREE.MeshStandardMaterial({
    color: 0xf1f6fb,
    roughness: 0.72,
    transparent: true,
    opacity: 0,
  }));
  snowCap.position.y = 1.14;
  snowCap.scale.set(0.98, 0.92, 0.98);
  snowCap.visible = false;
  group.add(snowCap);

  return {
    group,
    hooks: {
      kind: 'cottage',
      swayPhase: 0,
      emissiveMaterials: [windowMat],
      snowCaps: [snowCap],
      baseY: 0,
    },
  };
}

export function createPier(
  textures: ProceduralTextureSet
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();

  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x6b4f38,
    roughness: 0.9,
    metalness: 0.02,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    roughness: 0.82,
    metalness: 0.02,
  });

  // Main planked walkway extending along +Z into the cove water
  const walkway = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 3.2), deckMat);
  walkway.position.set(0, 0.36, 1.35);
  walkway.castShadow = true;
  walkway.receiveShadow = true;
  group.add(walkway);

  // T-head end dock
  const endDock = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.72), deckMat);
  endDock.position.set(0, 0.36, 2.95);
  endDock.castShadow = true;
  endDock.receiveShadow = true;
  group.add(endDock);

  // 8 timber pilings driven down into seabed
  const postGeo = new THREE.CylinderGeometry(0.065, 0.075, 1.85, 8);
  const pilingCoords = [
    [-0.42, 0.2],
    [0.42, 0.2],
    [-0.42, 1.3],
    [0.42, 1.3],
    [-0.42, 2.4],
    [0.42, 2.4],
    [-0.8, 3.15],
    [0.8, 3.15],
  ];
  pilingCoords.forEach(([px, pz]) => {
    const piling = new THREE.Mesh(postGeo, timberMat);
    piling.position.set(px, -0.35, pz);
    piling.castShadow = true;
    group.add(piling);
  });

  // Mooring bollards
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x383e45,
    roughness: 0.35,
    metalness: 0.8,
  });
  const bollardGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.18, 8);
  [-0.72, 0.72].forEach((bx) => {
    const b = new THREE.Mesh(bollardGeo, ironMat);
    b.position.set(bx, 0.48, 2.75);
    group.add(b);
  });

  // Harbor lantern post on pier head
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.85, 6), timberMat);
  lampPost.position.set(0.76, 0.78, 3.15);
  group.add(lampPost);

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffe49c,
    emissive: 0xffb347,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), lanternMat);
  lantern.position.set(0.76, 1.24, 3.15);
  group.add(lantern);

  return {
    group,
    hooks: {
      kind: 'pier',
      swayPhase: 0,
      emissiveMaterials: [lanternMat],
      snowCaps: [],
      baseY: 0,
    },
  };
}

export function createRockCluster(
  textures: ProceduralTextureSet,
  seed: number
): { group: THREE.Group; hooks: AnimatedPropHooks } {
  const group = new THREE.Group();
  addContactShadow(group, textures, 0.82, 0.38);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x73777c,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });

  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf1f6fb,
    roughness: 0.74,
    transparent: true,
    opacity: 0,
  });

  const specs = [
    { x: 0, y: 0.22, z: 0, r: 0.42, sx: 1.2, sy: 0.75, sz: 0.95 },
    { x: 0.36, y: 0.14, z: 0.18, r: 0.28, sx: 1.0, sy: 0.7, sz: 1.1 },
    { x: -0.32, y: 0.16, z: -0.16, r: 0.3, sx: 1.1, sy: 0.8, sz: 0.85 },
    { x: 0.1, y: 0.1, z: -0.32, r: 0.22, sx: 1.0, sy: 0.65, sz: 1.0 },
  ];
  const snowCaps: THREE.Object3D[] = [];

  specs.forEach((s, i) => {
    const geo = new THREE.DodecahedronGeometry(s.r, 0);
    const rock = new THREE.Mesh(geo, rockMat);
    rock.position.set(s.x, s.y, s.z);
    rock.scale.set(s.sx, s.sy, s.sz);
    rock.rotation.set(seed * 0.3 + i, seed * 0.7 + i * 1.1, 0.15);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);

    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(s.r * 0.7, 0), snowMat);
    cap.position.set(s.x, s.y + s.r * 0.38, s.z);
    cap.scale.set(s.sx * 0.82, 0.35, s.sz * 0.82);
    cap.visible = false;
    group.add(cap);
    snowCaps.push(cap);
  });

  return {
    group,
    hooks: {
      kind: 'rock',
      swayPhase: 0,
      emissiveMaterials: [],
      snowCaps,
      baseY: 0,
    },
  };
}
