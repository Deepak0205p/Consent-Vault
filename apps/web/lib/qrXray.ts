import jsQR from "jsqr";
import QRCode from "qrcode";

export interface SampleCardData {
  name: string;
  institution: string;
  program: string;
  rollNo: string;
  email: string;
  dob: string;
  bloodGroup: string;
  address: string;
  validThru: string;
}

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

export const SAMPLE_CARD_DATA: SampleCardData = {
  name: "Deepak Singh Patel",
  institution: "SOIT, RGPV Bhopal",
  program: "B.Tech · Amber Flow",
  rollNo: "SOIT-DEMO-2026-041",
  email: "deepak.demo@soit-rgpv.example",
  dob: "2004-08-14",
  bloodGroup: "O+",
  address: "Hostel Block C, Airport Road, Bhopal (Fictional)",
  validThru: "2027-06",
};

export const SAMPLE_CANVAS_W = 680;
export const SAMPLE_CANVAS_H = 420;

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

export async function renderSampleCardToCanvas(
  canvas: HTMLCanvasElement,
  data: SampleCardData = SAMPLE_CARD_DATA
): Promise<HTMLCanvasElement> {
  const off = document.createElement("canvas");
  off.width = SAMPLE_CANVAS_W;
  off.height = SAMPLE_CANVAS_H;
  const ctx = off.getContext("2d");
  if (!ctx) return off;

  // Card background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, SAMPLE_CANVAS_W, SAMPLE_CANVAS_H);

  // Subtle top bar (Navy, NOT orange, NO govt emblems)
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, SAMPLE_CANVAS_W, 74);

  // Brand mark square
  ctx.fillStyle = "#0F766E";
  ctx.fillRect(28, 20, 34, 34);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 16px Inter, system-ui, sans-serif";
  ctx.fillText("AF", 34, 43);

  // Header text
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "600 18px Inter, system-ui, sans-serif";
  ctx.fillText(data.institution, 76, 36);
  ctx.fillStyle = "#CBD5E1";
  ctx.font = "400 12px Inter, system-ui, sans-serif";
  ctx.fillText("SAMPLE CAMPUS PASS · NON-GOVERNMENT · FICTIONAL DEMO", 76, 54);

  // Right badge
  ctx.fillStyle = "#1E293B";
  ctx.fillRect(540, 22, 112, 30);
  ctx.fillStyle = "#5EEAD4";
  ctx.font = "600 11px Inter, system-ui, sans-serif";
  ctx.fillText("DEMO ID ONLY", 558, 41);

  // Card outer hairline border
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, SAMPLE_CANVAS_W - 2, SAMPLE_CANVAS_H - 2);

  // Avatar / photo placeholder box
  ctx.fillStyle = "#F1F5F9";
  ctx.fillRect(34, 106, 108, 128);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 106, 108, 128);

  // Simple geometric silhouette
  ctx.fillStyle = "#94A3B8";
  ctx.beginPath();
  ctx.arc(88, 148, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(88, 214, 34, Math.PI, 0, false);
  ctx.fill();

  // Name & primary fields
  ctx.fillStyle = "#64748B";
  ctx.font = "600 11px Inter, system-ui, sans-serif";
  ctx.fillText("STUDENT NAME", 162, 120);
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 22px Inter, system-ui, sans-serif";
  ctx.fillText(data.name, 162, 146);

  ctx.fillStyle = "#64748B";
  ctx.font = "600 11px Inter, system-ui, sans-serif";
  ctx.fillText("PROGRAM", 162, 176);
  ctx.fillStyle = "#1E293B";
  ctx.font = "500 14px Inter, system-ui, sans-serif";
  ctx.fillText(data.program, 162, 196);

  ctx.fillStyle = "#64748B";
  ctx.font = "600 11px Inter, system-ui, sans-serif";
  ctx.fillText("ROLL NO.", 162, 226);
  ctx.fillStyle = "#0F172A";
  ctx.font = "600 14px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(data.rollNo, 162, 246);

  ctx.fillStyle = "#64748B";
  ctx.font = "600 11px Inter, system-ui, sans-serif";
  ctx.fillText("DOB / BLOOD GROUP", 34, 274);
  ctx.fillStyle = "#0F172A";
  ctx.font = "500 14px Inter, system-ui, sans-serif";
  ctx.fillText(`${data.dob}  ·  ${data.bloodGroup}`, 34, 294);

  ctx.fillStyle = "#64748B";
  ctx.font = "600 11px Inter, system-ui, sans-serif";
  ctx.fillText("EMAIL", 34, 326);
  ctx.fillStyle = "#1E293B";
  ctx.font = "400 13px Inter, system-ui, sans-serif";
  ctx.fillText(data.email, 34, 346);

  ctx.fillStyle = "#64748B";
  ctx.font = "600 11px Inter, system-ui, sans-serif";
  ctx.fillText("ADDRESS", 34, 376);
  ctx.fillStyle = "#1E293B";
  ctx.font = "400 13px Inter, system-ui, sans-serif";
  ctx.fillText(data.address, 34, 396);

  // Real scannable QR code encoding all fictional fields
  const qrPayload = JSON.stringify({
    type: "SAMPLE_CAMPUS_PASS",
    name: data.name,
    institution: data.institution,
    program: data.program,
    rollNo: data.rollNo,
    email: data.email,
    dob: data.dob,
    bloodGroup: data.bloodGroup,
    address: data.address,
    validThru: data.validThru,
  });

  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: DEFAULT_QR_RECT.w,
    margin: 3,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
    errorCorrectionLevel: "L",
  });

  const qrImg = await loadImage(qrDataUrl);
  ctx.drawImage(
    qrImg,
    DEFAULT_QR_RECT.x,
    DEFAULT_QR_RECT.y,
    DEFAULT_QR_RECT.w,
    DEFAULT_QR_RECT.h
  );
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1;
  ctx.strokeRect(
    DEFAULT_QR_RECT.x,
    DEFAULT_QR_RECT.y,
    DEFAULT_QR_RECT.w,
    DEFAULT_QR_RECT.h
  );

  ctx.fillStyle = "#475569";
  ctx.font = "500 11px Inter, system-ui, sans-serif";
  ctx.fillText("Embedded Card QR", DEFAULT_QR_RECT.x + 36, DEFAULT_QR_RECT.y + DEFAULT_QR_RECT.h + 18);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "400 11px Inter, system-ui, sans-serif";
  ctx.fillText(`Valid thru ${data.validThru}`, DEFAULT_QR_RECT.x + 48, 396);

  // Copy to visible canvas
  canvas.width = SAMPLE_CANVAS_W;
  canvas.height = SAMPLE_CANVAS_H;
  const targetCtx = canvas.getContext("2d");
  if (targetCtx) {
    targetCtx.drawImage(off, 0, 0);
  }

  return off;
}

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
