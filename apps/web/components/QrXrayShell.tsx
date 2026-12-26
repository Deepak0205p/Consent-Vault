"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent,
} from "react";
import {
  DEFAULT_BLUR_RECT,
  DEFAULT_QR_RECT,
  drawCompositeCanvas,
  getRectFromQrLocation,
  loadImage,
  renderSampleCardToCanvas,
  scanCanvasForQr,
  type QrScanResult,
  type Rect,
} from "@/lib/qrXray";
import { DesktopQrXray } from "@/components/desktop/DesktopQrXray";
import { MobileQrXray } from "@/components/mobile/MobileQrXray";

export function QrXrayShell() {
  const desktopCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mobileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const desktopFileRef = useRef<HTMLInputElement | null>(null);
  const mobileFileRef = useRef<HTMLInputElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    offsetX: number;
    offsetY: number;
  }>({ dragging: false, offsetX: 0, offsetY: 0 });

  const [isDesktop, setIsDesktop] = useState(true);
  const [sourceType, setSourceType] = useState<"sample" | "upload">("sample");
  const [mode, setMode] = useState<"blur" | "clean">("blur");
  const [blurEnabled, setBlurEnabled] = useState(true);
  const [blurRect, setBlurRect] = useState<Rect>(DEFAULT_BLUR_RECT);
  const [qrStripped, setQrStripped] = useState(false);
  const [stripRect, setStripRect] = useState<Rect | null>(DEFAULT_QR_RECT);
  const [scanResult, setScanResult] = useState<QrScanResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const getActiveCanvas = useCallback(() => {
    return isDesktop ? desktopCanvasRef.current : mobileCanvasRef.current;
  }, [isDesktop]);

  const redrawAndScan = useCallback(
    (
      nextBlurEnabled: boolean,
      nextBlurRect: Rect,
      nextQrStripped: boolean,
      nextStripRect: Rect | null
    ) => {
      const base = baseCanvasRef.current;
      const target = getActiveCanvas();
      if (!base || !target) return;

      drawCompositeCanvas(target, base, {
        blurEnabled: nextBlurEnabled,
        blurRect: nextBlurRect,
        qrStripped: nextQrStripped,
        stripRect: nextStripRect,
        highlightLocation: null,
      });

      const found = scanCanvasForQr(target);
      setScanResult(found);

      if (found && !nextQrStripped) {
        drawCompositeCanvas(target, base, {
          blurEnabled: nextBlurEnabled,
          blurRect: nextBlurRect,
          qrStripped: false,
          stripRect: nextStripRect,
          highlightLocation: found.location,
        });
      }
    },
    [getActiveCanvas]
  );

  const loadSampleCard = useCallback(async () => {
    const target = getActiveCanvas();
    if (!target) return;
    setUploadError(null);
    setSourceType("sample");
    const base = await renderSampleCardToCanvas(target);
    baseCanvasRef.current = base;
    setBlurRect(DEFAULT_BLUR_RECT);
    setBlurEnabled(true);
    setQrStripped(false);
    setStripRect(DEFAULT_QR_RECT);
    setMode("blur");
    redrawAndScan(true, DEFAULT_BLUR_RECT, false, DEFAULT_QR_RECT);
  }, [getActiveCanvas, redrawAndScan]);

  useEffect(() => {
    if (!baseCanvasRef.current) {
      void loadSampleCard();
    } else {
      redrawAndScan(blurEnabled, blurRect, qrStripped, stripRect);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop]);

  const handleModeChange = (nextMode: "blur" | "clean") => {
    setMode(nextMode);
    if (nextMode === "clean") {
      handleStripQr();
    } else {
      setQrStripped(false);
      redrawAndScan(blurEnabled, blurRect, false, stripRect);
    }
  };

  const handleToggleBlur = () => {
    const next = !blurEnabled;
    setBlurEnabled(next);
    redrawAndScan(next, blurRect, qrStripped, stripRect);
  };

  const handleStripQr = () => {
    const nextStripRect = scanResult
      ? getRectFromQrLocation(scanResult.location)
      : stripRect || DEFAULT_QR_RECT;
    setStripRect(nextStripRect);
    setQrStripped(true);
    setMode("clean");
    redrawAndScan(blurEnabled, blurRect, true, nextStripRect);
  };

  const handleReset = () => {
    if (sourceType === "sample") {
      void loadSampleCard();
    } else {
      setQrStripped(false);
      setBlurEnabled(true);
      setMode("blur");
      redrawAndScan(true, blurRect, false, stripRect);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(file);
      });

      const img = await loadImage(dataUrl);
      const maxW = 720;
      const scale = img.width > maxW ? maxW / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));

      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const ctx = off.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.drawImage(img, 0, 0, w, h);

      baseCanvasRef.current = off;
      setSourceType("upload");
      const nextBlur: Rect = {
        x: Math.round(w * 0.06),
        y: Math.round(h * 0.12),
        w: Math.round(w * 0.42),
        h: Math.round(h * 0.36),
      };
      setBlurRect(nextBlur);
      setBlurEnabled(false);
      setQrStripped(false);
      setMode("blur");

      const initialScan = scanCanvasForQr(off);
      const detectedRect = initialScan
        ? getRectFromQrLocation(initialScan.location)
        : null;
      setStripRect(detectedRect);

      redrawAndScan(false, nextBlur, false, detectedRect);
    } catch {
      setUploadError("Could not read that image locally. Try a PNG or JPG.");
    } finally {
      e.target.value = "";
    }
  };

  const toCanvasCoords = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!blurEnabled) return;
    const { x, y } = toCanvasCoords(e);
    const inside =
      x >= blurRect.x &&
      x <= blurRect.x + blurRect.w &&
      y >= blurRect.y &&
      y <= blurRect.y + blurRect.h;

    if (inside) {
      dragStateRef.current = {
        dragging: true,
        offsetX: x - blurRect.x,
        offsetY: y - blurRect.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      const nextRect: Rect = {
        ...blurRect,
        x: x - blurRect.w / 2,
        y: y - blurRect.h / 2,
      };
      setBlurRect(nextRect);
      redrawAndScan(blurEnabled, nextRect, qrStripped, stripRect);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging || !blurEnabled) return;
    const { x, y } = toCanvasCoords(e);
    const nextRect: Rect = {
      ...blurRect,
      x: x - dragStateRef.current.offsetX,
      y: y - dragStateRef.current.offsetY,
    };
    setBlurRect(nextRect);
    redrawAndScan(blurEnabled, nextRect, qrStripped, stripRect);
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.dragging) {
      dragStateRef.current.dragging = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if not captured
      }
    }
  };

  const sharedProps = {
    sourceType,
    blurEnabled,
    qrStripped,
    mode,
    scanResult,
    uploadError,
    onModeChange: handleModeChange,
    onToggleBlur: handleToggleBlur,
    onStripQr: handleStripQr,
    onReset: handleReset,
    onUseSample: () => void loadSampleCard(),
    onFileUpload: (e: ChangeEvent<HTMLInputElement>) => void handleFileUpload(e),
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
  };

  if (isDesktop) {
    return (
      <DesktopQrXray
        {...sharedProps}
        canvasRef={desktopCanvasRef}
        fileInputRef={desktopFileRef}
      />
    );
  }

  return (
    <MobileQrXray
      {...sharedProps}
      canvasRef={mobileCanvasRef}
      fileInputRef={mobileFileRef}
    />
  );
}
