import jsQR from "jsqr";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface QrScanResult {
  raw: string;
  byteLength: number;
  fields: Array<{ key: string; value: string }>;
  location: {
    topLeftCorner: { x: number; y: number };
    topRightCorner: { x: number; y: number };
    bottomRightCorner: { x: number; y: number };
    bottomLeftCorner: { x: number; y: number };
  };
}

export const DEFAULT_BLUR_RECT: Rect = {
  x: 28,
  y: 96,
  w: 360,
  h: 196,
};

export const DEFAULT_QR_RECT: Rect = {
  x: 458,
  y: 112,
  w: 200,
  h: 200,
};

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export function drawCompositeCanvas(
  canvas: HTMLCanvasElement,
  baseCanvas: HTMLCanvasElement,
  options: {
    blurEnabled: boolean;
    blurRect: Rect;
    qrStripped: boolean;
    stripRect: Rect | null;
    highlightLocation?: QrScanResult["location"] | null;
  }
) {
  canvas.width = baseCanvas.width;
  canvas.height = baseCanvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(baseCanvas, 0, 0);

  if (options.blurEnabled) {
    const r = clampRect(options.blurRect, canvas.width, canvas.height);
    if (r.w > 4 && r.h > 4) {
      // Pixelate blur for reliable cross-browser rendering
      const pixelSize = 14;
      const smallW = Math.max(1, Math.floor(r.w / pixelSize));
      const smallH = Math.max(1, Math.floor(r.h / pixelSize));
      const tmp = document.createElement("canvas");
      tmp.width = smallW;
      tmp.height = smallH;
      const tCtx = tmp.getContext("2d");
      if (tCtx) {
        tCtx.drawImage(baseCanvas, r.x, r.y, r.w, r.h, 0, 0, smallW, smallH);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, smallW, smallH, r.x, r.y, r.w, r.h);
        ctx.restore();
      }
      ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = "#2563EB";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.setLineDash([]);

      ctx.fillStyle = "#0F172A";
      ctx.fillRect(r.x, Math.max(0, r.y - 22), 116, 20);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "600 11px Inter, system-ui, sans-serif";
      ctx.fillText("BLUR MASK (drag)", r.x + 8, Math.max(14, r.y - 8));
    }
  }

  if (options.qrStripped && options.stripRect) {
    const sr = clampRect(options.stripRect, canvas.width, canvas.height);
    const pad = 10;
    const x = Math.max(0, sr.x - pad);
    const y = Math.max(0, sr.y - pad);
    const w = Math.min(canvas.width - x, sr.w + pad * 2);
    const h = Math.min(canvas.height - y, sr.h + pad * 2);

    ctx.fillStyle = "#F0FDFA";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#0F766E";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = "#0F766E";
    ctx.font = "700 13px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("QR STRIPPED", x + w / 2, y + h / 2 - 4);
    ctx.font = "500 11px Inter, system-ui, sans-serif";
    ctx.fillText("0 bytes exposed", x + w / 2, y + h / 2 + 14);
    ctx.textAlign = "start";
  }

  if (options.highlightLocation && !options.qrStripped) {
    const loc = options.highlightLocation;
    ctx.save();
    ctx.strokeStyle = "#DC2626";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(loc.topLeftCorner.x, loc.topLeftCorner.y);
    ctx.lineTo(loc.topRightCorner.x, loc.topRightCorner.y);
    ctx.lineTo(loc.bottomRightCorner.x, loc.bottomRightCorner.y);
    ctx.lineTo(loc.bottomLeftCorner.x, loc.bottomLeftCorner.y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

export function scanCanvasForQr(canvas: HTMLCanvasElement): QrScanResult | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: "attemptBoth",
  });
  if (!code || !code.data) return null;

  const byteLength = new TextEncoder().encode(code.data).length;
  const fields: Array<{ key: string; value: string }> = [];

  try {
    const parsed = JSON.parse(code.data);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed)) {
        fields.push({ key: k, value: String(v) });
      }
    } else {
      fields.push({ key: "payload", value: code.data });
    }
  } catch {
    const pairs = code.data
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    const kvPairs = pairs
      .map((p) => {
        const eq = p.indexOf("=");
        if (eq <= 0) return null;
        return { key: p.slice(0, eq).trim(), value: p.slice(eq + 1).trim() };
      })
      .filter((x): x is { key: string; value: string } => x !== null);

    if (kvPairs.length >= 2) {
      fields.push(...kvPairs);
    } else {
      fields.push({ key: "payload", value: code.data });
    }
  }

  return {
    raw: code.data,
    byteLength,
    fields,
    location: code.location,
  };
}

export function getRectFromQrLocation(
  location: QrScanResult["location"]
): Rect {
  const xs = [
    location.topLeftCorner.x,
    location.topRightCorner.x,
    location.bottomRightCorner.x,
    location.bottomLeftCorner.x,
  ];
  const ys = [
    location.topLeftCorner.y,
    location.topRightCorner.y,
    location.bottomRightCorner.y,
    location.bottomLeftCorner.y,
  ];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return {
    x: minX,
    y: minY,
    w: maxX - minX,
    h: maxY - minY,
  };
}

function clampRect(r: Rect, maxW: number, maxH: number): Rect {
  const x = Math.max(0, Math.min(r.x, maxW - 10));
  const y = Math.max(0, Math.min(r.y, maxH - 10));
  const w = Math.max(10, Math.min(r.w, maxW - x));
  const h = Math.max(10, Math.min(r.h, maxH - y));
  return { x, y, w, h };
}
