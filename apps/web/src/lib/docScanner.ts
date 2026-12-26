export interface Point {
  x: number;
  y: number;
}

export type ScanFilter = "original" | "enhance" | "bw";

export interface CompressedScanResult {
  dataUrl: string;
  base64: string;
  mimeType: "image/jpeg";
  sizeBytes: number;
  width: number;
  height: number;
}

function defaultInsetCorners(width: number, height: number): [Point, Point, Point, Point] {
  const ix = Math.round(width * 0.06);
  const iy = Math.round(height * 0.06);
  return [
    { x: ix, y: iy },
    { x: width - ix, y: iy },
    { x: width - ix, y: height - iy },
    { x: ix, y: height - iy },
  ];
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Lightweight pure-TypeScript document corner detector using grayscale gradient thresholding.
 * Returns 4 ordered corner points: [topLeft, topRight, bottomRight, bottomLeft].
 * Falls back cleanly to a 6% inset quad when lighting/background is flat.
 */
export function detectDocumentCorners(
  canvas: HTMLCanvasElement
): [Point, Point, Point, Point] {
  const srcW = canvas.width;
  const srcH = canvas.height;
  if (srcW < 40 || srcH < 40) {
    return defaultInsetCorners(srcW, srcH);
  }

  // Downscale for fast edge detection on mobile CPUs
  const targetMax = 320;
  const scale = Math.min(1, targetMax / Math.max(srcW, srcH));
  const w = Math.max(24, Math.round(srcW * scale));
  const h = Math.max(24, Math.round(srcH * scale));

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const wctx = work.getContext("2d", { willReadFrequently: true });
  if (!wctx) return defaultInsetCorners(srcW, srcH);

  wctx.drawImage(canvas, 0, 0, w, h);
  const img = wctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    gray[i] = 0.299 * img[p] + 0.587 * img[p + 1] + 0.114 * img[p + 2];
  }

  const grad = new Float32Array(w * h);
  let sumGrad = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx = gray[idx + 1] - gray[idx - 1];
      const gy = gray[idx + w] - gray[idx - w];
      const mag = Math.hypot(gx, gy);
      grad[idx] = mag;
      sumGrad += mag;
      count++;
    }
  }

  const meanGrad = count > 0 ? sumGrad / count : 0;
  const threshold = Math.max(24, meanGrad * 2.1);

  let topLeft: Point | null = null;
  let topRight: Point | null = null;
  let bottomRight: Point | null = null;
  let bottomLeft: Point | null = null;

  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;
  let edgePoints = 0;

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      if (grad[y * w + x] < threshold) continue;
      edgePoints++;
      const s = x + y;
      const d = x - y;
      if (s < minSum) {
        minSum = s;
        topLeft = { x, y };
      }
      if (s > maxSum) {
        maxSum = s;
        bottomRight = { x, y };
      }
      if (d > maxDiff) {
        maxDiff = d;
        topRight = { x, y };
      }
      if (d < minDiff) {
        minDiff = d;
        bottomLeft = { x, y };
      }
    }
  }

  if (
    edgePoints < 40 ||
    !topLeft ||
    !topRight ||
    !bottomRight ||
    !bottomLeft
  ) {
    return defaultInsetCorners(srcW, srcH);
  }

  const inv = 1 / scale;
  const quad: [Point, Point, Point, Point] = [
    { x: Math.round(topLeft.x * inv), y: Math.round(topLeft.y * inv) },
    { x: Math.round(topRight.x * inv), y: Math.round(topRight.y * inv) },
    { x: Math.round(bottomRight.x * inv), y: Math.round(bottomRight.y * inv) },
    { x: Math.round(bottomLeft.x * inv), y: Math.round(bottomLeft.y * inv) },
  ];

  // Validate detected quad occupies a reasonable portion of the frame
  const avgW = (dist(quad[0], quad[1]) + dist(quad[3], quad[2])) / 2;
  const avgH = (dist(quad[0], quad[3]) + dist(quad[1], quad[2])) / 2;
  if (avgW < srcW * 0.25 || avgH < srcH * 0.25) {
    return defaultInsetCorners(srcW, srcH);
  }

  return quad;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

/**
 * Warps the selected 4-corner quad into a flat rectangular canvas using bilinear interpolation,
 * then applies the requested document enhancement filter.
 */
export function perspectiveCrop(
  sourceCanvas: HTMLCanvasElement,
  corners: [Point, Point, Point, Point],
  filter: ScanFilter
): HTMLCanvasElement {
  const [tl, tr, br, bl] = corners;
  const outW = Math.max(
    1,
    Math.min(1600, Math.round(Math.max(dist(tl, tr), dist(bl, br))))
  );
  const outH = Math.max(
    1,
    Math.min(1600, Math.round(Math.max(dist(tl, bl), dist(tr, br))))
  );

  const srcCtx = sourceCanvas.getContext("2d", { willReadFrequently: true });
  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext("2d", { willReadFrequently: true });

  if (!srcCtx || !outCtx) return outCanvas;

  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;
  const dstImg = outCtx.createImageData(outW, outH);
  const dst = dstImg.data;

  for (let y = 0; y < outH; y++) {
    const v = outH > 1 ? y / (outH - 1) : 0;
    const lx = tl.x + (bl.x - tl.x) * v;
    const ly = tl.y + (bl.y - tl.y) * v;
    const rx = tr.x + (br.x - tr.x) * v;
    const ry = tr.y + (br.y - tr.y) * v;

    for (let x = 0; x < outW; x++) {
      const u = outW > 1 ? x / (outW - 1) : 0;
      const sx = Math.min(srcW - 1, Math.max(0, Math.round(lx + (rx - lx) * u)));
      const sy = Math.min(srcH - 1, Math.max(0, Math.round(ly + (ry - ly) * u)));
      const sIdx = (sy * srcW + sx) * 4;
      const dIdx = (y * outW + x) * 4;

      let r = srcData[sIdx];
      let g = srcData[sIdx + 1];
      let b = srcData[sIdx + 2];

      if (filter === "enhance") {
        const contrast = 1.24;
        const brightness = 14;
        r = clampByte((r - 128) * contrast + 128 + brightness);
        g = clampByte((g - 128) * contrast + 128 + brightness);
        b = clampByte((b - 128) * contrast + 128 + brightness);
      } else if (filter === "bw") {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const bw = lum > 142 ? 255 : 22;
        r = bw;
        g = bw;
        b = bw;
      }

      dst[dIdx] = r;
      dst[dIdx + 1] = g;
      dst[dIdx + 2] = b;
      dst[dIdx + 3] = 255;
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  return outCanvas;
}

/**
 * Compresses the cropped canvas to JPEG (max 1600px, quality 0.82) for D1-safe storage.
 */
export function compressScanCanvas(
  canvas: HTMLCanvasElement,
  maxDim = 1600,
  quality = 0.82
): CompressedScanResult {
  const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
  const width = Math.max(1, Math.round(canvas.width * scale));
  const height = Math.max(1, Math.round(canvas.height * scale));

  let target = canvas;
  if (scale < 1) {
    target = document.createElement("canvas");
    target.width = width;
    target.height = height;
    const ctx = target.getContext("2d");
    ctx?.drawImage(canvas, 0, 0, width, height);
  }

  const dataUrl = target.toDataURL("image/jpeg", quality);
  const base64 = dataUrl.split(",")[1] || "";
  const sizeBytes = Math.floor((base64.length * 3) / 4);

  return {
    dataUrl,
    base64,
    mimeType: "image/jpeg",
    sizeBytes,
    width,
    height,
  };
}
