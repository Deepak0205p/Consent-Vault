"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Upload,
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

interface DesktopCameraScannerProps {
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

export function DesktopCameraScanner({
  open,
  ownerId,
  onClose,
  onSaved,
}: DesktopCameraScannerProps) {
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
        setCameraError("Camera unavailable — drop or pick an image.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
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
          setCameraError("Camera permission denied — drop or pick an image.");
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
    if (!video || !video.videoWidth) return;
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
        fallback?: string;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Document"
    >
      <div className="cv-modal-panel flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Camera className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">Scan Document</h2>
            <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
              {step === "capture"
                ? "1/4 Capture"
                : step === "crop"
                  ? "2/4 Auto-Crop"
                  : step === "extract"
                    ? "3/4 Extract & Confirm"
                    : "4/4 Encrypted"}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close scanner"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {step === "capture" && (
            <div className="grid grid-cols-5 gap-6">
              <div className="col-span-3 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="aspect-video w-full object-cover"
                />
                <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3">
                  <span className="text-xs text-slate-300">
                    {cameraReady
                      ? "Camera ready"
                      : cameraError || "Starting camera..."}
                  </span>
                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={handleCaptureFrame}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0F766E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0D9488] disabled:opacity-40"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Capture
                  </button>
                </div>
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFile(f);
                }}
                className="col-span-2 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center"
              >
                <Upload className="h-6 w-6 text-[#64748B]" />
                <p className="mt-2.5 text-sm font-medium text-[#0F172A]">
                  Drop a document photo
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 h-9 rounded-lg border border-[#CBD5E1] bg-white px-4 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                >
                  Choose Image
                </button>
              </div>
            </div>
          )}

          {step === "crop" && sourceUrl && corners && (
            <div className="grid grid-cols-5 gap-6">
              <div className="col-span-3">
                <div
                  ref={cropBoxRef}
                  onPointerMove={handlePointerMove}
                  onPointerUp={() => setDragIdx(null)}
                  onPointerLeave={() => setDragIdx(null)}
                  className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A] select-none touch-none"
                >
                  <img
                    src={sourceUrl}
                    alt="Document preview"
                    className="block w-full h-auto pointer-events-none"
                  />
                  <svg
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    viewBox={`0 0 ${imgSize.w} ${imgSize.h}`}
                    preserveAspectRatio="none"
                  >
                    <polygon
                      points={corners.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="rgba(15, 118, 110, 0.16)"
                      stroke="#0F766E"
                      strokeWidth={Math.max(2, Math.round(imgSize.w / 240))}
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
                      className="absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0F766E] shadow cursor-grab active:cursor-grabbing"
                    />
                  ))}
                </div>
              </div>

              <div className="col-span-2 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => {
                      if (sourceCanvasRef.current) {
                        setCorners(detectDocumentCorners(sourceCanvasRef.current));
                      }
                    }}
                    className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Auto Re-detect
                  </button>

                  <div>
                    <p className="mb-2 text-xs font-medium text-[#475569]">Filter</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["original", "enhance", "bw"] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFilter(f)}
                          className={`h-8 rounded-lg border text-xs font-medium capitalize ${
                            filter === f
                              ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                              : "border-[#E2E8F0] bg-white text-[#475569]"
                          }`}
                        >
                          {f === "bw" ? "B&W" : f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep("capture")}
                    className="h-10 flex-1 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
                  >
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmCrop}
                    className="h-10 flex-1 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] cv-press"
                  >
                    Confirm Crop
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === "extract" && cropped && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-2 text-xs text-[#0F766E]">
                <span>OCR uses fictional demo docs only — confirm every field before saving.</span>
                <span className="tabular-nums font-medium">
                  {Math.round(cropped.sizeBytes / 1024)} KB
                </span>
              </div>

              {ocrLoading && (
                <div className="flex items-center gap-2 text-xs text-[#475569]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                  Extracting fields with gemini-3.5-flash-lite...
                </div>
              )}

              {ocrFallback && (
                <p className="text-xs text-[#475569]">
                  Auto-fill unavailable — enter details manually
                </p>
              )}

              <div className="grid grid-cols-5 gap-6">
                <div className="col-span-2 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                  <img
                    src={cropped.dataUrl}
                    alt="Cropped document"
                    className="w-full h-auto"
                  />
                </div>

                <div className="col-span-3 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="col-span-2 space-y-1 text-xs">
                      <span className="font-medium text-[#475569]">Document Title</span>
                      <input
                        value={form.documentTitle}
                        onChange={(e) => setForm({ ...form, documentTitle: e.target.value })}
                        placeholder="Semester VI Marksheet"
                        className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs outline-none focus:border-[#2563EB]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[#475569]">Document Type</span>
                      <select
                        value={form.documentType}
                        onChange={(e) => setForm({ ...form, documentType: e.target.value })}
                        className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs outline-none focus:border-[#2563EB]"
                      >
                        <option value="academic">Academic</option>
                        <option value="identity">Identity</option>
                        <option value="financial">Financial</option>
                        <option value="other">Other</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[#475569]">Full Name</span>
                      <input
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        placeholder="Deepak Singh Patel"
                        className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs outline-none focus:border-[#2563EB]"
                      />
                    </label>
                    <label className="col-span-2 space-y-1 text-xs">
                      <span className="font-medium text-[#475569]">Institution / Issuer</span>
                      <input
                        value={form.institution}
                        onChange={(e) => setForm({ ...form, institution: e.target.value })}
                        placeholder="SOIT, RGPV Bhopal"
                        className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs outline-none focus:border-[#2563EB]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[#475569]">Roll / Ref No</span>
                      <input
                        value={form.rollOrRefNo}
                        onChange={(e) => setForm({ ...form, rollOrRefNo: e.target.value })}
                        placeholder="0101CS221042"
                        className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs outline-none focus:border-[#2563EB]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[#475569]">CGPA Band (0.5-step)</span>
                      <input
                        value={form.cgpaBandLabel}
                        onChange={(e) => setForm({ ...form, cgpaBandLabel: e.target.value })}
                        placeholder="8.0 - 8.4"
                        className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs outline-none focus:border-[#2563EB]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-[#475569]">DOB</span>
                      <input
                        value={form.dob}
                        onChange={(e) => setForm({ ...form, dob: e.target.value })}
                        placeholder="YYYY-MM-DD"
                        className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs outline-none focus:border-[#2563EB]"
                      />
                    </label>
                    <div className="flex items-end">
                      <div className="flex h-9 w-full items-center justify-between rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-3 text-xs font-medium text-[#0F766E]">
                        <span>QR Stripped: ON</span>
                        <Lock className="h-3.5 w-3.5" />
                      </div>
                    </div>
                  </div>

                  {saveError && (
                    <p className="text-xs text-[#DC2626]">{saveError}</p>
                  )}

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep("crop")}
                      className="h-10 rounded-lg border border-[#E2E8F0] px-4 text-xs font-medium text-[#475569]"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      )}
                      Encrypt & Save to Vault
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === "saved" && (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#0F766E]">
                Encrypted with AES-256-GCM
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
