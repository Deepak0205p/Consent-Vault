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
import type { QrXrayViewProps } from "@/components/desktop/DesktopQrXray";

const APPROVED_CLAIMS = [
  { label: "Institution", value: "SOIT, RGPV Bhopal" },
  { label: "Student Status", value: "Verified Enrolled (Demo)" },
  { label: "Academic Term", value: "Valid thru 2027-06" },
];

export function MobileQrXray(props: QrXrayViewProps) {
  const { scanResult, qrStripped, blurEnabled, mode } = props;

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E2E8F0] bg-white px-4">
        <div className="flex items-center gap-2.5">
          <Link
            href="/dashboard"
            aria-label="Back to Dashboard"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0F172A] text-white">
              <ScanLine className="h-3.5 w-3.5" />
            </div>
            <h1 className="text-sm font-semibold text-[#0F172A]">
              QR Leak X-Ray
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={props.onReset}
          aria-label="Reset"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </header>

      <main className="flex-1 space-y-4 px-4 pb-8 pt-4">
        <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1">
          <button
            type="button"
            onClick={() => props.onModeChange("blur")}
            className={`h-11 rounded-md text-xs font-semibold transition-colors ${
              mode === "blur"
                ? "bg-[#0F172A] text-white"
                : "text-[#475569]"
            }`}
          >
            Naive Blur
          </button>
          <button
            type="button"
            onClick={() => props.onModeChange("clean")}
            className={`h-11 rounded-md text-xs font-semibold transition-colors ${
              mode === "clean"
                ? "bg-[#0F766E] text-white"
                : "text-[#475569]"
            }`}
          >
            Clean Proof
          </button>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
          <div className="relative overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
            {!qrStripped && <div className="cv-scanline pointer-events-none" aria-hidden="true" />}
            <canvas
              ref={props.canvasRef}
              onPointerDown={props.onPointerDown}
              onPointerMove={props.onPointerMove}
              onPointerUp={props.onPointerUp}
              onPointerLeave={props.onPointerUp}
              className="block h-auto w-full touch-none select-none"
            />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={props.onToggleBlur}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold ${
                blurEnabled
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                  : "border-[#E2E8F0] bg-white text-[#475569]"
              }`}
            >
              {blurEnabled ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
              {blurEnabled ? "Blur On" : "Blur Off"}
            </button>

            <label className="flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A]">
              <Upload className="h-4 w-4" />
              Upload
              <input
                ref={props.fileInputRef}
                type="file"
                accept="image/*"
                onChange={props.onFileUpload}
                className="sr-only text-base"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={props.onStripQr}
            className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] text-sm font-semibold text-white"
          >
            <ShieldCheck className="h-4 w-4" />
            Strip QR &amp; Preview Clean Card
          </button>

          {props.sourceType === "upload" && (
            <button
              type="button"
              onClick={props.onUseSample}
              className="mt-2 flex h-11 w-full items-center justify-center rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Use Sample ID
            </button>
          )}

          {props.uploadError && (
            <p className="mt-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
              {props.uploadError}
            </p>
          )}
        </div>

        {scanResult ? (
          <div className="rounded-xl border border-[#FECACA] bg-white p-4">
            <div className="mb-3 flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#DC2626]">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#991B1B]">
                  Still Leaked via QR: {scanResult.byteLength} bytes exposed
                </h2>
                <p className="text-xs text-[#64748B]">
                  Decoded locally with jsQR
                </p>
              </div>
            </div>
            <div className="space-y-1.5 rounded-lg border border-[#FEE2E2] bg-[#FEF2F2] p-3">
              {scanResult.fields.map((field, idx) => (
                <div
                  key={`${field.key}-${idx}`}
                  className="border-b border-[#FECACA]/60 pb-1.5 text-xs last:border-b-0 last:pb-0"
                >
                  <span className="block font-mono tabular-nums font-semibold text-[#991B1B]">
                    {field.key}
                  </span>
                  <span className="break-all font-mono text-[#7F1D1D] tabular-nums">
                    {field.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : qrStripped ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-4">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-white">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#115E59]">
                    0 bytes leaked
                  </h2>
                  <p className="text-xs text-[#0F766E]">
                    Re-scanned with jsQR — clean
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#99F6E4] bg-white p-4">
              <p className="mb-2.5 border-b border-[#CCFBF1] pb-2 text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                Approved Claims Summary
              </p>
              <dl className="space-y-2">
                {APPROVED_CLAIMS.map((claim) => (
                  <div
                    key={claim.label}
                    className="flex items-center justify-between text-xs"
                  >
                    <dt className="font-medium text-[#64748B]">{claim.label}</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {claim.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              No QR detected
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              0 bytes exposed on current canvas.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
