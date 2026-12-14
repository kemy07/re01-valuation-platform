import * as THREE from 'three';

export type ArchSunMode = 'morning' | 'noon' | 'golden' | 'night';

export interface PbrArchPalette {
  facades: THREE.MeshStandardMaterial[];
  civicFacade: THREE.MeshStandardMaterial;
  commercialPlinth: THREE.MeshStandardMaterial;
  villaPlinth: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  parapetMats: THREE.MeshStandardMaterial[];
  corniceMat: THREE.MeshStandardMaterial;
  pilasterMat: THREE.MeshStandardMaterial;
  darkFrameMat: THREE.MeshStandardMaterial;
  glassRailMat: THREE.MeshPhysicalMaterial;
  pergolaWoodMat: THREE.MeshStandardMaterial;
  hvacMetalMat: THREE.MeshStandardMaterial;
  shrubMat: THREE.MeshStandardMaterial;
  goldTrimMat: THREE.MeshStandardMaterial;
  emeraldTrimMat: THREE.MeshStandardMaterial;
  redTrimMat: THREE.MeshStandardMaterial;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  disposables: Array<{ dispose: () => void }>;
}

interface FacadeStyleSpec {
  wallHex: string;
  stoneAccentHex: string;
  corniceHex: string;
  parapetHex: string;
  frameHex: string;
  glassTop: string;
  glassMid: string;
  glassBot: string;
  woodFin?: boolean;
  arched?: boolean;
  seed: number;
}

/**
 * Generates a TRUE PBR Material Set (Diffuse + Bump/Relief + Roughness + Emissive Window-Glow)
 * for authentic Egyptian / New Cairo architectural facades — 100% offline!
 */
function buildPbrFacadeMaterial(
  spec: FacadeStyleSpec,
  disposables: Array<{ dispose: () => void }>
): THREE.MeshStandardMaterial {
  const size = 512;
  const diffC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const emisC = document.createElement('canvas');
  diffC.width = bumpC.width = roughC.width = emisC.width = size;
  diffC.height = bumpC.height = roughC.height = emisC.height = size;

  const dCtx = diffC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const eCtx = emisC.getContext('2d')!;

  // 1. Base Plaster / Hashma Limestone Wall
  dCtx.fillStyle = spec.wallHex;
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#a8a8a8'; // mid-high stone surface
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dedede'; // matte stone (~0.87 roughness)
  rCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Fine stone aggregate micro-grain (makes walls look tactile instead of flat CGI plastic!)
  for (let i = 0; i < 1600; i++) {
    const gx = (i * 197 + spec.seed * 53) % size;
    const gy = (i * 313 + spec.seed * 97) % size;
    dCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(40,30,18,0.045)';
    dCtx.fillRect(gx, gy, 3, 2);
    bCtx.fillStyle = i % 2 === 0 ? '#b6b6b6' : '#969696';
    bCtx.fillRect(gx, gy, 3, 2);
  }

  // Horizontal Ashlar Masonry Courses
  for (let y = 0; y < size; y += 36) {
    dCtx.fillStyle = 'rgba(45,35,22,0.075)';
    dCtx.fillRect(0, y, size, 2);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, y, size, 3);
  }

  // Architectural Vertical Stone Pilasters OR Contemporary Cedar Wood Slats on sides
  if (spec.woodFin) {
    dCtx.fillStyle = '#7c4a21';
    dCtx.fillRect(0, 26, 42, size - 52);
    dCtx.fillRect(size - 42, 26, 42, size - 52);
    for (let x = 6; x < 42; x += 8) {
      dCtx.fillStyle = 'rgba(0,0,0,0.22)';
      dCtx.fillRect(x, 26, 2, size - 52);
      dCtx.fillRect(size - x, 26, 2, size - 52);
      bCtx.fillStyle = '#d4d4d4';
      bCtx.fillRect(x - 3, 26, 4, size - 52);
      bCtx.fillRect(size - x - 2, 26, 4, size - 52);
    }
    rCtx.fillStyle = '#b4b4b4';
    rCtx.fillRect(0, 26, 42, size - 52);
    rCtx.fillRect(size - 42, 26, 42, size - 52);
  } else {
    dCtx.fillStyle = spec.stoneAccentHex;
    dCtx.fillRect(0, 0, 34, size);
    dCtx.fillRect(size - 34, 0, 34, size);
    bCtx.fillStyle = '#d6d6d6';
    bCtx.fillRect(0, 0, 34, size);
    bCtx.fillRect(size - 34, 0, 34, size);
  }

  // Crisp Protruding Top & Bottom Concrete Floor Slab Cornice
  dCtx.fillStyle = spec.corniceHex;
  dCtx.fillRect(0, 0, size, 28);
  dCtx.fillStyle = 'rgba(20,16,12,0.24)';
  dCtx.fillRect(0, 28, size, 8);
  dCtx.fillStyle = spec.corniceHex;
  dCtx.fillRect(0, size - 24, size, 24);

  bCtx.fillStyle = '#ffffff';
  bCtx.fillRect(0, 0, size, 28);
  bCtx.fillRect(0, size - 24, size, 24);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 28, size, 8);

  // Recessed Modern Architectural Window Opening (Double-leaf Sliding Glass + Transom)
  const wx = 72;
  const wy = 78;
  const ww = size - 144;
  const wh = 310;

  // Deep architectural shadow reveal (creates realistic recessed depth!)
  dCtx.fillStyle = '#18212c';
  if (spec.arched) {
    dCtx.beginPath();
    dCtx.arc(wx + ww / 2, wy + 52, ww / 2 + 12, Math.PI, 0);
    dCtx.lineTo(wx + ww + 12, wy + wh + 12);
    dCtx.lineTo(wx - 12, wy + wh + 12);
    dCtx.closePath();
    dCtx.fill();
  } else {
    dCtx.fillRect(wx - 12, wy - 12, ww + 24, wh + 24);
  }

  // Deep dark bump recess inside window box
  bCtx.fillStyle = '#141414';
  bCtx.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);

  // Glossy sky-reflective architectural glass
  const g = dCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
  g.addColorStop(0, spec.glassTop);
  g.addColorStop(0.45, spec.glassMid);
  g.addColorStop(1, spec.glassBot);
  dCtx.fillStyle = g;
  if (spec.arched) {
    dCtx.beginPath();
    dCtx.arc(wx + ww / 2, wy + 52, ww / 2, Math.PI, 0);
    dCtx.lineTo(wx + ww, wy + wh);
    dCtx.lineTo(wx, wy + wh);
    dCtx.closePath();
    dCtx.fill();
  } else {
    dCtx.fillRect(wx, wy, ww, wh);
  }

  // Mirror-smooth roughness on glass pane (~0.08 roughness!)
  rCtx.fillStyle = '#141414';
  rCtx.fillRect(wx, wy, ww, wh);

  // Interior depth: subtle Venetian drapes/blinds + warm living-room interior glow
  dCtx.fillStyle = 'rgba(255, 252, 240, 0.14)';
  dCtx.fillRect(wx + 6, wy + 6, ww * 0.18, wh - 12);
  dCtx.fillRect(wx + ww * 0.82 - 6, wy + 6, ww * 0.18, wh - 12);

  const isWarmLit = spec.seed % 2 === 1;
  if (isWarmLit) {
    const wg = dCtx.createLinearGradient(wx, wy + wh * 0.2, wx, wy + wh);
    wg.addColorStop(0, 'rgba(254, 240, 175, 0.14)');
    wg.addColorStop(1, 'rgba(245, 180, 75, 0.44)');
    dCtx.fillStyle = wg;
    dCtx.fillRect(wx + 12, wy + wh * 0.25, ww - 24, wh * 0.72);

    // Real PBR Emissive Glow Map for Dusk / Night Architectural Realism!
    const eg = eCtx.createLinearGradient(wx, wy + wh * 0.15, wx, wy + wh);
    eg.addColorStop(0, '#5a3d14');
    eg.addColorStop(0.55, '#c98828');
    eg.addColorStop(1, '#ffe39c');
    eCtx.fillStyle = eg;
    eCtx.fillRect(wx + 14, wy + wh * 0.22, ww - 28, wh * 0.74);
  } else {
    // Cool soft interior TV/ambient light
    eCtx.fillStyle = '#1d3247';
    eCtx.fillRect(wx + 16, wy + wh * 0.45, ww - 32, wh * 0.5);
  }

  // Specular Diagonal Sky Sheen across Glass
  dCtx.fillStyle = 'rgba(255,255,255,0.17)';
  dCtx.beginPath();
  dCtx.moveTo(wx, wy);
  dCtx.lineTo(wx + ww * 0.42, wy);
  dCtx.lineTo(wx + ww * 0.12, wy + wh);
  dCtx.lineTo(wx, wy + wh);
  dCtx.closePath();
  dCtx.fill();

  // Anodized Aluminum / Bronze Outer Frame & Mullions
  dCtx.strokeStyle = spec.frameHex;
  dCtx.lineWidth = 10;
  dCtx.strokeRect(wx, wy, ww, wh);
  dCtx.fillStyle = spec.frameHex;
  dCtx.fillRect(wx + ww / 2 - 5, wy, 10, wh);
  dCtx.fillRect(wx, wy + wh * 0.26, ww, 8);

  bCtx.fillStyle = '#757575';
  bCtx.fillRect(wx + ww / 2 - 5, wy, 10, wh);
  bCtx.fillRect(wx, wy + wh * 0.26, ww, 8);
  rCtx.fillStyle = '#555555';
  rCtx.fillRect(wx + ww / 2 - 5, wy, 10, wh);
  rCtx.fillRect(wx, wy + wh * 0.26, ww, 8);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(wx + ww / 2 - 5, wy, 10, wh);
  eCtx.fillRect(wx, wy + wh * 0.26, ww, 8);

  // Raised Limestone Window Sill Ledge + Drop Shadow
  dCtx.fillStyle = '#faf7f0';
  dCtx.fillRect(wx - 20, wy + wh + 6, ww + 40, 18);
  dCtx.fillStyle = 'rgba(20,16,12,0.28)';
  dCtx.fillRect(wx - 16, wy + wh + 24, ww + 32, 10);
  bCtx.fillStyle = '#ffffff';
  bCtx.fillRect(wx - 20, wy + wh + 6, ww + 40, 18);

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpC);
  const roughnessMap = new THREE.CanvasTexture(roughC);
  const emissiveMap = new THREE.CanvasTexture(emisC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  for (const t of [map, bumpMap, roughnessMap, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.24,
    roughnessMap,
    roughness: 1.0,
    metalness: 0.14,
    emissive: new THREE.Color('#ffcf75'),
    emissiveMap,
    emissiveIntensity: 0.42,
  });

  disposables.push(map, bumpMap, roughnessMap, emissiveMap, mat);
  return mat;
}

function buildCommercialPlinthPbr(disposables: Array<{ dispose: () => void }>): THREE.MeshStandardMaterial {
  const diffC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const emisC = document.createElement('canvas');
  diffC.width = roughC.width = emisC.width = 512;
  diffC.height = roughC.height = emisC.height = 384;

  const dCtx = diffC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const eCtx = emisC.getContext('2d')!;

  // Dark Polished Egyptian Black/Charcoal Granite Cladding
  dCtx.fillStyle = '#1c222c';
  dCtx.fillRect(0, 0, 512, 384);
  rCtx.fillStyle = '#484848'; // satin polished granite
  rCtx.fillRect(0, 0, 512, 384);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 384);

  // Subtle Granite Veining
  dCtx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 400; i++) dCtx.fillRect((i * 83) % 512, (i * 151) % 384, 4, 2);

  // Double-Height Illuminated Luxury Boutique / Café Storefront
  const sx = 32;
  const sw = 448;
  const sy = 86;
  const sh = 278;

  const g = dCtx.createLinearGradient(sx, sy, sx, sy + sh);
  g.addColorStop(0, '#fef9c3');
  g.addColorStop(0.45, '#e09124');
  g.addColorStop(1, '#3b1c07');
  dCtx.fillStyle = g;
  dCtx.fillRect(sx, sy, sw, sh);

  rCtx.fillStyle = '#121212'; // mirror glass
  rCtx.fillRect(sx, sy, sw, sh);

  const eg = eCtx.createLinearGradient(sx, sy, sx, sy + sh);
  eg.addColorStop(0, '#ffefc0');
  eg.addColorStop(0.6, '#d97706');
  eg.addColorStop(1, '#451a03');
  eCtx.fillStyle = eg;
  eCtx.fillRect(sx, sy, sw, sh);

  // Interior Boutique Shelves / Café Silhouettes & Mullions
  dCtx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  dCtx.fillRect(sx + 20, sy + 115, sw - 40, 18);
  dCtx.fillRect(sx + 28, sy + 190, sw - 56, 22);
  dCtx.fillStyle = '#0f172a';
  dCtx.fillRect(sx + sw / 2 - 4, sy, 8, sh);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(sx + sw / 2 - 4, sy, 8, sh);

  // Sleek Illuminated Teal/Gold Storefront Signage Fascia
  dCtx.fillStyle = '#0f766e';
  dCtx.fillRect(sx, 24, sw, 46);
  dCtx.fillStyle = '#fef08a';
  dCtx.fillRect(sx + 54, 40, sw - 108, 14);
  eCtx.fillStyle = '#14b8a6';
  eCtx.fillRect(sx + 48, 38, sw - 96, 18);

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughC);
  const emissiveMap = new THREE.CanvasTexture(emisC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, roughnessMap, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    roughness: 1.0,
    metalness: 0.2,
    emissive: new THREE.Color('#ffdca0'),
    emissiveMap,
    emissiveIntensity: 0.65,
  });
  disposables.push(map, roughnessMap, emissiveMap, mat);
  return mat;
}

function buildVillaGroundPbr(disposables: Array<{ dispose: () => void }>): THREE.MeshStandardMaterial {
  const diffC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const emisC = document.createElement('canvas');
  diffC.width = bumpC.width = emisC.width = 512;
  diffC.height = bumpC.height = emisC.height = 384;

  const dCtx = diffC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const eCtx = emisC.getContext('2d')!;

  // Rusticated Natural Egyptian Hashma Stone Plinth
  dCtx.fillStyle = '#dfd0b4';
  dCtx.fillRect(0, 0, 512, 384);
  bCtx.fillStyle = '#bcbcbc';
  bCtx.fillRect(0, 0, 512, 384);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 384);

  for (let y = 0; y < 384; y += 32) {
    dCtx.fillStyle = 'rgba(70, 54, 34, 0.14)';
    dCtx.fillRect(0, y, 512, 3);
    bCtx.fillStyle = '#5c5c5c';
    bCtx.fillRect(0, y, 512, 4);
  }

  // Garden French Patio Glass Doors with Warm Interior Glow
  const gx = 92;
  const gw = 328;
  const gy = 68;
  const gh = 304;
  dCtx.fillStyle = '#1e293b';
  dCtx.fillRect(gx - 10, gy - 10, gw + 20, gh + 16);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(gx - 8, gy - 8, gw + 16, gh + 12);

  const g = dCtx.createLinearGradient(gx, gy, gx + gw, gy + gh);
  g.addColorStop(0, '#6ba3c9');
  g.addColorStop(0.5, '#2b4a68');
  g.addColorStop(1, '#1a2f45');
  dCtx.fillStyle = g;
  dCtx.fillRect(gx, gy, gw, gh);

  dCtx.fillStyle = 'rgba(255, 224, 152, 0.36)';
  dCtx.fillRect(gx + 14, gy + 86, gw - 28, gh - 96);
  eCtx.fillStyle = '#c98828';
  eCtx.fillRect(gx + 14, gy + 70, gw - 28, gh - 82);

  // Mullions
  dCtx.fillStyle = '#334155';
  dCtx.fillRect(gx + gw / 2 - 4, gy, 8, gh);
  dCtx.fillRect(gx, gy + 64, gw, 6);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(gx + gw / 2 - 4, gy, 8, gh);

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpC);
  const emissiveMap = new THREE.CanvasTexture(emisC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, bumpMap, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.25,
    roughness: 0.68,
    metalness: 0.08,
    emissive: new THREE.Color('#ffd380'),
    emissiveMap,
    emissiveIntensity: 0.45,
  });
  disposables.push(map, bumpMap, emissiveMap, mat);
  return mat;
}

function buildRoofTerracePbr(disposables: Array<{ dispose: () => void }>): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  const b = document.createElement('canvas');
  c.width = b.width = 256;
  c.height = b.height = 256;
  const ctx = c.getContext('2d')!;
  const bCtx = b.getContext('2d')!;

  // Rich warm Cairo ceramic roof terrace mosaic tiles (much more natural than flat grey/white!)
  ctx.fillStyle = '#c8baa3';
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#b0b0b0';
  bCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const shade = ((x / 32 + y / 32) % 3) * 5;
      ctx.fillStyle = `rgb(${198 - shade}, ${184 - shade}, ${160 - shade})`;
      ctx.fillRect(x + 2, y + 2, 28, 28);
      bCtx.fillStyle = '#d4d4d4';
      bCtx.fillRect(x + 2, y + 2, 28, 28);
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(b);
  for (const t of [map, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(0.32, 0.32);
  }
  const mat = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.12, roughness: 0.86, metalness: 0.04 });
  disposables.push(map, bumpMap, mat);
  return mat;
}

export function createPbrArchPalette(): PbrArchPalette {
  const disposables: Array<{ dispose: () => void }> = [];

  const specs: FacadeStyleSpec[] = [
    // 0: Hero / Luxury Modern New Cairo Limestone & Bronze Villa
    {
      wallHex: '#f1e5cd',
      stoneAccentHex: '#e4d3b3',
      corniceHex: '#fbf7ef',
      parapetHex: '#e8d9bc',
      frameHex: '#2b241d',
      glassTop: '#7db5d8',
      glassMid: '#2d5273',
      glassBot: '#172b40',
      woodFin: true,
      seed: 1,
    },
    // 1: Classic Katameya Travertine Arched Residence
    {
      wallHex: '#e7d7bd',
      stoneAccentHex: '#d7c3a1',
      corniceHex: '#f7f1e5',
      parapetHex: '#dcc9ab',
      frameHex: '#3b2e22',
      glassTop: '#6da1c6',
      glassMid: '#294968',
      glassBot: '#16293d',
      arched: true,
      seed: 2,
    },
    // 2: Contemporary Compound White Stucco & Cedar Wood Slats (Sodic / Emaar)
    {
      wallHex: '#eef0f2',
      stoneAccentHex: '#dfe4ea',
      corniceHex: '#ffffff',
      parapetHex: '#e2e6eb',
      frameHex: '#1e293b',
      glassTop: '#8cc9e8',
      glassMid: '#2f5a7e',
      glassBot: '#182f46',
      woodFin: true,
      seed: 3,
    },
    // 3: Warm Desert Sandstone & Terracotta Modern Villa
    {
      wallHex: '#e3c7a8',
      stoneAccentHex: '#d2b08d',
      corniceHex: '#f7ecdf',
      parapetHex: '#d8b997',
      frameHex: '#2c221b',
      glassTop: '#76aacb',
      glassMid: '#2b4d6d',
      glassBot: '#172a3e',
      seed: 4,
    },
    // 4: Modern Mixed-Use Architectural Cool Limestone & Slate
    {
      wallHex: '#dde3e9',
      stoneAccentHex: '#cbd4de',
      corniceHex: '#f8fafc',
      parapetHex: '#ced7e0',
      frameHex: '#1e293b',
      glassTop: '#7dd3fc',
      glassMid: '#26537a',
      glassBot: '#122a40',
      seed: 5,
    },
  ];

  const facades = specs.map((s) => buildPbrFacadeMaterial(s, disposables));
  const civicFacade = buildPbrFacadeMaterial(
    {
      wallHex: '#dce4ef',
      stoneAccentHex: '#c8d5e6',
      corniceHex: '#f1f5f9',
      parapetHex: '#cbd5e1',
      frameHex: '#1e3a5f',
      glassTop: '#7dd3fc',
      glassMid: '#2e5d87',
      glassBot: '#17314a',
      seed: 6,
    },
    disposables
  );

  const commercialPlinth = buildCommercialPlinthPbr(disposables);
  const villaPlinth = buildVillaGroundPbr(disposables);
  const roofMat = buildRoofTerracePbr(disposables);

  const parapetMats = specs.map((s) => {
    const m = new THREE.MeshStandardMaterial({ color: s.parapetHex, roughness: 0.78, metalness: 0.04 });
    disposables.push(m);
    return m;
  });

  const corniceMat = new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.56, metalness: 0.04 });
  const pilasterMat = new THREE.MeshStandardMaterial({ color: '#dfd2bc', roughness: 0.72, metalness: 0.05 });
  const darkFrameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.34, metalness: 0.78 });
  const glassRailMat = new THREE.MeshPhysicalMaterial({
    color: '#93d5f7',
    roughness: 0.09,
    metalness: 0.14,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.66,
  });
  const pergolaWoodMat = new THREE.MeshStandardMaterial({ color: '#7c4718', roughness: 0.76 });
  const hvacMetalMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.48, metalness: 0.55 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: '#1d7a46', roughness: 0.85 });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#d97706',
    emissiveIntensity: 0.9,
    roughness: 0.28,
  });
  const emeraldTrimMat = new THREE.MeshStandardMaterial({
    color: '#10b981',
    emissive: '#059669',
    emissiveIntensity: 0.7,
    roughness: 0.32,
  });
  const redTrimMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#b91c1c',
    emissiveIntensity: 0.85,
    roughness: 0.32,
  });

  disposables.push(
    corniceMat,
    pilasterMat,
    darkFrameMat,
    glassRailMat,
    pergolaWoodMat,
    hvacMetalMat,
    shrubMat,
    goldTrimMat,
    emeraldTrimMat,
    redTrimMat
  );

  return {
    facades,
    civicFacade,
    commercialPlinth,
    villaPlinth,
    roofMat,
    parapetMats,
    corniceMat,
    pilasterMat,
    darkFrameMat,
    glassRailMat,
    pergolaWoodMat,
    hvacMetalMat,
    shrubMat,
    goldTrimMat,
    emeraldTrimMat,
    redTrimMat,
    emissiveMaterials: [...facades, civicFacade, commercialPlinth, villaPlinth],
    disposables,
  };
}

// ==================== PROCEDURAL ATMOSPHERIC SKY DOME (100% OFFLINE) ====================

export function createAtmosphericSkyTexture(mode: ArchSunMode): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (mode === 'morning') {
    g.addColorStop(0, '#0c4a6e');
    g.addColorStop(0.42, '#38bdf8');
    g.addColorStop(0.62, '#bae6fd');
    g.addColorStop(0.75, '#fef3c7');
    g.addColorStop(1, '#1e293b');
  } else if (mode === 'noon') {
    g.addColorStop(0, '#0369a1');
    g.addColorStop(0.45, '#38bdf8');
    g.addColorStop(0.68, '#dbeafe');
    g.addColorStop(1, '#334155');
  } else if (mode === 'night') {
    g.addColorStop(0, '#020617');
    g.addColorStop(0.45, '#0b1630');
    g.addColorStop(0.66, '#172a4f');
    g.addColorStop(0.78, '#1e293b');
    g.addColorStop(1, '#090e1a');
  } else {
    // Golden Hour (default — dramatic Egyptian ArchViz atmosphere!)
    g.addColorStop(0, '#0f2744');
    g.addColorStop(0.36, '#1e4670');
    g.addColorStop(0.56, '#7c5368');
    g.addColorStop(0.68, '#e88b58');
    g.addColorStop(0.75, '#fcd34d');
    g.addColorStop(1, '#182232');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Soft volumetric sky clouds (or subtle stars in night mode)
  if (mode === 'night') {
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.35 + (i % 5) * 0.14})`;
      ctx.fillRect((i * 73) % 512, (i * 29) % 125, 1.5, 1.5);
    }
  } else {
    for (let i = 0; i < 14; i++) {
      const cx = (i * 89 + 40) % 512;
      const cy = 62 + ((i * 23) % 58);
      const rad = 26 + (i % 4) * 14;
      const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      cg.addColorStop(0, mode === 'golden' ? 'rgba(254, 215, 170, 0.26)' : 'rgba(255, 255, 255, 0.28)');
      cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad * 1.9, rad * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
