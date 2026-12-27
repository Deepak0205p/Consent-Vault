"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  File,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
} from "lucide-react";
import type { VaultDocument, ViewerMode } from "@/types/vault";
import { formatBytes, triggerFileDownload } from "@/lib/fileFormat";
import { buildStudentTemplateData } from "@/lib/studentDocuments";
import { DesktopCvDigitalView } from "@/components/desktop/DesktopCvDigitalView";
import { PdfCanvasViewer } from "@/components/PdfCanvasViewer";
import { DesktopShareModal } from "@/components/desktop/DesktopShareModal";

export interface DesktopDocumentPageProps {
  doc: VaultDocument;
  ownerId?: string;
  initialMode?: ViewerMode;
  onBack: () => void;
  onDelete: (docId: string) => Promise<void> | void;
  deleting?: boolean;
  onShareCreated?: () => void;
  onCopy?: (label: string, value: string) => void;
}

export function DesktopDocumentPage({
  doc,
  ownerId = "",
  initialMode = "original",
  onBack,
  onDelete,
  deleting = false,
  onShareCreated,
  onCopy,
}: DesktopDocumentPageProps) {
  const [mode, setMode] = useState<ViewerMode>(initialMode);
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setZoom(1);
    setConfirmDelete(false);
  }, [doc.id, initialMode]);

  const templateModel = useMemo(() => buildStudentTemplateData(doc), [doc]);

  const formattedJsonOrSdJwt = useMemo(() => {
    if (doc.textContent) {
      try {
        return JSON.stringify(JSON.parse(doc.textContent), null, 2);
      } catch {
        return doc.textContent;
      }
    }
    if (doc.sdJwt) {
      return JSON.stringify(
        {
          id: doc.id,
          title: doc.title,
          sdJwt: doc.sdJwt,
          extractedFields: doc.extractedFields ?? {},
        },
        null,
        2
      );
    }
    return "";
  }, [doc]);

  const handleCopy = (label: string, value: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    onCopy?.(label, value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const canDownload = Boolean(doc.previewUrl || typeof doc.textContent === "string");

  const renderOriginalView = () => {
    if (doc.payloadDecryptable === false && !doc.sdJwt) {
      return (
        <div className="mx-auto flex max-w-md flex-col items-center rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
          <File className="h-9 w-9 text-[#475569]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-[#0F172A]">
            Original preview unavailable
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
            This legacy document payload cannot be decrypted in this session. Switch to CV-Digital to view available details.
          </p>
        </div>
      );
    }

    if (doc.format === "image" && doc.previewUrl) {
      return (
        <div className="flex h-full flex-col gap-3">
          <div className="flex items-center gap-1 self-end rounded-lg border border-[#E2E8F0] bg-white p-1">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
              className="flex h-7 w-7 items-center justify-center rounded hover:bg-[#F1F5F9]"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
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
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={() => setZoom(1)}
              className="flex h-7 w-7 items-center justify-center rounded hover:bg-[#F1F5F9]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-auto rounded-xl border border-[#E2E8F0] bg-white p-4">
            <img
              src={doc.previewUrl}
              alt={doc.title}
              width={960}
              height={720}
              style={{ transform: `scale(${zoom})` }}
              className="max-h-[70vh] w-auto max-w-full rounded-lg object-contain transition-transform duration-150 ease-out"
            />
          </div>
        </div>
      );
    }

    if (doc.format === "pdf" && doc.previewUrl) {
      return (
        <PdfCanvasViewer
          src={doc.previewUrl}
          fileName={doc.fileName}
          onDownload={() =>
            triggerFileDownload(
              doc.fileName,
              doc.previewUrl,
              doc.textContent,
              doc.mimeType
            )
          }
        />
      );
    }

    if ((doc.format === "json" || doc.sdJwt) && formattedJsonOrSdJwt) {
      return (
        <div className="relative mx-auto max-w-4xl">
          <button
            type="button"
            onClick={() => handleCopy("JSON", formattedJsonOrSdJwt)}
            className="absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 text-xs font-medium text-white hover:bg-slate-700"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy JSON"}
          </button>
          <pre className="max-h-[72vh] overflow-auto rounded-xl bg-[#0F172A] p-5 font-mono text-xs leading-relaxed text-slate-100">
            {formattedJsonOrSdJwt}
          </pre>
        </div>
      );
    }

    if (doc.format === "text" && doc.textContent) {
      return (
        <div className="relative mx-auto max-w-4xl">
          <button
            type="button"
            onClick={() => handleCopy("Text", doc.textContent ?? "")}
            className="absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy Text"}
          </button>
          <div className="max-h-[72vh] overflow-auto rounded-xl border border-[#E2E8F0] bg-white p-6 font-mono text-sm whitespace-pre-wrap text-[#0F172A]">
            {doc.textContent}
          </div>
        </div>
      );
    }

    return (
      <div className="mx-auto flex max-w-md flex-col items-center rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
        <File className="h-9 w-9 text-[#475569]" aria-hidden="true" />
        <p className="mt-3 text-sm font-semibold text-[#0F172A] break-all">
          {doc.fileName}
        </p>
        <p className="mt-1 text-xs text-[#475569]">
          {doc.mimeType} · {formatBytes(doc.sizeBytes)}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-[#475569]">
          Original file preview is unavailable for this document.
        </p>
        {canDownload && (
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
            className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white hover:bg-[#1D4ED8] cv-press"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Original
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-6">
        <div className="flex min-w-0 items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] cv-press"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>
          <h1 className="truncate text-base font-semibold tracking-[-0.01em] text-[#0F172A]">
            {doc.title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-medium text-white hover:bg-[#1D4ED8] cv-press"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => onDelete(doc.id)}
                className="inline-flex h-9 items-center rounded-lg bg-[#DC2626] px-3 text-xs font-medium text-white hover:bg-[#B91C1C] disabled:opacity-50 cv-press"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="inline-flex h-9 items-center rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] cv-press"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        <aside
          aria-label="Document view options"
          className="sticky top-16 flex h-[calc(100vh-4rem)] w-[240px] shrink-0 flex-col justify-between border-r border-[#E2E8F0] bg-white p-4"
        >
          <div className="space-y-1.5">
            <button
              type="button"
              aria-pressed={mode === "original"}
              onClick={() => setMode("original")}
              className={`flex h-10 w-full items-center rounded-lg px-3.5 text-sm font-medium transition-colors cv-press ${
                mode === "original"
                  ? "bg-[#0F172A] text-white"
                  : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              }`}
            >
              Original
            </button>
            <button
              type="button"
              aria-pressed={mode === "cv-digital"}
              onClick={() => setMode("cv-digital")}
              className={`flex h-10 w-full items-center rounded-lg px-3.5 text-sm font-medium transition-colors cv-press ${
                mode === "cv-digital"
                  ? "bg-[#0F172A] text-white"
                  : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              }`}
            >
              CV-Digital
            </button>
          </div>

          <footer className="border-t border-[#E2E8F0] pt-3">
            <p className="text-xs leading-relaxed text-[#475569]">
              Self uploaded and verified by owner
            </p>
          </footer>
        </aside>

        <main className="min-w-0 flex-1 overflow-auto p-8">
          {mode === "original" ? (
            renderOriginalView()
          ) : (
            <DesktopCvDigitalView model={templateModel} />
          )}
        </main>
      </div>

      <DesktopShareModal
        doc={shareOpen ? doc : null}
        ownerId={ownerId}
        onClose={() => setShareOpen(false)}
        onCreated={() => {
          onShareCreated?.();
        }}
      />
    </div>
  );
}
