"use client";

import { useEffect, useState } from "react";
import {
  BadgeCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  File,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type { VaultDocument, ViewerMode } from "@/types/vault";
import {
  formatBytes,
  formatDateShort,
  getFormatMeta,
  triggerFileDownload,
} from "@/lib/fileFormat";

interface DesktopViewerModalProps {
  doc: VaultDocument | null;
  onClose: () => void;
  onDelete: (docId: string) => void;
  onCopy: (label: string, value: string) => void;
}

export function DesktopViewerModal({
  doc,
  onClose,
  onDelete,
  onCopy,
}: DesktopViewerModalProps) {
  const [mode, setMode] = useState<ViewerMode>("original");
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMode("original");
    setZoom(1);
  }, [doc?.id]);

  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc, onClose]);

  if (!doc) return null;

  const meta = getFormatMeta(doc.format);
  const formattedJson = (() => {
    if (doc.textContent) {
      try {
        return JSON.stringify(JSON.parse(doc.textContent), null, 2);
      } catch {
        return doc.textContent;
      }
    }
    return JSON.stringify(
      {
        id: doc.id,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        trustTier: doc.trustTier,
        encryption: doc.encryptionLabel,
        claims: doc.claims,
      },
      null,
      2
    );
  })();

  const handleCopy = (label: string, value: string) => {
    onCopy(label, value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-6 backdrop-blur-[2px] cv-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={doc.title}
        className="cv-modal-panel flex h-[85vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[#0F172A]">
              {doc.title}
            </h2>
            <p className="truncate text-xs text-[#64748B]">{doc.fileName}</p>
          </div>

          <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            {(
              [
                { key: "original", label: "Original" },
                { key: "scoped", label: "Scoped Proof" },
                { key: "raw", label: "Data / JSON" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMode(tab.key)}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                  mode === tab.key
                    ? "bg-white text-[#0F172A] shadow-sm"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 overflow-auto bg-[#F1F5F9] p-6">
            {mode === "original" ? (
              doc.format === "image" && doc.previewUrl ? (
                <div className="flex h-full flex-col gap-3">
                  <div className="flex items-center gap-1 self-end rounded-lg border border-[#E2E8F0] bg-white p-1">
                    <button
                      type="button"
                      aria-label="Zoom out"
                      onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                      className="flex h-7 w-7 items-center justify-center rounded hover:bg-[#F1F5F9]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-12 text-center text-xs tabular-nums text-[#475569]">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      aria-label="Zoom in"
                      onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                      className="flex h-7 w-7 items-center justify-center rounded hover:bg-[#F1F5F9]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Reset zoom"
                      onClick={() => setZoom(1)}
                      className="flex h-7 w-7 items-center justify-center rounded hover:bg-[#F1F5F9]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-1 items-center justify-center overflow-auto">
                    <img
                      src={doc.previewUrl}
                      alt={doc.title}
                      style={{ transform: `scale(${zoom})` }}
                      className="max-h-full max-w-full rounded-lg shadow-sm transition-transform"
                    />
                  </div>
                </div>
              ) : doc.format === "pdf" ? (
                doc.previewUrl?.startsWith("blob:") ? (
                  <div className="flex h-full flex-col gap-3">
                    <div className="flex items-center justify-end gap-2">
                      <a
                        href={doc.previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open in New Tab
                      </a>
                    </div>
                    <iframe
                      src={doc.previewUrl}
                      title={doc.title}
                      className="h-full w-full rounded-lg border border-[#E2E8F0] bg-white"
                    />
                  </div>
                ) : (
                  <div className="mx-auto max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
                      Fictional Sample Document — UI Preview
                    </p>
                    <h3 className="mt-2 text-lg font-semibold text-[#0F172A]">
                      {doc.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {doc.issuerName}
                    </p>
                    <dl className="mt-6 divide-y divide-[#E2E8F0] text-sm">
                      {doc.claims.map((claim) => (
                        <div
                          key={claim.key}
                          className="flex justify-between py-2.5"
                        >
                          <dt className="text-[#64748B]">{claim.label}</dt>
                          <dd className="font-medium text-[#0F172A]">
                            {claim.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )
              ) : doc.format === "json" ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => handleCopy("JSON", formattedJson)}
                    className="absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 text-xs font-medium text-white hover:bg-slate-700"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? "Copied" : "Copy JSON"}
                  </button>
                  <pre className="max-h-[65vh] overflow-auto rounded-xl bg-[#0F172A] p-5 font-mono text-xs leading-relaxed text-slate-100">
                    {formattedJson}
                  </pre>
                </div>
              ) : doc.format === "text" ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => handleCopy("Text", doc.textContent ?? "")}
                    className="absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#0F172A]"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? "Copied" : "Copy Text"}
                  </button>
                  <div className="max-h-[65vh] overflow-auto rounded-xl border border-[#E2E8F0] bg-white p-6 font-mono text-sm whitespace-pre-wrap text-[#0F172A]">
                    {doc.textContent}
                  </div>
                </div>
              ) : (
                <div className="mx-auto flex max-w-md flex-col items-center rounded-xl border border-[#E2E8F0] bg-white p-10 text-center shadow-sm">
                  <File className="h-10 w-10 text-[#64748B]" />
                  <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                    {doc.fileName}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {doc.mimeType} · {formatBytes(doc.sizeBytes)}
                  </p>
                  <p className="mt-4 text-xs text-[#475569]">
                    In-browser preview isn&apos;t available for this format.
                    Download the original file to open it.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        doc.fileName,
                        doc.previewUrl,
                        doc.textContent,
                        doc.mimeType
                      )
                    }
                    className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Original
                  </button>
                </div>
              )
            ) : mode === "scoped" ? (
              <div className="mx-auto max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Neutral Summary Card
                  </span>
                  {doc.qrStripped && (
                    <span className="rounded-full bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-medium text-[#0F766E]">
                      QR Stripped
                    </span>
                  )}
                </div>
                <dl className="mt-4 divide-y divide-[#E2E8F0] text-sm">
                  {doc.claims.map((claim) => (
                    <div
                      key={claim.key}
                      className="flex items-center justify-between py-2.5"
                    >
                      <dt className="text-[#64748B]">{claim.label}</dt>
                      <dd
                        className={
                          claim.disclosedByDefault
                            ? "font-medium text-[#0F172A]"
                            : "text-xs text-[#64748B]"
                        }
                      >
                        {claim.disclosedByDefault
                          ? claim.value
                          : "[Hidden in Vault]"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => handleCopy("JSON", formattedJson)}
                  className="absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 text-xs font-medium text-white"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
                <pre className="max-h-[65vh] overflow-auto rounded-xl bg-[#0F172A] p-5 font-mono text-xs leading-relaxed text-slate-100">
                  {formattedJson}
                </pre>
              </div>
            )}
          </div>

          <aside className="flex w-[300px] shrink-0 flex-col justify-between border-l border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <div className="space-y-4">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                  doc.trustTier === "tier2_signed"
                    ? "bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]"
                    : "bg-white text-[#475569] border border-[#E2E8F0]"
                }`}
              >
                {doc.trustTier === "tier2_signed" && (
                  <BadgeCheck className="h-3.5 w-3.5" />
                )}
                {doc.trustTier === "tier2_signed"
                  ? "Tier 2 Signed"
                  : "Tier 1 Self"}
              </span>

              <dl className="space-y-2.5 text-xs">
                {[
                  { label: "Format", value: meta.label },
                  { label: "Size", value: formatBytes(doc.sizeBytes) },
                  { label: "Category", value: doc.category },
                  { label: "Issuer", value: doc.issuerName },
                  { label: "Added", value: formatDateShort(doc.uploadedAt) },
                  { label: "Encryption", value: doc.encryptionLabel },
                  {
                    label: "QR Status",
                    value: doc.qrStripped ? "Stripped" : "None",
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-start justify-between gap-2"
                  >
                    <dt className="text-[#64748B]">{row.label}</dt>
                    <dd className="text-right font-medium text-[#0F172A]">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    doc.fileName,
                    doc.previewUrl,
                    doc.textContent,
                    doc.mimeType
                  )
                }
                className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-xs font-medium text-white hover:bg-[#1D4ED8] cv-press"
              >
                <Download className="h-3.5 w-3.5" />
                Download Original
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(doc.id);
                  onClose();
                }}
                className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Document
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
