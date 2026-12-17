import * as THREE from 'three';

export interface ProceduralTextureSet {
  contactShadow: THREE.CanvasTexture;
  lighthouseRedWhite: THREE.CanvasTexture;
  lighthouseStone: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Soft radial contact shadow
  const [shadowCanvas, shadowCtx] = makeCanvas(128, 128);
  const grad = shadowCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 12, 20, 0.72)');
  grad.addColorStop(0.5, 'rgba(6, 12, 20, 0.34)');
  grad.addColorStop(1, 'rgba(6, 12, 20, 0.0)');
  shadowCtx.fillStyle = grad;
  shadowCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 2. Red-white painted lighthouse masonry bands
  const [lhCanvas, lhCtx] = makeCanvas(512, 512);
  const bands = [
    '#f1ede4',
    '#c83e33',
    '#f1ede4',
    '#c83e33',
    '#f1ede4',
    '#c83e33',
  ];
  const bandHeight = 512 / bands.length;
  bands.forEach((color, idx) => {
    lhCtx.fillStyle = color;
    lhCtx.fillRect(0, idx * bandHeight, 512, bandHeight + 1);
  });
  // Subtle masonry courses
  lhCtx.strokeStyle = 'rgba(20, 20, 24, 0.12)';
  lhCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 24) {
    lhCtx.beginPath();
    lhCtx.moveTo(0, y);
    lhCtx.lineTo(512, y);
    lhCtx.stroke();
    const offset = (Math.floor(y / 24) % 2) * 32;
    for (let x = offset; x < 512; x += 64) {
      lhCtx.beginPath();
      lhCtx.moveTo(x, y);
      lhCtx.lineTo(x, y + 24);
      lhCtx.stroke();
    }
  }
  const lighthouseRedWhite = new THREE.CanvasTexture(lhCanvas);
  lighthouseRedWhite.colorSpace = THREE.SRGBColorSpace;
  lighthouseRedWhite.wrapS = THREE.RepeatWrapping;
  lighthouseRedWhite.wrapT = THREE.ClampToEdgeWrapping;
  lighthouseRedWhite.anisotropy = maxAnisotropy;

  // 3. Weathered coastal stone lighthouse texture
  const [stoneCanvas, stoneCtx] = makeCanvas(512, 512);
  stoneCtx.fillStyle = '#9aa0a6';
  stoneCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 20; row++) {
    const y = row * 25.6;
    const shift = (row % 2) * 28;
    for (let col = -1; col < 10; col++) {
      const x = col * 56 + shift;
      const tone = 132 + ((row * 37 + col * 53) % 34);
      stoneCtx.fillStyle = `rgb(${tone}, ${tone - 3}, ${tone - 8})`;
      stoneCtx.fillRect(x + 2, y + 2, 52, 22);
    }
  }
  const lighthouseStone = new THREE.CanvasTexture(stoneCanvas);
  lighthouseStone.colorSpace = THREE.SRGBColorSpace;
  lighthouseStone.wrapS = THREE.RepeatWrapping;
  lighthouseStone.wrapT = THREE.ClampToEdgeWrapping;
  lighthouseStone.anisotropy = maxAnisotropy;

  // 4. Fine organic terrain bump map (linear NoColorSpace)
  const [bumpCanvas, bumpCtx] = makeCanvas(256, 256);
  const bumpData = bumpCtx.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const x = i % 256;
    const y = Math.floor(i / 256);
    const n =
      Math.sin(x * 0.23) * Math.cos(y * 0.21) * 24 +
      Math.sin((x + y) * 0.47) * 16 +
      (((x * 73856093) ^ (y * 19349663)) & 31);
    const v = Math.max(0, Math.min(255, Math.floor(128 + n)));
    bumpData.data[i * 4] = v;
    bumpData.data[i * 4 + 1] = v;
    bumpData.data[i * 4 + 2] = v;
    bumpData.data[i * 4 + 3] = 255;
  }
  bumpCtx.putImageData(bumpData, 0, 0);
  const terrainBump = new THREE.CanvasTexture(bumpCanvas);
  terrainBump.wrapS = THREE.RepeatWrapping;
  terrainBump.wrapT = THREE.RepeatWrapping;
  terrainBump.repeat.set(14, 14);
  terrainBump.anisotropy = maxAnisotropy;

  // 5. Weathered wood planks for piers and boat decks
  const [woodCanvas, woodCtx] = makeCanvas(256, 256);
  woodCtx.fillStyle = '#8b6848';
  woodCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    const shade = (p % 3) * 8 - 8;
    woodCtx.fillStyle = `rgb(${139 + shade}, ${104 + shade}, ${72 + shade})`;
    woodCtx.fillRect(0, y + 1, 256, 29);
    woodCtx.fillStyle = 'rgba(42, 28, 16, 0.35)';
    woodCtx.fillRect(0, y + 30, 256, 2);
    for (let g = 0; g < 6; g++) {
      woodCtx.fillStyle = 'rgba(65, 42, 24, 0.14)';
      woodCtx.fillRect(0, y + 4 + g * 4, 256, 1);
    }
  }
  const woodPlank = new THREE.CanvasTexture(woodCanvas);
  woodPlank.colorSpace = THREE.SRGBColorSpace;
  woodPlank.wrapS = THREE.RepeatWrapping;
  woodPlank.wrapT = THREE.RepeatWrapping;
  woodPlank.anisotropy = maxAnisotropy;

  // 6. Tileable water micro-ripple bump (linear NoColorSpace)
  const [waterCanvas, waterCtx] = makeCanvas(256, 256);
  const wData = waterCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const val =
        Math.sin(u * 3 + Math.cos(v * 2)) * 28 +
        Math.cos(v * 5 - Math.sin(u * 4)) * 22 +
        Math.sin((u + v) * 7) * 14;
      const c = Math.max(0, Math.min(255, Math.floor(128 + val)));
      const idx = (y * 256 + x) * 4;
      wData.data[idx] = c;
      wData.data[idx + 1] = c;
      wData.data[idx + 2] = c;
      wData.data[idx + 3] = 255;
    }
  }
  waterCtx.putImageData(wData, 0, 0);
  const waterBump = new THREE.CanvasTexture(waterCanvas);
  waterBump.wrapS = THREE.RepeatWrapping;
  waterBump.wrapT = THREE.RepeatWrapping;
  waterBump.repeat.set(28, 28);
  waterBump.anisotropy = maxAnisotropy;

  return {
    contactShadow,
    lighthouseRedWhite,
    lighthouseStone,
    terrainBump,
    woodPlank,
    waterBump,
    dispose: () => {
      contactShadow.dispose();
      lighthouseRedWhite.dispose();
      lighthouseStone.dispose();
      terrainBump.dispose();
      woodPlank.dispose();
      waterBump.dispose();
    },
  };
}
