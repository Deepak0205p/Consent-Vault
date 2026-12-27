"use client";

import { useEffect, useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import type { DocCategory, TrustTier, VaultDocument } from "@/types/vault";
import { detectDocFormat, formatBytes, getFormatMeta } from "@/lib/fileFormat";

interface DesktopUploadModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (doc: VaultDocument) => Promise<void> | void;
}

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT_ATTR =
  ".pdf,.png,.jpg,.jpeg,.webp,.svg,.gif,.json,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.pptx,.zip";

export function DesktopUploadModal({
  open,
  onClose,
  onSave,
}: DesktopUploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocCategory>("marksheet");
  const [trustTier, setTrustTier] = useState<TrustTier>("tier1_self");
  const [stripQr, setStripQr] = useState(true);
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
    if (!file || !title.trim() || saving) return;
    setSaving(true);
    const format = detectDocFormat(file);
    let previewUrl: string | undefined;
    let textContent: string | undefined;

    if (format === "image" || format === "pdf" || format === "other") {
      previewUrl = URL.createObjectURL(file);
    }
    if (format === "json" || format === "text") {
      const raw = await file.text();
      textContent = raw.slice(0, 100000);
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
        {
          key: "fileName",
          label: "File",
          value: file.name,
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

  const addSample = () => {
    const sampleDoc: VaultDocument = {
      id: `doc_sample_${Date.now()}`,
      title: "Sample Verification Note",
      fileName: "sample_note_demo.txt",
      mimeType: "text/plain",
      format: "text",
      category: "other",
      trustTier: "tier1_self",
      issuerName: "Self-Uploaded by Owner",
      sizeBytes: 1024,
      uploadedAt: new Date().toISOString(),
      qrDetected: false,
      qrStripped: false,
      encryptionLabel: "AES-256-GCM",
      textContent: "Fictional sample note for Deepak Singh Patel (SOIT, RGPV Bhopal).",
      activeSharesCount: 0,
      claims: [
        {
          key: "fullName",
          label: "Full Name",
          value: "Deepak Singh Patel",
          sensitive: false,
          disclosedByDefault: true,
        },
      ],
    };
    void onSave(sampleDoc);
    onClose();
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
                PDF, Images, JSON, Text, DOCX, CSV — up to 25 MB (local preview only)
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

          {error && (
            <p role="alert" className="text-xs font-medium text-[#DC2626]">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-4">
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
            <div>
              <label
                htmlFor="desktop-upload-category"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Category
              </label>
              <select
                id="desktop-upload-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DocCategory)}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTrustTier("tier1_self")}
              className={`rounded-xl border p-3 text-left transition-colors ${
                trustTier === "tier1_self"
                  ? "border-[#2563EB] bg-[#EFF6FF]"
                  : "border-[#E2E8F0] bg-white"
              }`}
            >
              <p className="text-xs font-semibold text-[#0F172A]">
                Tier 1 · Self-Uploaded
              </p>
            </button>
            <button
              type="button"
              onClick={() => setTrustTier("tier2_signed")}
              className={`rounded-xl border p-3 text-left transition-colors ${
                trustTier === "tier2_signed"
                  ? "border-[#0F766E] bg-[#F0FDFA]"
                  : "border-[#E2E8F0] bg-white"
              }`}
            >
              <p className="text-xs font-semibold text-[#0F172A]">
                Tier 2 · Demo Issuer Signed
              </p>
            </button>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm text-[#0F172A] cursor-pointer">
            <span>Strip embedded QR payload before sharing</span>
            <input
              type="checkbox"
              checked={stripQr}
              onChange={(e) => setStripQr(e.target.checked)}
              className="h-4 w-4 accent-[#0F766E]"
            />
          </label>
        </div>

        <div className="flex items-center justify-between border-t border-[#E2E8F0] px-6 py-4">
          <button
            type="button"
            onClick={addSample}
            className="text-xs font-medium text-[#475569] hover:text-[#0F172A]"
          >
            Add Sample Document
          </button>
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
              disabled={!file || !title.trim() || saving}
              onClick={handleSave}
              className="h-9 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-50 cv-press"
            >
              {saving ? "Saving..." : "Save to Vault"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
