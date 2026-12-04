export const DEFAULT_ROI = {
  x: 0.65,
  y: 0.45,
  w: 0.25,
  h: 0.12
};

const SEG7_TABLE = [
  { pat: [1, 1, 1, 1, 1, 1, 0], ch: '0' },
  { pat: [0, 1, 1, 0, 0, 0, 0], ch: '1' },
  { pat: [1, 1, 0, 1, 1, 0, 1], ch: '2' },
  { pat: [1, 1, 1, 1, 0, 0, 1], ch: '3' },
  { pat: [0, 1, 1, 0, 0, 1, 1], ch: '4' },
  { pat: [1, 0, 1, 1, 0, 1, 1], ch: '5' },
  { pat: [1, 0, 1, 1, 1, 1, 1], ch: '6' },
  { pat: [1, 1, 1, 0, 0, 0, 0], ch: '7' },
  { pat: [1, 1, 1, 0, 0, 1, 0], ch: '7' },
  { pat: [1, 1, 1, 1, 1, 1, 1], ch: '8' },
  { pat: [1, 1, 1, 1, 0, 1, 1], ch: '9' }
];

let tesseractLoadPromise = null;

function loadTesseractOnline() {
  if (typeof window.Tesseract !== 'undefined') return Promise.resolve(window.Tesseract);
  if (!navigator.onLine) return Promise.resolve(null);
  if (tesseractLoadPromise) return tesseractLoadPromise;

  tesseractLoadPromise = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    s.async = true;
    s.onload = () => resolve(window.Tesseract || null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return tesseractLoadPromise;
}

export function clampRoi(roi = DEFAULT_ROI) {
  const w = Math.min(0.6, Math.max(0.1, Number(roi.w) || DEFAULT_ROI.w));
  const h = Math.min(0.35, Math.max(0.06, Number(roi.h) || DEFAULT_ROI.h));
  const x = Math.min(1 - w, Math.max(0, Number(roi.x) ?? DEFAULT_ROI.x));
  const y = Math.min(1 - h, Math.max(0, Number(roi.y) ?? DEFAULT_ROI.y));
  return { x: +x.toFixed(2), y: +y.toFixed(2), w: +w.toFixed(2), h: +h.toFixed(2) };
}

export function buildOdoCropCanvas(canvas, roi = DEFAULT_ROI) {
  const r = clampRoi(roi);
  const padX = Math.max(0, r.x - 0.01);
  const padY = Math.max(0, r.y - 0.02);
  const padW = Math.min(1 - padX, r.w + 0.03);
  const padH = Math.min(1 - padY, r.h + 0.04);

  const sx = Math.round(canvas.width * padX);
  const sy = Math.round(canvas.height * padY);
  const sw = Math.max(20, Math.round(canvas.width * padW));
  const sh = Math.max(16, Math.round(canvas.height * padH));

  const crop = document.createElement('canvas');
  crop.width = sw * 2;
  crop.height = sh * 2;
  crop.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
  return crop;
}

export function buildOdoCropDataUrl(canvas, roi = DEFAULT_ROI) {
  return buildOdoCropCanvas(canvas, roi).toDataURL('image/jpeg', 0.9);
}

function findColumnSegments(bw, sw, by1, by2, minColSum) {
  const segsX = [];
  let inX = false;
  let sxStart = 0;
  for (let x = 0; x < sw; x++) {
    let colSum = 0;
    for (let y = by1; y <= by2; y++) colSum += bw[y * sw + x];
    if (colSum >= minColSum && !inX) {
      inX = true;
      sxStart = x;
    } else if (colSum < minColSum && inX) {
      inX = false;
      if (x - sxStart >= 4) segsX.push([sxStart, x - 1]);
    }
  }
  if (inX && sw - sxStart >= 4) segsX.push([sxStart, sw - 1]);
  return segsX;
}

function decodeWithThreshold(gray, integ, sw, sh, threshFactor) {
  const w1 = sw + 1;
  const r = 12;
  const bw = new Uint8Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    const y1 = Math.max(0, y - r);
    const y2 = Math.min(sh - 1, y + r);
    for (let x = 0; x < sw; x++) {
      const x1 = Math.max(0, x - r);
      const x2 = Math.min(sw - 1, x + r);
      const cnt = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum = integ[(y2 + 1) * w1 + (x2 + 1)] - integ[y1 * w1 + (x2 + 1)] - integ[(y2 + 1) * w1 + x1] + integ[y1 * w1 + x1];
      bw[y * sw + x] = gray[y * sw + x] < (sum / cnt) * threshFactor ? 1 : 0;
    }
  }

  // Mask out tall dark plastic bezel/frame columns (>55% of crop height)
  for (let x = 0; x < sw; x++) {
    let colTotal = 0;
    for (let y = 0; y < sh; y++) colTotal += bw[y * sw + x];
    if (colTotal > sh * 0.55) {
      for (let y = 0; y < sh; y++) bw[y * sw + x] = 0;
    }
  }

  const rowCounts = new Int32Array(sh);
  let maxR = 0;
  for (let y = 0; y < sh; y++) {
    let s = 0;
    for (let x = 0; x < sw; x++) s += bw[y * sw + x];
    rowCounts[y] = s;
    if (s > maxR) maxR = s;
  }
  if (maxR === 0) return null;

  const bands = [];
  let inB = false;
  let bStart = 0;
  const rowMin = Math.max(3, Math.floor(maxR * 0.15));
  for (let y = 0; y < sh; y++) {
    if (rowCounts[y] >= rowMin && !inB) {
      inB = true;
      bStart = y;
    } else if (rowCounts[y] < rowMin && inB) {
      inB = false;
      bands.push([bStart, y - 1]);
    }
  }
  if (inB) bands.push([bStart, sh - 1]);
  if (!bands.length) return null;

  const validBands = bands.filter((b) => b[1] - b[0] >= 12 && b[1] - b[0] <= 60);
  const pickList = validBands.length ? validBands : bands;
  let bestBand = pickList[0];
  let bestScore = -1;
  for (const b of pickList) {
    let sc = 0;
    for (let y = b[0]; y <= b[1]; y++) sc += rowCounts[y];
    if (sc > bestScore) {
      bestScore = sc;
      bestBand = b;
    }
  }
  const [by1, by2] = bestBand;
  const bandH = by2 - by1 + 1;

  let segsX = findColumnSegments(bw, sw, by1, by2, 3);
  if (segsX.length < 5) {
    segsX = findColumnSegments(bw, sw, by1, by2, 2);
  }

  const digits = [];
  for (const [rawX1, rawX2] of segsX) {
    const x1 = rawX1;
    let x2 = rawX2;
    let bwW = x2 - x1 + 1;
    if (bwW > Math.max(38, sw * 0.18)) continue;

    let ty1 = by2;
    let ty2 = by1;
    for (let y = by1; y <= by2; y++) {
      for (let x = x1; x <= x2; x++) {
        if (bw[y * sw + x]) {
          if (y < ty1) ty1 = y;
          if (y > ty2) ty2 = y;
        }
      }
    }
    const bh = ty2 - ty1 + 1;
    if (bh < Math.max(13, Math.floor(bandH * 0.55))) continue;

    // Trim touching trailing text (such as "km" touching the decimal digit)
    if (bwW > bh * 0.68) {
      const midLo = x1 + Math.floor(bh * 0.45);
      const midHi = Math.min(x2 - 2, x1 + Math.floor(bh * 0.72));
      if (midHi > midLo) {
        let bestSplit = x2;
        let minCol = Infinity;
        for (let xx = midLo; xx <= midHi; xx++) {
          let cs = 0;
          for (let y = by1; y <= by2; y++) cs += bw[y * sw + xx];
          if (cs < minCol) {
            minCol = cs;
            bestSplit = xx;
          }
        }
        x2 = bestSplit;
        bwW = x2 - x1 + 1;
      }
    }

    if (bwW / bh < 0.36) {
      digits.push('1');
      continue;
    }

    const dens = (rx1, ry1, rx2, ry2, skew) => {
      let cnt = 0;
      let tot = 0;
      const px1 = Math.floor(x1 + (rx1 + skew) * bwW);
      const px2 = Math.floor(x1 + (rx2 + skew) * bwW);
      const py1 = Math.floor(ty1 + ry1 * bh);
      const py2 = Math.floor(ty1 + ry2 * bh);
      for (let y = Math.max(ty1, py1); y <= Math.min(ty2, py2); y++) {
        for (let x = Math.max(x1, px1); x <= Math.min(x2, px2); x++) {
          tot++;
          cnt += bw[y * sw + x];
        }
      }
      return tot > 0 ? cnt / tot : 0;
    };

    const p = [
      dens(0.25, 0.0, 0.8, 0.16, 0.08) > 0.24 ? 1 : 0,
      dens(0.72, 0.14, 0.96, 0.46, 0.05) > 0.24 ? 1 : 0,
      dens(0.71, 0.54, 0.95, 0.86, -0.05) > 0.24 ? 1 : 0,
      dens(0.12, 0.84, 0.62, 1.0, -0.08) > 0.26 ? 1 : 0,
      dens(0.04, 0.54, 0.27, 0.86, -0.05) > 0.24 ? 1 : 0,
      dens(0.05, 0.14, 0.28, 0.46, 0.05) > 0.24 ? 1 : 0,
      dens(0.22, 0.42, 0.78, 0.58, 0.0) > 0.24 ? 1 : 0
    ];

    let matchCh = null;
    let bestDist = 99;
    for (const entry of SEG7_TABLE) {
      let dist = 0;
      for (let idx = 0; idx < 7; idx++) if (entry.pat[idx] !== p[idx]) dist++;
      if (dist < bestDist) {
        bestDist = dist;
        matchCh = entry.ch;
      }
      if (dist === 0) break;
    }
    if (matchCh && bestDist <= 1) digits.push(matchCh);
  }

  if (digits.length >= 5) {
    const joined = digits.slice(0, 6).join('');
    const formatted = joined.length === 6 ? `${joined.slice(0, 5)}.${joined.slice(5)}` : joined;
    const num = parseFloat(formatted);
    if (!Number.isNaN(num)) return num;
  }
  return null;
}

export function decode7SegRegion(canvas, latestOdo = 0, roi = DEFAULT_ROI) {
  const r = clampRoi(roi);
  const sx = Math.round(canvas.width * r.x);
  const sy = Math.round(canvas.height * r.y);
  const sw = Math.max(24, Math.round(canvas.width * r.w));
  const sh = Math.max(16, Math.round(canvas.height * r.h));

  const c = document.createElement('canvas');
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d');
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  const d = ctx.getImageData(0, 0, sw, sh).data;

  const gray = new Uint8Array(sw * sh);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    gray[p] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
  }

  const w1 = sw + 1;
  const integ = new Int32Array(w1 * (sh + 1));
  for (let y = 0; y < sh; y++) {
    let rowSum = 0;
    for (let x = 0; x < sw; x++) {
      rowSum += gray[y * sw + x];
      integ[(y + 1) * w1 + (x + 1)] = integ[y * w1 + (x + 1)] + rowSum;
    }
  }

  let fallback = null;
  for (const factor of [0.86, 0.82, 0.90]) {
    const val = decodeWithThreshold(gray, integ, sw, sh, factor);
    if (val !== null) {
      if (fallback === null) fallback = val;
      if (latestOdo <= 0 || (val >= latestOdo && val <= latestOdo + 3000)) {
        return val;
      }
    }
  }
  return fallback;
}

export async function detectOdoFromCanvas(canvas, latestOdo = 0, roi = DEFAULT_ROI) {
  const crop = buildOdoCropCanvas(canvas, roi);
  const odoPreviewUrl = crop.toDataURL('image/jpeg', 0.9);
  const seg7Val = decode7SegRegion(canvas, latestOdo, roi);
  const inRange = seg7Val !== null && (latestOdo <= 0 || (seg7Val >= latestOdo && seg7Val <= latestOdo + 3000));
  if (inRange) {
    return { odo: seg7Val, odoPreviewUrl };
  }

  // Lazy online-only Tesseract fallback if pure-JS 7-segment reader missed
  if (navigator.onLine) {
    try {
      const tess = await loadTesseractOnline();
      if (tess) {
        const res = await tess.recognize(crop, 'eng', {
          tessedit_char_whitelist: '0123456789.'
        });
        const text = res?.data?.text || '';
        const lines = text.split(/\r?\n/).map((l) => l.replace(/[^0-9.]/g, '')).filter(Boolean);
        for (const line of lines) {
          if (line === '1000') continue;
          const m = line.match(/(\d{4,6}(?:\.\d)?)/);
          if (m) {
            let val = m[1];
            if (!val.includes('.') && val.length === 6) {
              val = `${val.slice(0, 5)}.${val.slice(5)}`;
            }
            const num = parseFloat(val);
            if (!Number.isNaN(num) && (latestOdo <= 0 || (num >= latestOdo && num <= latestOdo + 3000))) {
              return { odo: num, odoPreviewUrl };
            }
          }
        }
      }
    } catch (err) {
      // Ignore Tesseract network/worker errors offline
    }
  }

  return { odo: seg7Val, odoPreviewUrl };
}
