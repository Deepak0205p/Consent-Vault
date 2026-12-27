"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Share2, ShieldAlert, X } from "lucide-react";
import type { VaultDocument } from "@/types/vault";
import { apiFetch } from "@/src/lib/api";

interface MobileShareSheetProps {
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

const FIELD_OPTIONS = [
  { key: "full_name", label: "Full Name" },
  { key: "institution", label: "College" },
  { key: "cgpa_band", label: "CGPA Band" },
  { key: "roll_number", label: "Roll No" },
  { key: "dob", label: "DOB" },
];

export function MobileShareSheet({
  doc,
  ownerId,
  onClose,
  onCreated,
}: MobileShareSheetProps) {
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
        width: 220,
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
    <div className="fixed inset-0 z-50 flex items-end bg-[#0F172A]/45 backdrop-blur-[1px] cv-fade">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share Proof"
        className="cv-sheet-panel max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-[#E2E8F0] bg-white px-4 py-3">
          <h2 className="truncate text-base font-semibold text-[#0F172A]">
            Share Proof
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
          <p className="text-xs text-[#475569]">
            DPDP Rule 3 notice: share only the fields needed for this purpose.
          </p>

          {!shareUrl ? (
            <>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                aria-label="Purpose"
                className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A]"
              >
                {PURPOSES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={verifierName}
                onChange={(e) => setVerifierName(e.target.value)}
                placeholder="Verifier Name"
                className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] px-3.5 text-base text-[#0F172A]"
              />

              <div className="grid grid-cols-2 gap-2">
                {fieldOptions.map((f) => (
                  <label
                    key={f.key}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 text-xs text-[#0F172A]"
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

              {selectedFields.length > 0 && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Receiver Preview
                  </p>
                  <div className="space-y-1.5">
                    {fieldOptions
                      .filter((f) => selectedFields.includes(f.key))
                      .map((f) => (
                        <div
                          key={f.key}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="text-[#64748B]">{f.label}</span>
                          <span className="truncate font-medium text-[#0F172A]">
                            {f.value || "Disclosed"}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {firewall && firewall.trimmedFields.length > 0 && (
                <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-[#1D4ED8]">
                    <ShieldAlert className="h-4 w-4" />
                    Excess fields: {firewall.trimmedFields.join(", ")}
                  </p>
                  <button
                    type="button"
                    onClick={handleAutoTrim}
                    className="mt-2 min-h-[40px] rounded-lg bg-[#2563EB] px-3 text-xs font-medium text-white"
                  >
                    Auto-Trim Excess Fields
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={ttlSeconds}
                  onChange={(e) => setTtlSeconds(Number(e.target.value))}
                  aria-label="Expiry"
                  className="min-h-[48px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base"
                >
                  <option value={900}>15m</option>
                  <option value={3600}>1h</option>
                  <option value={86400}>24h</option>
                </select>
                <select
                  value={maxViews}
                  onChange={(e) => setMaxViews(Number(e.target.value))}
                  aria-label="Max Views"
                  className="min-h-[48px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base"
                >
                  <option value={1}>1 view</option>
                  <option value={2}>2 views</option>
                  <option value={5}>5 views</option>
                </select>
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
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-base font-medium text-white disabled:opacity-50"
              >
                <Share2 className="h-4 w-4" />
                {submitting ? "Creating..." : "Create Share Link & QR"}
              </button>
            </>
          ) : (
            <div className="space-y-4 text-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Share session QR code"
                  className="mx-auto h-[220px] w-[220px] rounded-xl border border-[#E2E8F0] bg-white p-2"
                />
              )}
              <p className="break-all rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 font-mono text-xs">
                {shareUrl}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] text-sm font-medium"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-[#0F766E]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `ConsentVault proof link: ${shareUrl}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[48px] items-center justify-center rounded-xl bg-[#0F766E] text-sm font-medium text-white"
                >
                  WhatsApp
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
