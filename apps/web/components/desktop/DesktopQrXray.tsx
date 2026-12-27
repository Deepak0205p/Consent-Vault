"use client";

import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { ChangeEvent, PointerEvent, RefObject } from "react";
import type { QrScanResult } from "@/lib/qrXray";

export interface QrXrayViewProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  sourceType: "sample" | "upload";
  blurEnabled: boolean;
  qrStripped: boolean;
  mode: "blur" | "clean";
  scanResult: QrScanResult | null;
  uploadError: string | null;
  onModeChange: (mode: "blur" | "clean") => void;
  onToggleBlur: () => void;
  onStripQr: () => void;
  onReset: () => void;
  onUseSample: () => void;
  onFileUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLCanvasElement>) => void;
}

const APPROVED_CLAIMS = [
  { label: "Institution", value: "SOIT, RGPV Bhopal" },
  { label: "Student Status", value: "Verified Enrolled (Demo)" },
  { label: "Academic Term", value: "Valid thru 2027-06" },
];

export function DesktopQrXray(props: QrXrayViewProps) {
  const { scanResult, qrStripped, blurEnabled, mode } = props;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-8">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-white">
              <ScanLine className="h-4 w-4" strokeWidth={2.2} />
            </div>
            <h1 className="text-[15px] font-semibold tracking-tight text-[#0F172A]">
              QR Leak X-Ray
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={props.fileInputRef}
            type="file"
            accept="image/*"
            onChange={props.onFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => props.fileInputRef.current?.click()}
            className="flex h-9 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Local Image
          </button>
          {props.sourceType === "upload" && (
            <button
              type="button"
              onClick={props.onUseSample}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              Use Sample ID
            </button>
          )}
          <button
            type="button"
            onClick={props.onReset}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-8 py-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
            <button
              type="button"
              onClick={() => props.onModeChange("blur")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                mode === "blur"
                  ? "bg-[#0F172A] text-white"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              Naive Blur Mode
            </button>
            <button
              type="button"
              onClick={() => props.onModeChange("clean")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                mode === "clean"
                  ? "bg-[#0F766E] text-white"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              ConsentVault Clean Proof
            </button>
          </div>

          <span className="text-xs font-medium text-[#64748B]">
            100% local in browser · never uploaded
          </span>
        </div>

        <div className="grid grid-cols-12 gap-6">
          <section className="col-span-7 flex flex-col gap-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">
                  {props.sourceType === "sample"
                    ? "Fictional Campus ID Canvas"
                    : "Uploaded Image Canvas"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={props.onToggleBlur}
                    className={`flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                      blurEnabled
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {blurEnabled ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {blurEnabled ? "Blur On" : "Blur Off"}
                  </button>
                  <button
                    type="button"
                    onClick={props.onStripQr}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#115E59]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Strip QR &amp; Preview Clean Card
                  </button>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
                {!qrStripped && <div className="cv-scanline pointer-events-none" aria-hidden="true" />}
                <canvas
                  ref={props.canvasRef}
                  onPointerDown={props.onPointerDown}
                  onPointerMove={props.onPointerMove}
                  onPointerUp={props.onPointerUp}
                  onPointerLeave={props.onPointerUp}
                  className="block h-auto w-full touch-none select-none cursor-grab active:cursor-grabbing"
                />
              </div>

              {props.uploadError && (
                <p className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                  {props.uploadError}
                </p>
              )}
            </div>
          </section>

          <aside className="col-span-5 flex flex-col gap-4">
            {scanResult ? (
              <div className="rounded-xl border border-[#FECACA] bg-white p-5">
                <div className="mb-3 flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#DC2626]">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[#991B1B]">
                      Still Leaked via QR: {scanResult.byteLength} bytes exposed
                    </h2>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Live decoded from canvas with jsQR
                    </p>
                  </div>
                </div>

                <div className="max-h-[300px] space-y-1.5 overflow-y-auto rounded-lg border border-[#FEE2E2] bg-[#FEF2F2] p-3">
                  {scanResult.fields.map((field, idx) => (
                    <div
                      key={`${field.key}-${idx}`}
                      className="grid grid-cols-3 gap-2 border-b border-[#FECACA]/60 pb-1.5 text-xs last:border-b-0 last:pb-0"
                    >
                      <span className="font-mono tabular-nums font-semibold text-[#991B1B]">
                        {field.key}
                      </span>
                      <span className="col-span-2 break-all font-mono text-[#7F1D1D] tabular-nums">
                        {field.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : qrStripped ? (
              <>
                <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-white">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-[#115E59]">
                        0 bytes leaked
                      </h2>
                      <p className="mt-0.5 text-xs text-[#0F766E]">
                        Re-scanned with jsQR — no readable QR found
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#99F6E4] bg-white p-5">
                  <div className="mb-3 flex items-center justify-between border-b border-[#CCFBF1] pb-2.5">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                      Approved Claims Summary
                    </span>
                    <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E] border border-[#99F6E4]">
                      Clean Proof
                    </span>
                  </div>
                  <dl className="space-y-2.5">
                    {APPROVED_CLAIMS.map((claim) => (
                      <div
                        key={claim.label}
                        className="flex items-center justify-between text-xs"
                      >
                        <dt className="font-medium text-[#64748B]">
                          {claim.label}
                        </dt>
                        <dd className="font-semibold text-[#0F172A]">
                          {claim.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  No QR detected
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  0 bytes exposed on current canvas scan.
                </p>
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
