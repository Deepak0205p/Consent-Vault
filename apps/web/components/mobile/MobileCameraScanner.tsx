"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { apiFetch } from "@/src/lib/api";
import {
  compressScanCanvas,
  detectDocumentCorners,
  perspectiveCrop,
  type CompressedScanResult,
  type Point,
  type ScanFilter,
} from "@/src/lib/docScanner";

interface MobileCameraScannerProps {
  open: boolean;
  ownerId: string;
  onClose: () => void;
  onSaved: () => void;
}

type Step = "capture" | "crop" | "extract" | "saved";

interface ExtractedForm {
  documentTitle: string;
  documentType: string;
  fullName: string;
  institution: string;
  rollOrRefNo: string;
  cgpaBandLabel: string;
  dob: string;
  qrStripped: boolean;
}

const EMPTY_FORM: ExtractedForm = {
  documentTitle: "",
  documentType: "academic",
  fullName: "",
  institution: "",
  rollOrRefNo: "",
  cgpaBandLabel: "",
  dob: "",
  qrStripped: true,
};

export function MobileCameraScanner({
  open,
  ownerId,
  onClose,
  onSaved,
}: MobileCameraScannerProps) {
  const [step, setStep] = useState<Step>("capture");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [corners, setCorners] = useState<[Point, Point, Point, Point] | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [filter, setFilter] = useState<ScanFilter>("enhance");
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [cropped, setCropped] = useState<CompressedScanResult | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrFallback, setOcrFallback] = useState(false);
  const [form, setForm] = useState<ExtractedForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropBoxRef = useRef<HTMLDivElement | null>(null);
  const captureInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const resetAll = useCallback(() => {
    stopCamera();
    setStep("capture");
    setCameraError(null);
    setSourceUrl(null);
    setCorners(null);
    setCropped(null);
    setFilter("enhance");
    setOcrLoading(false);
    setOcrFallback(false);
    setForm(EMPTY_FORM);
    setSaving(false);
    setSaveError(null);
  }, [stopCamera]);

  useEffect(() => {
    if (!open) {
      resetAll();
      return;
    }
    if (step !== "capture") {
      stopCamera();
      return;
    }
    let active = true;
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera unavailable — use native capture below.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraReady(true);
        setCameraError(null);
      } catch {
        if (active) {
          setCameraError("Camera denied — tap native capture below.");
        }
      }
    };
    void start();
    return () => {
      active = false;
      stopCamera();
    };
  }, [open, step, stopCamera, resetAll]);

  const loadCanvasIntoCrop = (canvas: HTMLCanvasElement) => {
    sourceCanvasRef.current = canvas;
    setImgSize({ w: canvas.width, h: canvas.height });
    setSourceUrl(canvas.toDataURL("image/jpeg", 0.9));
    setCorners(detectDocumentCorners(canvas));
    setStep("crop");
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      captureInputRef.current?.click();
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCamera();
    loadCanvasIntoCrop(canvas);
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0);
        stopCamera();
        loadCanvasIntoCrop(canvas);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragIdx === null || !corners || !cropBoxRef.current) return;
    const rect = cropBoxRef.current.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setCorners((prev) => {
      if (!prev) return prev;
      const next = [...prev] as [Point, Point, Point, Point];
      next[dragIdx] = {
        x: Math.round(nx * imgSize.w),
        y: Math.round(ny * imgSize.h),
      };
      return next;
    });
  };

  const handleConfirmCrop = async () => {
    const src = sourceCanvasRef.current;
    if (!src || !corners) return;
    const warped = perspectiveCrop(src, corners, filter);
    const compressed = compressScanCanvas(warped, 1600, 0.82);
    setCropped(compressed);
    setStep("extract");
    setOcrLoading(true);
    setOcrFallback(false);

    try {
      const res = await apiFetch<{
        extracted: Omit<ExtractedForm, "qrStripped"> | null;
      }>("/api/ocr/extract", {
        method: "POST",
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
        }),
      });
      if (res.extracted) {
        setForm({
          ...res.extracted,
          documentType: res.extracted.documentType || "academic",
          qrStripped: true,
        });
      } else {
        setOcrFallback(true);
      }
    } catch {
      setOcrFallback(true);
    } finally {
      setOcrLoading(false);
    }
  };

  const handleSave = async () => {
    if (!cropped || !ownerId) return;
    const title = form.documentTitle.trim() || "Scanned Document";
    setSaving(true);
    setSaveError(null);
    try {
      await apiFetch("/api/vault/documents", {
        method: "POST",
        body: JSON.stringify({
          ownerId,
          title,
          docType: form.documentType || "academic",
          fileName: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`,
          mimeType: cropped.mimeType,
          sizeBytes: cropped.sizeBytes,
          scanBase64: cropped.base64,
          extractedFields: {
            documentTitle: title,
            documentType: form.documentType,
            fullName: form.fullName,
            institution: form.institution,
            rollOrRefNo: form.rollOrRefNo,
            cgpaBandLabel: form.cgpaBandLabel,
            dob: form.dob,
          },
          qrStripped: true,
        }),
      });
      setStep("saved");
      onSaved();
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save scan.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex min-h-[100dvh] flex-col bg-[#0F172A] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Document"
    >
      <div className="cv-sheet-panel flex h-14 shrink-0 items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
        <span className="text-sm font-semibold">
          {step === "capture"
            ? "Scan Document"
            : step === "crop"
              ? "Auto-Crop"
              : step === "extract"
                ? "Confirm Fields"
                : "Saved"}
        </span>
        <button
          type="button"
          aria-label="Close scanner"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {step === "capture" && (
        <div className="flex flex-1 flex-col justify-between">
          <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            {cameraError && (
              <p className="absolute inset-x-4 rounded-xl bg-black/75 p-3 text-center text-xs text-slate-200">
                {cameraError}
              </p>
            )}
          </div>

          <input
            ref={captureInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />

          <div className="flex items-center justify-around bg-[#0F172A] px-6 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => captureInputRef.current?.click()}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10"
              aria-label="Pick from gallery or native camera"
            >
              <ImageIcon className="h-5 w-5" />
            </button>

            <button
              type="button"
              aria-label="Capture photo"
              onClick={handleCaptureFrame}
              className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white bg-[#0F766E] active:scale-95 transition-transform"
            >
              <Camera className="h-7 w-7 text-white" />
            </button>

            <div className="w-12" />
          </div>
        </div>
      )}

      {step === "crop" && sourceUrl && corners && (
        <div className="flex flex-1 flex-col justify-between bg-[#0F172A] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex flex-1 items-center justify-center overflow-hidden">
            <div
              ref={cropBoxRef}
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDragIdx(null)}
              onPointerCancel={() => setDragIdx(null)}
              className="relative max-h-[60dvh] w-full overflow-hidden rounded-xl select-none touch-none"
            >
              <img
                src={sourceUrl}
                alt="Document preview"
                className="block max-h-[60dvh] w-full object-contain pointer-events-none"
              />
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox={`0 0 ${imgSize.w} ${imgSize.h}`}
                preserveAspectRatio="none"
              >
                <polygon
                  points={corners.map((p) => `${p.x},${p.y}`).join(" ")}
                  fill="rgba(15, 118, 110, 0.18)"
                  stroke="#2DD4BF"
                  strokeWidth={Math.max(3, Math.round(imgSize.w / 180))}
                />
              </svg>
              {corners.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Corner ${idx + 1}`}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDragIdx(idx);
                  }}
                  style={{
                    left: `${(p.x / imgSize.w) * 100}%`,
                    top: `${(p.y / imgSize.h) * 100}%`,
                  }}
                  className="absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0F766E] shadow"
                />
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-4">
            <div className="flex gap-2">
              {(["original", "enhance", "bw"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`h-9 flex-1 rounded-lg border text-xs font-medium capitalize ${
                    filter === f
                      ? "border-[#2DD4BF] bg-[#0F766E] text-white"
                      : "border-white/20 bg-white/5 text-slate-300"
                  }`}
                >
                  {f === "bw" ? "B&W" : f}
                </button>
              ))}
              <button
                type="button"
                aria-label="Auto Re-detect"
                onClick={() => {
                  if (sourceCanvasRef.current) {
                    setCorners(detectDocumentCorners(sourceCanvasRef.current));
                  }
                }}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/5"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep("capture")}
                className="h-11 flex-1 rounded-xl border border-white/20 text-xs font-medium"
              >
                Retake
              </button>
              <button
                type="button"
                onClick={handleConfirmCrop}
                className="h-11 flex-1 rounded-xl bg-[#2563EB] text-xs font-semibold text-white"
              >
                Confirm Crop
              </button>
            </div>
          </div>
        </div>
      )}

      {step === "extract" && cropped && (
        <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#0F172A]">
          <div className="space-y-3">
            <div className="rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2 text-[11px] text-[#0F766E]">
              OCR uses fictional demo docs only — confirm every field before saving.
            </div>

            {ocrLoading && (
              <div className="flex items-center gap-2 text-xs text-[#475569]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                Extracting fields...
              </div>
            )}

            {ocrFallback && (
              <p className="text-xs text-[#475569]">
                Auto-fill unavailable — enter details manually
              </p>
            )}

            <img
              src={cropped.dataUrl}
              alt="Cropped document"
              className="max-h-40 w-full rounded-xl border border-[#E2E8F0] bg-white object-contain"
            />

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#475569]">Document Title</span>
              <input
                value={form.documentTitle}
                onChange={(e) => setForm({ ...form, documentTitle: e.target.value })}
                placeholder="Semester VI Marksheet"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#475569]">Document Type</span>
              <select
                value={form.documentType}
                onChange={(e) => setForm({ ...form, documentType: e.target.value })}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm"
              >
                <option value="academic">Academic</option>
                <option value="identity">Identity</option>
                <option value="financial">Financial</option>
                <option value="other">Other</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#475569]">Full Name</span>
              <input
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Deepak Singh Patel"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#475569]">Institution / Issuer</span>
              <input
                value={form.institution}
                onChange={(e) => setForm({ ...form, institution: e.target.value })}
                placeholder="SOIT, RGPV Bhopal"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-[#475569]">Roll / Ref No</span>
                <input
                  value={form.rollOrRefNo}
                  onChange={(e) => setForm({ ...form, rollOrRefNo: e.target.value })}
                  className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-[#475569]">CGPA Band</span>
                <input
                  value={form.cgpaBandLabel}
                  onChange={(e) => setForm({ ...form, cgpaBandLabel: e.target.value })}
                  placeholder="8.0 - 8.4"
                  className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#475569]">DOB</span>
              <input
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                placeholder="YYYY-MM-DD"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm"
              />
            </label>

            <div className="flex h-10 items-center justify-between rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-3 text-xs font-medium text-[#0F766E]">
              <span>QR Stripped: ON</span>
              <Lock className="h-3.5 w-3.5" />
            </div>

            {saveError && <p className="text-xs text-[#DC2626]">{saveError}</p>}

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              Encrypt & Save to Vault
            </button>
          </div>
        </div>
      )}

      {step === "saved" && (
        <div className="flex flex-1 flex-col items-center justify-center bg-[#F8FAFC] text-[#0F766E]">
          <CheckCircle2 className="h-12 w-12" />
          <p className="mt-3 text-sm font-semibold">Encrypted with AES-256-GCM</p>
        </div>
      )}
    </div>
  );
}
