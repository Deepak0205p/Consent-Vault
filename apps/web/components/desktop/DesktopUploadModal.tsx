"use client";

import { useEffect, useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import type { VaultDocument } from "@/types/vault";
import { detectDocFormat, formatBytes, getFormatMeta } from "@/lib/fileFormat";
import { categorizeStudentDocument } from "@/lib/studentDocuments";
import { apiFetch } from "@/src/lib/api";
import { compressScanCanvas } from "@/src/lib/docScanner";

interface DesktopUploadModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (doc: VaultDocument) => Promise<void> | void;
}

const MAX_BYTES = 25 * 1024 * 1024;
const IMAGE_COMPRESS_THRESHOLD = 1_200_000;
const D1_RAW_BINARY_CAP = 1_350_000;
const OCR_SUPPORTED_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const ACCEPT_ATTR = ".pdf,.png,.jpg,.jpeg,.webp";

async function readFileAsBase64(selected: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(selected);
  });
  return dataUrl.includes(",") ? dataUrl.split(",")[1] || "" : dataUrl;
}

async function compressImageFileForVault(
  selected: File
): Promise<{ base64: string; mimeType: string; sizeBytes: number } | null> {
  const objectUrl = URL.createObjectURL(selected);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = objectUrl;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) return null;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);

    let compressed = compressScanCanvas(canvas, 1600, 0.82);
    if (compressed.sizeBytes > D1_RAW_BINARY_CAP) {
      compressed = compressScanCanvas(canvas, 1280, 0.72);
    }
    if (compressed.sizeBytes > D1_RAW_BINARY_CAP || !compressed.base64) {
      return null;
    }
    return {
      base64: compressed.base64,
      mimeType: compressed.mimeType,
      sizeBytes: compressed.sizeBytes,
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function DesktopUploadModal({
  open,
  onClose,
  onSave,
}: DesktopUploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [verifiedChecked, setVerifiedChecked] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelectFile = (selected: File | null) => {
    if (!selected) return;
    if (selected.size > MAX_BYTES) {
      setError("File exceeds 25 MB limit.");
      return;
    }
    setError(null);
    setFile(selected);
    const base = selected.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ");
    setTitle(base);
  };

  const handleSave = async () => {
    if (!file || !title.trim() || !verifiedChecked || saving) return;
    setSaving(true);
    setError(null);
    const format = detectDocFormat(file);
    let previewUrl: string | undefined;
    let textContent: string | undefined;
    let scanBase64: string | undefined;
    let storedMimeType = file.type || "application/octet-stream";
    let storedSizeBytes = file.size;

    if (format === "image" || format === "pdf" || format === "other") {
      previewUrl = URL.createObjectURL(file);
    }
    if (format === "json" || format === "text") {
      const raw = await file.text();
      textContent = raw.slice(0, 100000);
    }

    if (format === "image") {
      if (file.size > IMAGE_COMPRESS_THRESHOLD) {
        const compressed = await compressImageFileForVault(file);
        if (compressed) {
          scanBase64 = compressed.base64;
          storedMimeType = compressed.mimeType;
          storedSizeBytes = compressed.sizeBytes;
        }
      } else if (file.size <= D1_RAW_BINARY_CAP) {
        try {
          scanBase64 = await readFileAsBase64(file);
        } catch {
          scanBase64 = undefined;
        }
      }
    } else if (format === "pdf" || format === "other") {
      if (file.size <= D1_RAW_BINARY_CAP) {
        try {
          scanBase64 = await readFileAsBase64(file);
        } catch {
          scanBase64 = undefined;
        }
      }
    }

    let extractedClaims: VaultDocument["claims"] = [
      {
        key: "fileName",
        label: "File",
        value: file.name,
        sensitive: false,
        disclosedByDefault: true,
      },
    ];
    let extractedFields: Record<string, string> | undefined;

    if (
      (format === "image" || format === "pdf") &&
      scanBase64 &&
      OCR_SUPPORTED_MIMES.has(storedMimeType.toLowerCase())
    ) {
      try {
        const data = (await apiFetch("/api/ocr/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: scanBase64,
            mimeType: storedMimeType === "image/jpg" ? "image/jpeg" : storedMimeType,
          }),
        })) as { extracted?: Record<string, unknown> | null } | null;

        if (data?.extracted && typeof data.extracted === "object") {
          const rawCategory = String(data.extracted.documentCategory ?? "").toLowerCase();
          const labelOverrides: Record<string, string> =
            rawCategory === "aadhaar_card"
              ? {
                  fullName: "Full Name",
                  institution: "Issued By",
                  rollOrRefNo: "Aadhaar Number",
                  dob: "Date of Birth",
                  guardianName: "Father / Guardian",
                  issueDate: "Issued On",
                }
              : rawCategory === "samagra_id"
                ? {
                    rollOrRefNo: "Samagra ID",
                    guardianName: "Head of Family",
                    dob: "Date of Birth",
                  }
                : rawCategory === "bank_passbook"
                  ? {
                      institution: "Bank Name",
                      rollOrRefNo: "Account Number",
                    }
                  : {
                      dob: "Date of Birth",
                    };

          const flatEntries: Array<{ key: string; label: string; value: string }> = [];
          for (const [k, v] of Object.entries(data.extracted)) {
            if (k === "extraFields" && Array.isArray(v)) {
              for (const item of v) {
                if (item && typeof item === "object") {
                  const rec = item as { label?: unknown; value?: unknown };
                  const lbl = String(rec.label ?? "").trim();
                  const val = String(rec.value ?? "").trim();
                  if (lbl && val) {
                    flatEntries.push({
                      key: lbl.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
                      label: lbl,
                      value: val,
                    });
                  }
                }
              }
              continue;
            }
            if (k === "documentType" || k === "documentCategory") continue;
            if (v === null || v === undefined || typeof v === "object") continue;
            const val = String(v).trim();
            if (!val) continue;
            if (rawCategory === "aadhaar_card" && k === "issueDate") continue;
            const label =
              labelOverrides[k] ??
              k
                .replace(/[_-]+/g, " ")
                .replace(/([a-z])([A-Z])/g, "$1 $2")
                .replace(/\b\w/g, (c) => c.toUpperCase());
            flatEntries.push({ key: k, label, value: val });
          }

          if (flatEntries.length > 0) {
            extractedFields = Object.fromEntries(
              flatEntries.map((e) => [e.key, e.value])
            );
            extractedClaims = flatEntries.map((e) => ({
              key: e.key,
              label: e.label,
              value: e.value,
              sensitive: false,
              disclosedByDefault: true,
            }));
          }
        }
      } catch {
        // Fallback to filename claim if OCR is unavailable
      }
    }

    const inferredDocType = categorizeStudentDocument({
      docType: extractedFields?.documentType,
      title: title.trim(),
      fileName: file.name,
      textContent,
      extractedFields,
    });

    const doc: VaultDocument = {
      id: `doc_${Date.now()}`,
      title: title.trim(),
      fileName: file.name,
      mimeType: storedMimeType,
      format,
      category: inferredDocType,
      trustTier: "tier1_self",
      issuerName: "Self-Uploaded by Owner",
      sizeBytes: storedSizeBytes,
      uploadedAt: new Date().toISOString(),
      qrDetected: false,
      qrStripped: false,
      encryptionLabel: "AES-256-GCM",
      previewUrl,
      textContent,
      scanBase64,
      extractedFields,
      activeSharesCount: 0,
      claims: extractedClaims,
    };

    try {
      await onSave(doc);
      setFile(null);
      setTitle("");
      setVerifiedChecked(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-6 backdrop-blur-[2px] cv-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Upload Document"
        className="cv-modal-panel w-full max-w-2xl rounded-2xl border border-[#E2E8F0] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Upload Document
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT_ATTR}
            className="hidden"
            onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
          />

          {!file ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleSelectFile(e.dataTransfer.files?.[0] ?? null);
              }}
              className={`flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed py-10 transition-colors ${
                dragging
                  ? "border-[#2563EB] bg-[#EFF6FF]"
                  : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8]"
              }`}
            >
              <UploadCloud className="h-8 w-8 text-[#2563EB]" />
              <p className="mt-2 text-sm font-medium text-[#0F172A]">
                Drop file here or click to browse
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                PDF, Images, JSON, Text, DOCX, CSV, up to 25 MB
              </p>
            </button>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#0F172A]">
                  {file.name}
                </p>
                <div className="mt-1 flex items-center gap-2 text-xs text-[#64748B]">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                      getFormatMeta(detectDocFormat(file)).badgeClass
                    }`}
                  >
                    {getFormatMeta(detectDocFormat(file)).label}
                  </span>
                  <span>{formatBytes(file.size)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A]"
              >
                Change
              </button>
            </div>
          )}

          {file &&
            detectDocFormat(file) !== "image" &&
            detectDocFormat(file) !== "json" &&
            detectDocFormat(file) !== "text" &&
            file.size > D1_RAW_BINARY_CAP && (
              <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                Files over 1.35 MB save metadata only; encrypted binary preview is omitted.
              </p>
            )}

          {file &&
            detectDocFormat(file) === "image" &&
            file.size > IMAGE_COMPRESS_THRESHOLD && (
              <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                Large image will be compressed to JPEG before encryption.
              </p>
            )}

          {error && (
            <p role="alert" className="text-xs font-medium text-[#DC2626]">
              {error}
            </p>
          )}

          <div>
            <label
              htmlFor="desktop-upload-title"
              className="mb-1.5 block text-xs font-medium text-[#475569]"
            >
              Document Title
            </label>
            <input
              id="desktop-upload-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="B.Tech Marksheet"
              className="h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm text-[#0F172A] cursor-pointer">
            <span>Extracted details are correct and verified by me</span>
            <input
              type="checkbox"
              checked={verifiedChecked}
              onChange={(e) => setVerifiedChecked(e.target.checked)}
              className="h-4 w-4 accent-[#0F766E]"
            />
          </label>
        </div>

        <div className="flex items-center justify-end border-t border-[#E2E8F0] px-6 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-medium text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!file || !title.trim() || !verifiedChecked || saving}
              onClick={handleSave}
              className="h-9 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-50 cv-press"
            >
              {saving ? "Extracting & Saving..." : "Save to Vault"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
