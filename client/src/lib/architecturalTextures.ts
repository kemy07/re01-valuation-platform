import * as THREE from 'three';

/**
 * High-Resolution Procedural Architectural Facade & Urban Material Generator
 * 100% offline — creates realistic glass curtain walls, residential window balconies,
 * sandstone villa facades, commercial storefronts, and marked asphalt roads via CanvasTexture.
 */

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createTowerFacadeTexture(
  palette: 'emerald' | 'sapphire' | 'gold' | 'crimson',
  isNight: boolean,
  floors: number,
  cols = 6
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);

  const bgColors = {
    emerald: isNight ? '#0a222b' : '#164e63',
    sapphire: isNight ? '#0c1b33' : '#1e3a5f',
    gold: isNight ? '#241b0d' : '#57421c',
    crimson: isNight ? '#2a0f18' : '#5c1d2e',
  };
  const mullion = isNight ? '#1e293b' : '#94a3b8';

  // Reflective glass gradient base
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, bgColors[palette]);
  grad.addColorStop(0.5, isNight ? '#0d1b2a' : '#2a6f8a');
  grad.addColorStop(1, bgColors[palette]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const rows = Math.max(4, Math.min(18, floors));
  const rowH = 512 / rows;
  const colW = 512 / cols;

  // Deterministic lit office windows
  let seed = floors * 31 + cols * 17;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Floor slab spandrel band
    ctx.fillStyle = isNight ? '#0b1320' : '#cbd5e1';
    ctx.fillRect(0, y, 512, rowH * 0.22);

    for (let col = 0; col < cols; col++) {
      const x = col * colW;
      const litChance = isNight ? 0.58 : 0.22;
      const lit = rnd() < litChance;
      const wx = x + 4;
      const wy = y + rowH * 0.26;
      const ww = colW - 8;
      const wh = rowH * 0.68;

      if (lit) {
        const wGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wGrad.addColorStop(0, isNight ? '#fef08a' : '#bae6fd');
        wGrad.addColorStop(1, isNight ? '#f59e0b' : '#7dd3fc');
        ctx.fillStyle = wGrad;
      } else {
        ctx.fillStyle = isNight ? 'rgba(15, 35, 58, 0.85)' : 'rgba(56, 189, 248, 0.22)';
      }
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle diagonal glass highlight
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + ww * 0.55, wy);
      ctx.lineTo(wx, wy + wh * 0.65);
      ctx.closePath();
      ctx.fill();

      // Vertical mullion
      ctx.fillStyle = mullion;
      ctx.fillRect(x, y, 3, rowH);
    }
  }

  return finalizeTexture(c, 1, 1);
}

export function createResidentialFacadeTexture(
  tone: 'sandstone' | 'ivory' | 'warmgray',
  isNight: boolean,
  floors: number,
  cols = 5
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);

  const wallColor =
    tone === 'sandstone'
      ? isNight
        ? '#5b5347'
        : '#dfd5c5'
      : tone === 'ivory'
        ? isNight
          ? '#525866'
          : '#e7e5e0'
        : isNight
          ? '#444e5e'
          : '#d2dae2';

  const slabColor = isNight ? '#334155' : '#f8fafc';
  const railColor = isNight ? '#1e293b' : '#475569';

  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 512, 512);

  const rows = Math.max(3, Math.min(16, floors));
  const rowH = 512 / rows;
  const colW = 512 / cols;

  let seed = floors * 73 + cols * 19;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;

    // Architectural concrete slab cornice
    ctx.fillStyle = slabColor;
    ctx.fillRect(0, y, 512, Math.max(4, rowH * 0.14));

    // Shadow under cornice
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y + Math.max(4, rowH * 0.14), 512, Math.max(2, rowH * 0.06));

    for (let col = 0; col < cols; col++) {
      const x = col * colW;
      const isBalcony = col === 1 || col === cols - 2;
      const lit = rnd() < (isNight ? 0.62 : 0.18);

      const wx = x + colW * 0.14;
      const wy = y + rowH * 0.24;
      const ww = colW * 0.72;
      const wh = rowH * 0.56;

      // Window frame
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Window glass
      ctx.fillStyle = lit
        ? isNight
          ? '#fde68a'
          : '#e0f2fe'
        : isNight
          ? '#172538'
          : '#334e68';
      ctx.fillRect(wx, wy, ww, wh);

      // Center sash bar
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);

      // Balcony glass & metal handrail on balcony bays
      if (isBalcony) {
        const by = wy + wh * 0.55;
        ctx.fillStyle = isNight ? 'rgba(20, 184, 166, 0.25)' : 'rgba(15, 118, 110, 0.22)';
        ctx.fillRect(wx - 5, by, ww + 10, rowH * 0.34);
        ctx.fillStyle = railColor;
        ctx.fillRect(wx - 5, by, ww + 10, 3);
      }
    }
  }

  return finalizeTexture(c, 1, 1);
}

export function createCommercialPodiumTexture(isNight: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = isNight ? '#111827' : '#334155';
  ctx.fillRect(0, 0, 512, 256);

  // Illuminated retail shopfronts
  const shops = 4;
  const sw = 512 / shops;
  for (let i = 0; i < shops; i++) {
    const x = i * sw + 10;
    const grad = ctx.createLinearGradient(x, 40, x, 240);
    grad.addColorStop(0, isNight ? '#fbbf24' : '#fef3c7');
    grad.addColorStop(1, isNight ? '#b45309' : '#bae6fd');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 48, sw - 20, 196);

    // Shop signboard
    ctx.fillStyle = i % 2 === 0 ? '#0f766e' : '#d97706';
    ctx.fillRect(x, 14, sw - 20, 24);
  }
  return finalizeTexture(c, 1, 1);
}

export function createRoadTexture(isNight: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = isNight ? '#161f2e' : '#334155';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt aggregate speckles
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 400; i++) {
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 2, 2);
  }

  // Sidewalk edges
  ctx.fillStyle = isNight ? '#334155' : '#94a3b8';
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillRect(0, 244, 256, 12);

  // Double amber center divider
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 122, 256, 3);
  ctx.fillRect(0, 131, 256, 3);

  // Dashed white lane dividers
  ctx.fillStyle = '#e2e8f0';
  for (let x = 10; x < 256; x += 48) {
    ctx.fillRect(x, 64, 24, 3);
    ctx.fillRect(x, 189, 24, 3);
  }

  return finalizeTexture(c, 10, 1);
}

export function createGroundPavingTexture(isNight: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = isNight ? '#0e1726' : '#cfd6de';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural limestone paver blocks (replaces cartoonish wireframe grid!)
  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const shade = ((x / tile + y / tile) % 2 === 0) ? 0.025 : -0.02;
      ctx.fillStyle = isNight
        ? `rgba(148,163,184,${0.04 + Math.max(0, shade)})`
        : `rgba(255,255,255,${0.2 + shade})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }
  return finalizeTexture(c, 18, 16);
}

export function createGrassTexture(isNight: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = isNight ? '#0d3b2c' : '#2d7a47';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0
      ? (isNight ? 'rgba(16,185,129,0.08)' : 'rgba(134,239,172,0.16)')
      : 'rgba(6,78,59,0.14)';
    ctx.fillRect(x, y, 3, 2);
  }
  return finalizeTexture(c, 6, 4);
}

export function createSchoolOrUnivTexture(isUniversity: boolean, isNight: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = isUniversity ? (isNight ? '#4c463a' : '#e8dcc8') : isNight ? '#3e4c5e' : '#e2e8f0';
  ctx.fillRect(0, 0, 512, 256);

  // Accent cornice frieze
  ctx.fillStyle = isUniversity ? '#b45309' : '#0284c7';
  ctx.fillRect(0, 0, 512, 26);

  const cols = 8;
  const cw = 512 / cols;
  for (let r = 0; r < 3; r++) {
    const y = 38 + r * 70;
    for (let col = 0; col < cols; col++) {
      const x = col * cw + 10;
      ctx.fillStyle = isNight ? '#fde68a' : '#0f4c75';
      ctx.fillRect(x, y, cw - 20, 48);
      if (isUniversity) {
        // Arched university window top
        ctx.beginPath();
        ctx.arc(x + (cw - 20) / 2, y, (cw - 20) / 2, Math.PI, 0);
        ctx.fill();
      }
    }
  }
  return finalizeTexture(c, 1, 1);
}
