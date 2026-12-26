"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  File,
  FileText,
  Trash2,
  X,
} from "lucide-react";
import type { VaultDocument, ViewerMode } from "@/types/vault";
import { formatBytes, triggerFileDownload } from "@/lib/fileFormat";

interface MobileViewerSheetProps {
  doc: VaultDocument | null;
  onClose: () => void;
  onDelete: (docId: string) => void;
  onCopy: (label: string, value: string) => void;
}

export function MobileViewerSheet({
  doc,
  onClose,
  onDelete,
  onCopy,
}: MobileViewerSheetProps) {
  const [mode, setMode] = useState<ViewerMode>("original");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMode("original");
  }, [doc?.id]);

  if (!doc) return null;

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
    <div className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-white">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#E2E8F0] px-4">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-[#0F172A]">
            {doc.title}
          </h2>
          <p className="truncate text-[11px] text-[#64748B]">{doc.fileName}</p>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#475569]"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="grid grid-cols-3 border-b border-[#E2E8F0] bg-[#F8FAFC] p-1.5 gap-1">
        {(
          [
            { key: "original", label: "Original" },
            { key: "scoped", label: "Scoped" },
            { key: "raw", label: "Data" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setMode(tab.key)}
            className={`min-h-[40px] rounded-lg text-xs font-medium ${
              mode === tab.key
                ? "bg-white text-[#0F172A] shadow-sm"
                : "text-[#64748B]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto bg-[#F1F5F9] p-4">
        {mode === "original" ? (
          doc.format === "image" && doc.previewUrl ? (
            <div className="overflow-auto rounded-xl border border-[#E2E8F0] bg-white p-2">
              <img
                src={doc.previewUrl}
                alt={doc.title}
                className="w-full rounded-lg"
              />
            </div>
          ) : doc.format === "pdf" ? (
            doc.previewUrl?.startsWith("blob:") ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
                <FileText className="mx-auto h-10 w-10 text-[#1D4ED8]" />
                <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                  {doc.fileName}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {formatBytes(doc.sizeBytes)}
                </p>
                <div className="mt-5 space-y-2.5">
                  <a
                    href={doc.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-sm font-medium text-white"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open PDF
                  </a>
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
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-[#0F172A]"
                  >
                    <Download className="h-4 w-4" />
                    Download Original
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                  Fictional Sample Document
                </p>
                <h3 className="mt-1.5 text-base font-semibold text-[#0F172A]">
                  {doc.title}
                </h3>
                <dl className="mt-4 divide-y divide-[#E2E8F0] text-sm">
                  {doc.claims.map((claim) => (
                    <div
                      key={claim.key}
                      className="flex justify-between gap-3 py-2.5"
                    >
                      <dt className="text-[#64748B]">{claim.label}</dt>
                      <dd className="text-right font-medium text-[#0F172A]">
                        {claim.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )
          ) : doc.format === "json" ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleCopy("JSON", formattedJson)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy JSON"}
              </button>
              <pre className="overflow-auto rounded-xl bg-[#0F172A] p-4 font-mono text-xs text-slate-100">
                {formattedJson}
              </pre>
            </div>
          ) : doc.format === "text" ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 font-mono text-xs whitespace-pre-wrap text-[#0F172A]">
              {doc.textContent}
            </div>
          ) : (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
              <File className="mx-auto h-10 w-10 text-[#64748B]" />
              <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                {doc.fileName}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {formatBytes(doc.sizeBytes)}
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
                className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-sm font-medium text-white"
              >
                <Download className="h-4 w-4" />
                Download Original
              </button>
            </div>
          )
        ) : mode === "scoped" ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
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
            <dl className="mt-3 divide-y divide-[#E2E8F0] text-sm">
              {doc.claims.map((claim) => (
                <div
                  key={claim.key}
                  className="flex justify-between gap-2 py-2.5"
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
          <pre className="overflow-auto rounded-xl bg-[#0F172A] p-4 font-mono text-xs text-slate-100">
            {formattedJson}
          </pre>
        )}
      </div>

      <footer className="grid grid-cols-2 gap-2 border-t border-[#E2E8F0] bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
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
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] text-xs font-medium text-white"
        >
          <Download className="h-4 w-4" />
          Download
        </button>
        <button
          type="button"
          onClick={() => {
            onDelete(doc.id);
            onClose();
          }}
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] text-xs font-medium text-[#DC2626]"
        >
          <Trash2 className="h-4 w-4" />
          Delete
        </button>
      </footer>
    </div>
  );
}
