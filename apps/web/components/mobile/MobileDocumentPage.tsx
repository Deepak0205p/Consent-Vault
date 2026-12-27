"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  File,
  FileText,
  Share2,
  Trash2,
} from "lucide-react";
import type { VaultDocument, ViewerMode } from "@/types/vault";
import { formatBytes, triggerFileDownload } from "@/lib/fileFormat";
import { buildStudentTemplateData } from "@/lib/studentDocuments";
import { MobileCvDigitalView } from "@/components/mobile/MobileCvDigitalView";
import { MobileShareSheet } from "@/components/mobile/MobileShareSheet";

export interface MobileDocumentPageProps {
  doc: VaultDocument;
  ownerId?: string;
  initialMode?: ViewerMode;
  onBack: () => void;
  onDelete: (docId: string) => Promise<void> | void;
  deleting?: boolean;
  onShareCreated?: () => void;
  onCopy?: (label: string, value: string) => void;
}

export function MobileDocumentPage({
  doc,
  ownerId = "",
  initialMode = "original",
  onBack,
  onDelete,
  deleting = false,
  onShareCreated,
  onCopy,
}: MobileDocumentPageProps) {
  const [mode, setMode] = useState<ViewerMode>(initialMode);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    setMode(initialMode);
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
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
          <File className="mx-auto h-9 w-9 text-[#475569]" aria-hidden="true" />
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
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-2">
          <img
            src={doc.previewUrl}
            alt={doc.title}
            width={720}
            height={540}
            className="h-auto w-full rounded-lg object-contain"
          />
        </div>
      );
    }

    if (doc.format === "pdf" && doc.previewUrl) {
      return (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 text-center">
          <FileText
            className="mx-auto h-9 w-9 text-[#1D4ED8]"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-semibold text-[#0F172A] break-all">
            {doc.fileName}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            {formatBytes(doc.sizeBytes)}
          </p>
          <div className="mt-4 space-y-2.5">
            <a
              href={doc.previewUrl}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-sm font-medium text-white cv-press"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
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
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-[#0F172A] cv-press"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Original
            </button>
          </div>
        </div>
      );
    }

    if ((doc.format === "json" || doc.sdJwt) && formattedJsonOrSdJwt) {
      return (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => handleCopy("JSON", formattedJsonOrSdJwt)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 text-xs font-medium text-white cv-press"
          >
            {copied ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy JSON"}
          </button>
          <pre className="overflow-auto rounded-xl bg-[#0F172A] p-4 font-mono text-xs leading-relaxed text-slate-100">
            {formattedJsonOrSdJwt}
          </pre>
        </div>
      );
    }

    if (doc.format === "text" && doc.textContent) {
      return (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => handleCopy("Text", doc.textContent ?? "")}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-xs font-medium text-[#0F172A] cv-press"
          >
            {copied ? (
              <Check className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy Text"}
          </button>
          <div className="overflow-auto rounded-xl border border-[#E2E8F0] bg-white p-4 font-mono text-xs whitespace-pre-wrap text-[#0F172A]">
            {doc.textContent}
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
        <File className="mx-auto h-9 w-9 text-[#475569]" aria-hidden="true" />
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
            className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-sm font-medium text-white cv-press"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download Original
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-20 flex min-h-[56px] items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] cv-press"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </button>
          <h1 className="truncate text-sm font-semibold text-[#0F172A]">
            {doc.title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label="Share"
            onClick={() => setShareOpen(true)}
            className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3 text-xs font-medium text-white cv-press"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share</span>
          </button>

          {!confirmDelete && (
            <button
              type="button"
              aria-label="Delete"
              onClick={() => setConfirmDelete(true)}
              className="flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#DC2626] cv-press"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </header>

      {confirmDelete && (
        <div
          role="alertdialog"
          aria-label="Confirm delete document"
          className="flex items-center justify-between gap-2 border-b border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5"
        >
          <span className="text-xs font-medium text-[#991B1B]">
            Delete this document?
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => onDelete(doc.id)}
              className="min-h-[44px] rounded-xl bg-[#DC2626] px-3 text-xs font-medium text-white disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Confirm Delete"}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
              className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <aside
        aria-label="Document view options"
        className="w-full border-b border-[#E2E8F0] bg-white px-4 py-3"
      >
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
          <button
            type="button"
            aria-pressed={mode === "original"}
            onClick={() => setMode("original")}
            className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors cv-press ${
              mode === "original"
                ? "bg-[#0F172A] text-white"
                : "text-[#475569]"
            }`}
          >
            Original
          </button>
          <button
            type="button"
            aria-pressed={mode === "cv-digital"}
            onClick={() => setMode("cv-digital")}
            className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors cv-press ${
              mode === "cv-digital"
                ? "bg-[#0F172A] text-white"
                : "text-[#475569]"
            }`}
          >
            CV-Digital
          </button>
        </div>
        <footer className="mt-2.5 text-center">
          <p className="text-xs text-[#475569]">
            Self uploaded and verified by owner
          </p>
        </footer>
      </aside>

      <main className="flex-1 px-4 pb-8 pt-4">
        {mode === "original" ? (
          renderOriginalView()
        ) : (
          <MobileCvDigitalView model={templateModel} />
        )}
      </main>

      <MobileShareSheet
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
