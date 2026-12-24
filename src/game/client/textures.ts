import * as THREE from 'three';

export interface ProceduralTextures {
  floorSteel: THREE.CanvasTexture;
  floorPaper: THREE.CanvasTexture;
  floorVoid: THREE.CanvasTexture;
  containerRibs: THREE.CanvasTexture;
  conveyorStripe: THREE.CanvasTexture;
  paperFacade: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function finalize(tex: THREE.CanvasTexture, maxAniso: number, repeatX = 1, repeatY = 1, isColor = true): THREE.CanvasTexture {
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // 1. Industrial steel floor plate
  const c1 = document.createElement('canvas');
  c1.width = 256;
  c1.height = 256;
  const x1 = c1.getContext('2d')!;
  x1.fillStyle = '#253143';
  x1.fillRect(0, 0, 256, 256);
  x1.strokeStyle = '#334155';
  x1.lineWidth = 4;
  x1.strokeRect(4, 4, 248, 248);
  x1.strokeStyle = '#1e293b';
  x1.lineWidth = 2;
  x1.beginPath();
  x1.moveTo(128, 0);
  x1.lineTo(128, 256);
  x1.moveTo(0, 128);
  x1.lineTo(256, 128);
  x1.stroke();
  // Subtle diamond tread
  x1.fillStyle = '#3b4a61';
  for (let gx = 16; gx < 256; gx += 32) {
    for (let gy = 16; gy < 256; gy += 32) {
      x1.fillRect(gx - 3, gy - 1, 6, 2);
      x1.fillRect(gx - 1, gy - 3, 2, 6);
    }
  }
  const floorSteel = finalize(new THREE.CanvasTexture(c1), maxAniso, 14, 4);

  // 2. Origami / drafting grid paper floor
  const c2 = document.createElement('canvas');
  c2.width = 256;
  c2.height = 256;
  const x2 = c2.getContext('2d')!;
  x2.fillStyle = '#dde5ef';
  x2.fillRect(0, 0, 256, 256);
  x2.strokeStyle = '#b9c9dc';
  x2.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    x2.beginPath();
    x2.moveTo(i, 0);
    x2.lineTo(i, 256);
    x2.stroke();
    x2.beginPath();
    x2.moveTo(0, i);
    x2.lineTo(256, i);
    x2.stroke();
  }
  x2.strokeStyle = '#94a3b8';
  x2.lineWidth = 3;
  x2.strokeRect(1, 1, 254, 254);
  const floorPaper = finalize(new THREE.CanvasTexture(c2), maxAniso, 14, 4);

  // 3. Fractured void obsidian grid
  const c3 = document.createElement('canvas');
  c3.width = 256;
  c3.height = 256;
  const x3 = c3.getContext('2d')!;
  x3.fillStyle = '#14102b';
  x3.fillRect(0, 0, 256, 256);
  x3.strokeStyle = '#4c1d95';
  x3.lineWidth = 3;
  x3.strokeRect(6, 6, 244, 244);
  x3.strokeStyle = '#7c3aed';
  x3.lineWidth = 1.5;
  x3.beginPath();
  x3.moveTo(0, 128);
  x3.lineTo(256, 128);
  x3.moveTo(128, 0);
  x3.lineTo(128, 256);
  x3.moveTo(0, 0);
  x3.lineTo(256, 256);
  x3.stroke();
  const floorVoid = finalize(new THREE.CanvasTexture(c3), maxAniso, 6, 4);

  // 4. Corrugated shipping container ribs
  const c4 = document.createElement('canvas');
  c4.width = 256;
  c4.height = 256;
  const x4 = c4.getContext('2d')!;
  x4.fillStyle = '#ffffff';
  x4.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 24) {
    x4.fillStyle = 'rgba(0,0,0,0.22)';
    x4.fillRect(i, 0, 8, 256);
    x4.fillStyle = 'rgba(255,255,255,0.12)';
    x4.fillRect(i + 8, 0, 5, 256);
  }
  x4.strokeStyle = 'rgba(0,0,0,0.35)';
  x4.lineWidth = 10;
  x4.strokeRect(5, 5, 246, 246);
  const containerRibs = finalize(new THREE.CanvasTexture(c4), maxAniso, 1, 1);

  // 5. Conveyor hazard chevrons
  const c5 = document.createElement('canvas');
  c5.width = 256;
  c5.height = 128;
  const x5 = c5.getContext('2d')!;
  x5.fillStyle = '#1f2937';
  x5.fillRect(0, 0, 256, 128);
  x5.strokeStyle = '#f59e0b';
  x5.lineWidth = 14;
  for (let i = -128; i < 384; i += 64) {
    x5.beginPath();
    x5.moveTo(i, 16);
    x5.lineTo(i + 32, 64);
    x5.lineTo(i, 112);
    x5.stroke();
  }
  const conveyorStripe = finalize(new THREE.CanvasTexture(c5), maxAniso, 3, 1);

  // 6. Paper City architectural facade windows
  const c6 = document.createElement('canvas');
  c6.width = 256;
  c6.height = 256;
  const x6 = c6.getContext('2d')!;
  x6.fillStyle = '#f8fafc';
  x6.fillRect(0, 0, 256, 256);
  x6.strokeStyle = '#94a3b8';
  x6.lineWidth = 6;
  x6.strokeRect(3, 3, 250, 250);
  x6.fillStyle = '#64748b';
  for (let r = 24; r < 230; r += 44) {
    for (let c = 26; c < 230; c += 52) {
      x6.fillStyle = (r + c) % 3 === 0 ? '#38bdf8' : '#334155';
      x6.fillRect(c, r, 32, 26);
      x6.strokeStyle = '#1e293b';
      x6.lineWidth = 2;
      x6.strokeRect(c, r, 32, 26);
    }
  }
  const paperFacade = finalize(new THREE.CanvasTexture(c6), maxAniso, 1, 1);

  // 7. Destructible crate X-brace
  const c7 = document.createElement('canvas');
  c7.width = 128;
  c7.height = 128;
  const x7 = c7.getContext('2d')!;
  x7.fillStyle = '#e5e7eb';
  x7.fillRect(0, 0, 128, 128);
  x7.strokeStyle = '#475569';
  x7.lineWidth = 10;
  x7.strokeRect(5, 5, 118, 118);
  x7.beginPath();
  x7.moveTo(10, 10);
  x7.lineTo(118, 118);
  x7.moveTo(118, 10);
  x7.lineTo(10, 118);
  x7.stroke();
  const crateWood = finalize(new THREE.CanvasTexture(c7), maxAniso, 1, 1);

  // 8. Soft radial contact shadow
  const c8 = document.createElement('canvas');
  c8.width = 128;
  c8.height = 128;
  const x8 = c8.getContext('2d')!;
  const grad = x8.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  x8.fillStyle = grad;
  x8.fillRect(0, 0, 128, 128);
  const contactShadow = finalize(new THREE.CanvasTexture(c8), maxAniso, 1, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  const list = [floorSteel, floorPaper, floorVoid, containerRibs, conveyorStripe, paperFacade, crateWood, contactShadow];
  return {
    floorSteel,
    floorPaper,
    floorVoid,
    containerRibs,
    conveyorStripe,
    paperFacade,
    crateWood,
    contactShadow,
    dispose: () => list.forEach((t) => t.dispose()),
  };
}
