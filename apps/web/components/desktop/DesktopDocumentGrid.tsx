"use client";

import { useState } from "react";
import {
  BadgeCheck,
  Camera,
  Download,
  Eye,
  File,
  FileUp,
  LayoutGrid,
  List,
  Trash2,
} from "lucide-react";
import type { DocFormat, TrustTier, VaultDocument } from "@/types/vault";
import {
  formatBytes,
  formatDateShort,
  getFormatMeta,
  triggerFileDownload,
} from "@/lib/fileFormat";

interface DesktopDocumentGridProps {
  documents: VaultDocument[];
  totalCount: number;
  formatFilter: "all" | DocFormat;
  tierFilter: "all" | TrustTier;
  hasActiveFilters: boolean;
  onFormatFilterChange: (value: "all" | DocFormat) => void;
  onTierFilterChange: (value: "all" | TrustTier) => void;
  onClearFilters: () => void;
  onOpenViewer: (doc: VaultDocument) => void;
  onOpenUpload: () => void;
  onOpenScan: () => void;
  onDelete: (docId: string) => void;
}

const FORMAT_CHIPS: { value: "all" | DocFormat; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pdf", label: "PDF" },
  { value: "image", label: "Images" },
  { value: "json", label: "SD-JWT / JSON" },
  { value: "text", label: "Text" },
  { value: "other", label: "Other" },
];

export function DesktopDocumentGrid({
  documents,
  totalCount,
  formatFilter,
  tierFilter,
  hasActiveFilters,
  onFormatFilterChange,
  onTierFilterChange,
  onClearFilters,
  onOpenViewer,
  onOpenUpload,
  onOpenScan,
  onDelete,
}: DesktopDocumentGridProps) {
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="space-y-5 cv-enter-fast">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FORMAT_CHIPS.map((chip) => {
            const active = formatFilter === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => onFormatFilterChange(chip.value)}
                className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors border ${
                  active
                    ? "bg-[#0F172A] text-white border-[#0F172A]"
                    : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <select
            aria-label="Filter by trust tier"
            value={tierFilter}
            onChange={(e) =>
              onTierFilterChange(e.target.value as "all" | TrustTier)
            }
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] outline-none focus:border-[#2563EB]"
          >
            <option value="all">All Tiers</option>
            <option value="tier2_signed">Tier 2 Signed</option>
            <option value="tier1_self">Tier 1 Self</option>
          </select>

          <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-white p-0.5">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setViewMode("grid")}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                viewMode === "grid"
                  ? "bg-[#F1F5F9] text-[#0F172A]"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="List view"
              onClick={() => setViewMode("list")}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                viewMode === "list"
                  ? "bg-[#F1F5F9] text-[#0F172A]"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>

          <span className="text-xs text-[#64748B] tabular-nums">
            {documents.length === totalCount
              ? `${totalCount} files`
              : `${documents.length} of ${totalCount}`}
          </span>
        </div>
      </div>

      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white py-16 text-center">
          <FileUp className="mx-auto h-7 w-7 text-[#94A3B8]" />
          <p className="mt-3 text-sm font-medium text-[#0F172A]">
            {hasActiveFilters ? "No documents found" : "No documents uploaded yet"}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={hasActiveFilters ? onClearFilters : onOpenUpload}
              className="inline-flex h-9 items-center rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] cv-press"
            >
              {hasActiveFilters ? "Clear filters" : "Upload Document"}
            </button>
            {!hasActiveFilters && (
              <button
                type="button"
                onClick={onOpenScan}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-4 text-xs font-medium text-[#0F766E] transition-colors hover:bg-[#CCFBF1]"
              >
                <Camera className="h-3.5 w-3.5" />
                Scan Document
              </button>
            )}
          </div>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
          {documents.map((doc) => {
            const meta = getFormatMeta(doc.format);
            const isConfirming = confirmDeleteId === doc.id;
            return (
              <article
                key={doc.id}
                className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white transition-colors hover:border-[#CBD5E1]"
              >
                <div className="relative flex h-36 items-center justify-center overflow-hidden border-b border-[#E2E8F0] bg-[#F1F5F9]">
                  {doc.format === "image" && doc.previewUrl ? (
                    <img
                      src={doc.previewUrl}
                      alt={doc.title}
                      className="h-full w-full object-cover"
                    />
                  ) : doc.format === "pdf" ? (
                    <div className="flex h-24 w-20 flex-col justify-between rounded-md border border-[#CBD5E1] bg-white p-2.5 shadow-sm">
                      <div className="space-y-1.5">
                        <div className="h-1.5 w-10 rounded bg-[#0F172A]" />
                        <div className="h-1 w-full rounded bg-[#CBD5E1]" />
                        <div className="h-1 w-4/5 rounded bg-[#CBD5E1]" />
                        <div className="h-1 w-3/5 rounded bg-[#CBD5E1]" />
                      </div>
                      <span className="self-start rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                        PDF
                      </span>
                    </div>
                  ) : doc.format === "json" ? (
                    <pre className="h-full w-full overflow-hidden bg-[#0F172A] p-4 font-mono text-[11px] tabular-nums leading-relaxed text-slate-300">
{`{
  "typ": "sd+jwt",
  "_sd_alg": "sha-256",
  "cgpa_band": [80, 84]
}`}
                    </pre>
                  ) : doc.format === "text" ? (
                    <div className="h-full w-full bg-white p-4 font-mono text-[11px] tabular-nums leading-relaxed text-[#475569]">
                      <p className="line-clamp-5 whitespace-pre-wrap">
                        {doc.textContent}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-[#475569]">
                      <File className="h-8 w-8 text-[#64748B]" />
                      <span className="text-[11px] font-semibold uppercase tracking-wide">
                        {doc.fileName.split(".").pop() || "FILE"}
                      </span>
                    </div>
                  )}

                  <span
                    className={`absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      doc.trustTier === "tier2_signed"
                        ? "bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]"
                        : "bg-white text-[#475569] border border-[#E2E8F0]"
                    }`}
                  >
                    {doc.trustTier === "tier2_signed" && (
                      <BadgeCheck className="h-3 w-3" />
                    )}
                    {doc.trustTier === "tier2_signed" ? "Signed" : "Self"}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h3 className="truncate text-sm font-semibold text-[#0F172A]">
                    {doc.title}
                  </h3>
                  <p className="truncate text-xs text-[#64748B]">
                    {doc.fileName} · {formatBytes(doc.sizeBytes)} ·{" "}
                    {formatDateShort(doc.uploadedAt)}
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                    <span
                      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    {doc.qrStripped && (
                      <span className="inline-flex items-center rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-medium text-[#0F766E]">
                        QR Stripped
                      </span>
                    )}
                    {doc.activeSharesCount > 0 && (
                      <span className="text-[11px] text-[#64748B]">
                        {doc.activeSharesCount}{" "}
                        {doc.activeSharesCount === 1 ? "share" : "shares"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenViewer(doc)}
                    className="inline-flex h-8 items-center gap-1.5 text-xs font-medium text-[#2563EB] transition-colors hover:text-[#1D4ED8]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Open Viewer
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(doc.id);
                          setConfirmDeleteId(null);
                        }}
                        className="h-7 rounded-md bg-[#DC2626] px-2 text-[11px] font-medium text-white"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-7 rounded-md border border-[#E2E8F0] px-2 text-[11px] font-medium text-[#475569]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Download ${doc.title}`}
                        onClick={() =>
                          triggerFileDownload(
                            doc.fileName,
                            doc.previewUrl,
                            doc.textContent,
                            doc.mimeType
                          )
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${doc.title}`}
                        onClick={() => setConfirmDeleteId(doc.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Format</th>
                <th className="px-4 py-3">Trust Tier</th>
                <th className="px-4 py-3">Size / Added</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {documents.map((doc) => {
                const meta = getFormatMeta(doc.format);
                return (
                  <tr
                    key={doc.id}
                    className="transition-colors hover:bg-[#F8FAFC]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0F172A]">{doc.title}</p>
                      <p className="text-xs text-[#64748B]">{doc.fileName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                          doc.trustTier === "tier2_signed"
                            ? "bg-[#F0FDFA] text-[#0F766E]"
                            : "bg-[#F1F5F9] text-[#475569]"
                        }`}
                      >
                        {doc.trustTier === "tier2_signed" && (
                          <BadgeCheck className="h-3.5 w-3.5" />
                        )}
                        {doc.trustTier === "tier2_signed"
                          ? "Tier 2 Signed"
                          : "Tier 1 Self"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475569] tabular-nums">
                      {formatBytes(doc.sizeBytes)} ·{" "}
                      {formatDateShort(doc.uploadedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenViewer(doc)}
                          className="h-8 rounded-lg px-2.5 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF]"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          aria-label={`Download ${doc.title}`}
                          onClick={() =>
                            triggerFileDownload(
                              doc.fileName,
                              doc.previewUrl,
                              doc.textContent,
                              doc.mimeType
                            )
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${doc.title}`}
                          onClick={() => onDelete(doc.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
