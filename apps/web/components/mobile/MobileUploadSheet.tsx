"use client";

import { useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import type { DocCategory, TrustTier, VaultDocument } from "@/types/vault";
import { detectDocFormat, formatBytes, getFormatMeta } from "@/lib/fileFormat";

interface MobileUploadSheetProps {
  open: boolean;
  onClose: () => void;
  onSave: (doc: VaultDocument) => Promise<void> | void;
}

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT_ATTR =
  ".pdf,.png,.jpg,.jpeg,.webp,.svg,.gif,.json,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.pptx,.zip";

export function MobileUploadSheet({
  open,
  onClose,
  onSave,
}: MobileUploadSheetProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocCategory>("marksheet");
  const [trustTier, setTrustTier] = useState<TrustTier>("tier1_self");
  const [stripQr, setStripQr] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSelectFile = (selected: File | null) => {
    if (!selected) return;
    if (selected.size > MAX_BYTES) {
      setError("File exceeds 25 MB limit.");
      return;
    }
    setError(null);
    setFile(selected);
    setTitle(selected.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " "));
  };

  const handleSave = async () => {
    if (!file || !title.trim() || saving) return;
    setSaving(true);
    const format = detectDocFormat(file);
    let previewUrl: string | undefined;
    let textContent: string | undefined;

    if (format === "image" || format === "pdf" || format === "other") {
      previewUrl = URL.createObjectURL(file);
    }
    if (format === "json" || format === "text") {
      textContent = (await file.text()).slice(0, 100000);
    }

    const doc: VaultDocument = {
      id: `doc_${Date.now()}`,
      title: title.trim(),
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      format,
      category,
      trustTier,
      issuerName:
        trustTier === "tier2_signed"
          ? "RGPV Demo Issuer Studio (Simulated)"
          : "Self-Uploaded by Owner",
      sizeBytes: file.size,
      uploadedAt: new Date().toISOString(),
      qrDetected: stripQr,
      qrStripped: stripQr,
      encryptionLabel: "AES-256-GCM",
      previewUrl,
      textContent,
      activeSharesCount: 0,
      claims: [
        {
          key: "fullName",
          label: "Owner",
          value: "Deepak Singh Patel",
          sensitive: false,
          disclosedByDefault: true,
        },
      ],
    };

    setTimeout(() => {
      void onSave(doc);
      setFile(null);
      setTitle("");
      setSaving(false);
      onClose();
    }, 250);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-[#0F172A]/45 backdrop-blur-[1px] cv-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Upload Document"
        className="cv-sheet-panel max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-[#E2E8F0] bg-white px-4 py-3">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Upload Document
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-[#475569]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-4">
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
              className="flex min-h-[120px] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5"
            >
              <UploadCloud className="h-7 w-7 text-[#2563EB]" />
              <p className="mt-2 text-sm font-medium text-[#0F172A]">
                Tap to choose file
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                PDF, Images, JSON, Text, DOCX (max 25 MB)
              </p>
            </button>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#0F172A]">
                  {file.name}
                </p>
                <p className="text-xs text-[#64748B]">
                  {getFormatMeta(detectDocFormat(file)).label} ·{" "}
                  {formatBytes(file.size)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="min-h-[40px] rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium"
              >
                Change
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-[#DC2626]">
              {error}
            </p>
          )}

          <div>
            <label
              htmlFor="mobile-upload-title"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Document Title
            </label>
            <input
              id="mobile-upload-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="B.Tech Marksheet"
              className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label
              htmlFor="mobile-upload-category"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Category
            </label>
            <select
              id="mobile-upload-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as DocCategory)}
              className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] outline-none focus:border-[#2563EB]"
            >
              <option value="marksheet">Marksheet</option>
              <option value="student_id">Student ID</option>
              <option value="identity_card">Identity Card</option>
              <option value="certificate">Certificate</option>
              <option value="address_proof">Address Proof</option>
              <option value="resume">Resume</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTrustTier("tier1_self")}
              className={`min-h-[44px] rounded-xl border text-xs font-medium ${
                trustTier === "tier1_self"
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#0F172A]"
                  : "border-[#E2E8F0] text-[#475569]"
              }`}
            >
              Tier 1 · Self
            </button>
            <button
              type="button"
              onClick={() => setTrustTier("tier2_signed")}
              className={`min-h-[44px] rounded-xl border text-xs font-medium ${
                trustTier === "tier2_signed"
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#E2E8F0] text-[#475569]"
              }`}
            >
              Tier 2 · Demo Signed
            </button>
          </div>

          <label className="flex min-h-[48px] items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A]">
            <span>Strip embedded QR payload</span>
            <input
              type="checkbox"
              checked={stripQr}
              onChange={(e) => setStripQr(e.target.checked)}
              className="h-5 w-5 accent-[#0F766E]"
            />
          </label>

          <button
            type="button"
            disabled={!file || !title.trim() || saving}
            onClick={handleSave}
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#2563EB] text-base font-medium text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save to Vault"}
          </button>
        </div>
      </div>
    </div>
  );
}
