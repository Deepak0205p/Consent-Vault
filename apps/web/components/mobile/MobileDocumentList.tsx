"use client";

import {
  Camera,
  ChevronRight,
  File,
  FileCode2,
  FileText,
  FileUp,
  Image as ImageIcon,
} from "lucide-react";
import type { DocFormat, VaultDocument } from "@/types/vault";
import { formatBytes, getFormatMeta } from "@/lib/fileFormat";

interface MobileDocumentListProps {
  documents: VaultDocument[];
  formatFilter: "all" | DocFormat;
  hasActiveFilters: boolean;
  onFormatFilterChange: (value: "all" | DocFormat) => void;
  onClearFilters: () => void;
  onOpenViewer: (doc: VaultDocument) => void;
  onOpenUpload: () => void;
  onOpenScan: () => void;
}

const FORMAT_CHIPS: { value: "all" | DocFormat; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pdf", label: "PDF" },
  { value: "image", label: "Images" },
  { value: "json", label: "SD-JWT" },
  { value: "text", label: "Text" },
  { value: "other", label: "Other" },
];

export function MobileDocumentList({
  documents,
  formatFilter,
  hasActiveFilters,
  onFormatFilterChange,
  onClearFilters,
  onOpenViewer,
  onOpenUpload,
  onOpenScan,
}: MobileDocumentListProps) {
  return (
    <div className="space-y-4 cv-enter-fast">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar">
        {FORMAT_CHIPS.map((chip) => {
          const active = formatFilter === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => onFormatFilterChange(chip.value)}
              className={`min-h-[40px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[#0F172A] bg-[#0F172A] text-white"
                  : "border-[#E2E8F0] bg-white text-[#475569]"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white px-4 py-12 text-center">
          <FileUp className="mx-auto h-7 w-7 text-[#94A3B8]" />
          <p className="mt-2 text-sm font-medium text-[#0F172A]">
            {hasActiveFilters ? "No documents found" : "No documents uploaded yet"}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={hasActiveFilters ? onClearFilters : onOpenUpload}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#2563EB] px-4 text-sm font-medium text-white"
            >
              {hasActiveFilters ? "Clear filters" : "Upload Document"}
            </button>
            {!hasActiveFilters && (
              <button
                type="button"
                onClick={onOpenScan}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-4 text-sm font-medium text-[#0F766E]"
              >
                <Camera className="h-4 w-4" />
                Scan
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {documents.map((doc) => {
            const meta = getFormatMeta(doc.format);
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => onOpenViewer(doc)}
                className="flex min-h-[76px] w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 text-left transition-colors active:bg-[#F8FAFC]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F1F5F9]">
                  {doc.format === "image" && doc.previewUrl ? (
                    <img
                      src={doc.previewUrl}
                      alt={doc.title}
                      className="h-full w-full object-cover"
                    />
                  ) : doc.format === "pdf" ? (
                    <FileText className="h-5 w-5 text-[#1D4ED8]" />
                  ) : doc.format === "json" ? (
                    <FileCode2 className="h-5 w-5 text-[#0F172A]" />
                  ) : doc.format === "text" ? (
                    <FileText className="h-5 w-5 text-[#475569]" />
                  ) : doc.format === "image" ? (
                    <ImageIcon className="h-5 w-5 text-[#0F766E]" />
                  ) : (
                    <File className="h-5 w-5 text-[#64748B]" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#0F172A]">
                    {doc.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#64748B]">
                    {meta.label} · {formatBytes(doc.sizeBytes)} ·{" "}
                    {doc.trustTier === "tier2_signed" ? "Signed" : "Self"}
                  </p>
                  {doc.qrStripped && (
                    <span className="mt-1 inline-flex rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-medium text-[#0F766E]">
                      QR Stripped
                    </span>
                  )}
                </div>

                <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8]" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
