/**
 * 100% Offline Client-Side Computer Vision Analyzer for Field Inspections
 *  1) 64-bit Perceptual Difference Hash (dHash): 9x8 grayscale luminance gradient fingerprint
 *     that detects visually duplicate listing/inspection photos even after resizing or JPEG re-encoding.
 *  2) Pixel-Level Architectural Finishing Classifier: evaluates luminance distribution, HSV terracotta/brick
 *     hue density, grey cement ratio, and Sobel texture edges to classify finishing automatically.
 */

export interface PhotoVisionAnalysis {
  dhash: string; // 16 hex chars (64-bit perceptual fingerprint)
  predictedFinishing: 'سوبر لوكس' | 'تشطيب كامل' | 'نصف تشطيب' | 'طوب أحمر';
  confidencePct: number;
  metrics: {
    brightnessPct: number;
    warmLuxuryPct: number;
    rawBrickPct: number;
    cementGreyPct: number;
    edgeRoughnessPct: number;
  };
  summaryArabic: string;
}

export function hammingDistanceHex(hashA: string, hashB: string): number {
  if (hashA.length !== hashB.length) return 64;
  let dist = 0;
  for (let i = 0; i < hashA.length; i++) {
    let x = parseInt(hashA[i], 16) ^ parseInt(hashB[i], 16);
    while (x > 0) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

export async function analyzePropertyPhoto(dataUrl: string): Promise<PhotoVisionAnalysis> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('تعذر قراءة الصورة للتحليل البصري'));
    el.src = dataUrl;
  });

  // 1. Compute Exact 64-bit Perceptual Difference Hash (9x8 grayscale grid)
  const hashCanvas = document.createElement('canvas');
  hashCanvas.width = 9;
  hashCanvas.height = 8;
  const hCtx = hashCanvas.getContext('2d')!;
  hCtx.drawImage(img, 0, 0, 9, 8);
  const hData = hCtx.getImageData(0, 0, 9, 8).data;

  const gray9x8: number[] = [];
  for (let i = 0; i < hData.length; i += 4) {
    gray9x8.push(0.299 * hData[i] + 0.587 * hData[i + 1] + 0.114 * hData[i + 2]);
  }

  let bitStr = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const left = gray9x8[y * 9 + x];
      const right = gray9x8[y * 9 + x + 1];
      bitStr += left > right ? '1' : '0';
    }
  }
  let dhash = '';
  for (let i = 0; i < 64; i += 4) {
    dhash += parseInt(bitStr.slice(i, i + 4), 2).toString(16);
  }

  // 2. Pixel-Level Surface, Hue & Sobel Edge Texture Classification (64x64)
  const W = 64;
  const H = 64;
  const featCanvas = document.createElement('canvas');
  featCanvas.width = W;
  featCanvas.height = H;
  const fCtx = featCanvas.getContext('2d')!;
  fCtx.drawImage(img, 0, 0, W, H);
  const px = fCtx.getImageData(0, 0, W, H).data;

  let lumSum = 0;
  let warmLuxury = 0;
  let rawBrick = 0;
  let cementGrey = 0;
  const lumGrid = new Float32Array(W * H);

  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    lumGrid[p] = lum;
    lumSum += lum;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

    // Terracotta / exposed red brick signature (high red dominance, warm low-mid brightness)
    if (r > 115 && r > g * 1.28 && r > b * 1.48 && g < 145) {
      rawBrick++;
    } else if (lum >= 180 && sat <= 0.22 && r >= b - 8) {
      // Bright marble / porcelain / gypsum smooth luxury lighting
      warmLuxury++;
    } else if (sat <= 0.12 && lum >= 75 && lum <= 165) {
      // Unpainted concrete / grey plaster
      cementGrey++;
    }
  }

  // Sobel gradient roughness (exposed brickwork / unfinished mortar has high micro-edge density)
  let edgeAccum = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const gx =
        -lumGrid[(y - 1) * W + (x - 1)] +
        lumGrid[(y - 1) * W + (x + 1)] -
        2 * lumGrid[y * W + (x - 1)] +
        2 * lumGrid[y * W + (x + 1)] -
        lumGrid[(y + 1) * W + (x - 1)] +
        lumGrid[(y + 1) * W + (x + 1)];
      const gy =
        -lumGrid[(y - 1) * W + (x - 1)] -
        2 * lumGrid[(y - 1) * W + x] -
        lumGrid[(y - 1) * W + (x + 1)] +
        lumGrid[(y + 1) * W + (x - 1)] +
        2 * lumGrid[(y + 1) * W + x] +
        lumGrid[(y + 1) * W + (x + 1)];
      if (Math.hypot(gx, gy) > 85) edgeAccum++;
    }
  }

  const totalPx = W * H;
  const brightnessPct = Math.round((lumSum / totalPx / 255) * 100);
  const warmLuxuryPct = Math.round((warmLuxury / totalPx) * 100);
  const rawBrickPct = Math.round((rawBrick / totalPx) * 100);
  const cementGreyPct = Math.round((cementGrey / totalPx) * 100);
  const edgeRoughnessPct = Math.round((edgeAccum / ((W - 2) * (H - 2))) * 100);

  let predictedFinishing: PhotoVisionAnalysis['predictedFinishing'] = 'تشطيب كامل';
  let confidencePct = 82;
  let summaryArabic = 'أسطح مطلية متجانسة وإضاءة متوازنة تتسق مع مستوى «تشطيب كامل».';

  if (rawBrickPct >= 22) {
    predictedFinishing = 'طوب أحمر';
    confidencePct = Math.min(95, 76 + Math.round(rawBrickPct * 0.45));
    summaryArabic = `رصد طيف الطوب الأحمر المكشوف (${rawBrickPct}%) وخشونة حواف عالية (${edgeRoughnessPct}%) ← تصنيف «طوب أحمر».`;
  } else if (cementGreyPct >= 38 && warmLuxuryPct < 24) {
    predictedFinishing = 'نصف تشطيب';
    confidencePct = Math.min(93, 74 + Math.round(cementGreyPct * 0.32));
    summaryArabic = `غلبة مسطحات المحارة والخرسانة الرمادية (${cementGreyPct}%) مع انخفاض الإضاءة الرخامية ← تصنيف «نصف تشطيب».`;
  } else if (warmLuxuryPct >= 34 && brightnessPct >= 62 && rawBrickPct < 8) {
    predictedFinishing = 'سوبر لوكس';
    confidencePct = Math.min(94, 78 + Math.round((warmLuxuryPct - 20) * 0.35));
    summaryArabic = `سطوع وإضاءة معمارية مرتفعة (${brightnessPct}%) مع مسطحات رخامية/جبسية ناعمة (${warmLuxuryPct}%) ← تصنيف «سوبر لوكس».`;
  }

  return {
    dhash,
    predictedFinishing,
    confidencePct,
    metrics: {
      brightnessPct,
      warmLuxuryPct,
      rawBrickPct,
      cementGreyPct,
      edgeRoughnessPct,
    },
    summaryArabic,
  };
}

/**
 * Generates realistic offline architectural inspection sample canvases for live Jury CV demonstration.
 */
export function generateSyntheticFieldSamplePhoto(style: 'superlux' | 'semifinish' | 'redbrick'): string {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 150;
  const ctx = c.getContext('2d')!;

  if (style === 'superlux') {
    const grad = ctx.createLinearGradient(0, 0, 240, 150);
    grad.addColorStop(0, '#f8f5ef');
    grad.addColorStop(0.55, '#ede7dc');
    grad.addColorStop(1, '#d9cfc0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 240, 150);
    // Warm gypsum cove lighting + polished porcelain floor reflections
    ctx.fillStyle = '#fff9ec';
    ctx.fillRect(18, 12, 204, 18);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(22, 27, 196, 3);
    ctx.fillStyle = '#d4c8b8';
    ctx.fillRect(0, 102, 240, 48);
    ctx.strokeStyle = '#e5dccd';
    ctx.lineWidth = 1.5;
    for (let x = 30; x < 240; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 102);
      ctx.lineTo(x - 16, 150);
      ctx.stroke();
    }
  } else if (style === 'semifinish') {
    ctx.fillStyle = '#8b9096';
    ctx.fillRect(0, 0, 240, 150);
    ctx.fillStyle = '#73787e';
    ctx.fillRect(0, 105, 240, 45);
    ctx.fillStyle = '#9ea4aa';
    for (let i = 0; i < 180; i++) {
      ctx.fillRect((i * 37) % 240, (i * 53) % 150, 6, 4);
    }
    ctx.fillStyle = '#475569';
    ctx.fillRect(150, 32, 58, 52);
  } else {
    ctx.fillStyle = '#b4482a';
    ctx.fillRect(0, 0, 240, 150);
    ctx.strokeStyle = '#6b5b52';
    ctx.lineWidth = 2;
    for (let y = 0; y < 150; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(240, y);
      ctx.stroke();
      const off = (y / 14) % 2 === 0 ? 0 : 16;
      for (let x = off; x < 240; x += 32) {
        ctx.fillStyle = (x + y) % 3 === 0 ? '#9e381e' : '#c25232';
        ctx.fillRect(x + 1, y + 1, 30, 12);
      }
    }
  }
  return c.toDataURL('image/jpeg', 0.88);
}
