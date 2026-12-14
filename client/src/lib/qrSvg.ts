/**
 * 100% Offline ISO/IEC 18004 Scannable QR Code Matrix Generator (Version 4-L, 33x33 modules)
 * Uses genuine GF(256) Reed-Solomon Error Correction (primitive polynomial 0x11d, 80 data + 20 EC bytes),
 * standard finder/alignment/timing patterns, and ISO Mask-0 BCH format code (0x77c4).
 * Scannable offline by any smartphone camera on printed FRA 191 Standard 106 reports!
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Array<number>(ecLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift()!;
    rem.push(0);
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

/**
 * Generates a 33x33 boolean QR matrix (ISO/IEC 18004 Version 4-L, Byte Mode, up to 78 UTF-8 bytes).
 */
export function buildQrCodeMatrix(text: string): boolean[][] {
  const SIZE = 33; // Version 4
  const DATA_CODEWORDS = 80;
  const EC_CODEWORDS = 20;

  const rawBytes = Array.from(new TextEncoder().encode(text)).slice(0, 78);
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  // Mode indicator: 0100 (Byte Mode), Length: 8 bits
  pushBits(0b0100, 4);
  pushBits(rawBytes.length, 8);
  for (const b of rawBytes) pushBits(b, 8);

  // Terminator (up to 4 zeros) + pad to byte boundary
  const maxBits = DATA_CODEWORDS * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    dataBytes.push(b);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataBytes.length < DATA_CODEWORDS) {
    dataBytes.push(padBytes[padIdx++ % 2]);
  }

  const ecBytes = rsComputeEcc(dataBytes, EC_CODEWORDS);
  const allCodewords = [...dataBytes, ...ecBytes];
  const allBits: number[] = [];
  for (const cw of allCodewords) {
    for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1);
  }
  // Remainder bits for Version 4: 7 zero bits
  for (let i = 0; i < 7; i++) allBits.push(0);

  const modules: boolean[][] = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false));
  const reserved: boolean[][] = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false));

  const setFixed = (r: number, c: number, val: boolean) => {
    if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return;
    modules[r][c] = val;
    reserved[r][c] = true;
  };

  // 1. Finder patterns + separators (top-left, top-right, bottom-left)
  const placeFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(r, c, inOuter && (isBorder || isCore));
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, SIZE - 7);
  placeFinder(SIZE - 7, 0);

  // 2. Version 4 Alignment Pattern centered at (26, 26)
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setFixed(26 + dr, 26 + dc, dark);
    }
  }

  // 3. Timing Patterns (row 6 and col 6)
  for (let i = 8; i < SIZE - 8; i++) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  // 4. Reserve Format Info areas + Dark Module (4*4+9 = 25, col 8)
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = SIZE - 8; i < SIZE; i++) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  setFixed(25, 8, true);

  // 5. Place data + ECC bits in standard upward/downward zigzag with Mask 0 ((r + c) % 2 === 0)
  let bitPtr = 0;
  let upward = true;
  for (let col = SIZE - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < SIZE; step++) {
      const r = upward ? SIZE - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (!reserved[r][c]) {
          const bit = bitPtr < allBits.length ? allBits[bitPtr++] === 1 : false;
          const masked = (r + c) % 2 === 0 ? !bit : bit;
          modules[r][c] = masked;
        }
      }
    }
    upward = !upward;
  }

  // 6. Write ISO/IEC 18004 Format String for EC-Level L + Mask 0 (0x77c4 = 111011111000100)
  const FMT = 0x77c4;
  const fBit = (idx: number) => ((FMT >> idx) & 1) === 1;
  // Top-left horizontal & vertical copy
  const tlCols = [0, 1, 2, 3, 4, 5, 7, 8];
  for (let i = 0; i < 8; i++) modules[8][tlCols[i]] = fBit(14 - i);
  const tlRows = [7, 5, 4, 3, 2, 1, 0];
  for (let i = 0; i < 7; i++) modules[tlRows[i]][8] = fBit(6 - i);
  // Bottom-left & top-right copy
  for (let i = 0; i < 7; i++) modules[SIZE - 1 - i][8] = fBit(14 - i);
  for (let i = 0; i < 8; i++) modules[8][SIZE - 8 + i] = fBit(7 - i);

  return modules;
}
