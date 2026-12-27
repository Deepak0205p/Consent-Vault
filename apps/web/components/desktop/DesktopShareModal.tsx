"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Share2, ShieldAlert } from "lucide-react";
import type { VaultDocument } from "@/types/vault";
import { apiFetch } from "@/src/lib/api";
import { GlassModal } from "@/src/components/GlassModal";

interface DesktopShareModalProps {
  doc: VaultDocument | null;
  ownerId: string;
  onClose: () => void;
  onCreated: () => void;
}

interface FirewallResponse {
  riskLevel: string;
  warnings: string[];
  recommendedFields: string[];
  trimmedFields: string[];
}

interface CreateSessionResponse {
  sessionId: string;
  shareToken?: string;
  token?: string;
  shareUrl?: string;
  expiresAt: number;
  maxViews: number;
}

const PURPOSES = [
  { value: "internship", label: "Internship" },
  { value: "pg_room", label: "PG / Hostel" },
  { value: "hackathon", label: "Hackathon" },
  { value: "custom", label: "Custom" },
];

const TTL_OPTIONS = [
  { label: "15m", seconds: 900 },
  { label: "1h", seconds: 3600 },
  { label: "24h", seconds: 86400 },
];

const FIELD_OPTIONS = [
  { key: "full_name", label: "Full Name" },
  { key: "institution", label: "College / Institution" },
  { key: "cgpa_band", label: "CGPA Band" },
  { key: "roll_number", label: "Roll Number" },
  { key: "dob", label: "Date of Birth" },
];

export function DesktopShareModal({
  doc,
  ownerId,
  onClose,
  onCreated,
}: DesktopShareModalProps) {
  const [purpose, setPurpose] = useState("internship");
  const [verifierName, setVerifierName] = useState("");
  const [selectedFields, setSelectedFields] = useState<string[]>([
    "full_name",
  ]);
  const [ttlSeconds, setTtlSeconds] = useState(3600);
  const [maxViews, setMaxViews] = useState(1);
  const [firewall, setFirewall] = useState<FirewallResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [includePhoto, setIncludePhoto] = useState(false);

  const fieldOptions =
    doc?.claims && doc.claims.length > 0
      ? doc.claims.map((c) => ({ key: c.key, label: c.label, value: c.value }))
      : FIELD_OPTIONS.map((f) => ({ key: f.key, label: f.label, value: "" }));

  useEffect(() => {
    setShareUrl(null);
    setQrDataUrl(null);
    setError(null);
    if (doc?.claims && doc.claims.length > 0) {
      setSelectedFields([doc.claims[0].key]);
    } else {
      setSelectedFields(["full_name"]);
    }
  }, [doc?.id]);

  useEffect(() => {
    if (!doc || selectedFields.length === 0) {
      setFirewall(null);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch<FirewallResponse>("/api/firewall/check", {
        method: "POST",
        body: JSON.stringify({ purpose, requestedFields: selectedFields }),
      })
        .then(setFirewall)
        .catch(() => setFirewall(null));
    }, 200);
    return () => clearTimeout(timer);
  }, [doc, purpose, selectedFields]);

  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc, onClose]);

  if (!doc) return null;

  const toggleField = (key: string) => {
    setSelectedFields((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAutoTrim = () => {
    if (!firewall) return;
    setSelectedFields((prev) =>
      prev.filter((f) => !firewall.trimmedFields.includes(f))
    );
  };

  const handleCreate = async () => {
    if (submitting || selectedFields.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<CreateSessionResponse>("/api/sessions", {
        method: "POST",
        body: JSON.stringify({
          docId: doc.id,
          ownerId,
          purpose,
          verifierName: verifierName.trim() || "Verifier",
          allowedFields: selectedFields,
          ttlSeconds,
          maxViews,
        }),
      });
      const resolvedToken = res.shareToken || res.token;
      const liveUrl =
        res.shareUrl ||
        (resolvedToken
          ? `${window.location.origin}/v?token=${encodeURIComponent(resolvedToken)}`
          : `${window.location.origin}/v?token=${encodeURIComponent(res.sessionId)}`);
      setShareUrl(liveUrl);
      const qr = await QRCode.toDataURL(liveUrl, {
        width: 240,
        margin: 2,
        color: { dark: "#000000", light: "#FFFFFF" },
      });
      setQrDataUrl(qr);
      onCreated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create share session."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <GlassModal
      open
      onClose={onClose}
      title={`Share proof · ${doc.title}`}
      closeOnOverlayClick
      widthClass="sm:max-w-[880px]"
      footer={
        shareUrl ? (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="cv-btn cv-btn-primary h-10 px-5 text-xs"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="cv-btn cv-btn-ghost h-10 px-4 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || selectedFields.length === 0}
              onClick={handleCreate}
              className="cv-btn cv-btn-primary h-10 px-5 text-xs"
            >
              <Share2 className="h-3.5 w-3.5" />
              {submitting ? "Generating…" : "Create Share Link & QR"}
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4">
        <div className="glass-inset px-3.5 py-2.5 text-xs text-[var(--cv-text-secondary)]">
          DPDP Rule 3 — purpose limitation: share only the fields this purpose needs. You can revoke anytime.
        </div>

          {!shareUrl ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-7">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="desktop-share-purpose"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Purpose
                    </label>
                    <select
                      id="desktop-share-purpose"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
                    >
                      {PURPOSES.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="desktop-share-verifier"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Verifier Name
                    </label>
                    <input
                      id="desktop-share-verifier"
                      type="text"
                      value={verifierName}
                      onChange={(e) => setVerifierName(e.target.value)}
                      placeholder="Acme HR"
                      className="h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-[#475569]">
                    Fields to Disclose
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {fieldOptions.map((f) => (
                      <label
                        key={f.key}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A]"
                      >
                        <input
                          type="checkbox"
                          checked={selectedFields.includes(f.key)}
                          onChange={() => toggleField(f.key)}
                          className="h-4 w-4 accent-[#2563EB]"
                        />
                        <span className="truncate">{f.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {doc.format === "image" && doc.previewUrl && (
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]">
                    <span>Include photo preview for receiver</span>
                    <input
                      type="checkbox"
                      checked={includePhoto}
                      onChange={(e) => setIncludePhoto(e.target.checked)}
                      className="h-4 w-4 accent-[#0F766E]"
                    />
                  </label>
                )}

                {firewall && firewall.trimmedFields.length > 0 && (
                  <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#0F172A]">
                    <div className="flex items-center gap-1.5 font-semibold text-[#1D4ED8]">
                      <ShieldAlert className="h-4 w-4" />
                      Purpose Over-Sharing Alert ({firewall.riskLevel})
                    </div>
                    <p className="mt-1 text-[#475569]">
                      Excess fields: {firewall.trimmedFields.join(", ")}
                    </p>
                    <button
                      type="button"
                      onClick={handleAutoTrim}
                      className="mt-2 h-8 rounded-lg bg-[#2563EB] px-3 text-xs font-medium text-white hover:bg-[#1D4ED8] cv-press"
                    >
                      Auto-Trim Excess Fields
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="desktop-share-ttl"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Expiry
                    </label>
                    <select
                      id="desktop-share-ttl"
                      value={ttlSeconds}
                      onChange={(e) => setTtlSeconds(Number(e.target.value))}
                      className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
                    >
                      {TTL_OPTIONS.map((t) => (
                        <option key={t.label} value={t.seconds}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="desktop-share-views"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Max Views
                    </label>
                    <select
                      id="desktop-share-views"
                      value={maxViews}
                      onChange={(e) => setMaxViews(Number(e.target.value))}
                      className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
                    >
                      <option value={1}>1 view</option>
                      <option value={2}>2 views</option>
                      <option value={5}>5 views</option>
                    </select>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-[#DC2626]">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitting || selectedFields.length === 0}
                  onClick={handleCreate}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50 cv-press"
                >
                  <Share2 className="h-4 w-4" />
                  {submitting ? "Creating..." : "Create Share Link & QR"}
                </button>
              </div>

              <div className="md:col-span-5">
                <div className="sticky top-0 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0F172A] px-4 py-3 text-white">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-[#94A3B8]">
                        Receiver Preview
                      </p>
                      <p className="text-sm font-semibold">{doc.title}</p>
                    </div>
                  </div>
                  <div className="space-y-3 p-4">
                    {includePhoto && doc.format === "image" && doc.previewUrl && (
                      <img
                        src={doc.previewUrl}
                        alt="Document photo preview"
                        className="max-h-40 w-full rounded-xl border border-[#E2E8F0] bg-white object-contain"
                      />
                    )}
                    {selectedFields.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        Select at least one field to preview.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white">
                        {fieldOptions
                          .filter((f) => selectedFields.includes(f.key))
                          .map((f) => (
                            <div
                              key={f.key}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                            >
                              <span className="text-[#64748B]">{f.label}</span>
                              <span className="truncate font-semibold text-[#0F172A]">
                                {f.value || "Disclosed"}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}
                    <p className="text-[11px] text-[#64748B]">
                      Self uploaded and verified by owner
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Share session QR code"
                  className="mx-auto h-[220px] w-[220px] rounded-xl border border-[#E2E8F0] bg-white p-2"
                />
              )}
              <p className="break-all rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 font-mono text-xs text-[#0F172A]">
                {shareUrl}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A]"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-[#0F766E]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copied ? "Copied" : "Copy Link"}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `ConsentVault proof link: ${shareUrl}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-10 items-center justify-center rounded-lg bg-[#0F766E] text-xs font-medium text-white"
                >
                  Share on WhatsApp
                </a>
              </div>
            </div>
          )}
        </div>
    </GlassModal>
  );
}
