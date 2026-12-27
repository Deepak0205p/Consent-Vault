"use client";

import { useState } from "react";
import { BadgeCheck } from "lucide-react";
import { apiFetch } from "@/src/lib/api";

interface DesktopIssuerStudioProps {
  ownerId: string;
  defaultName: string;
  onSigned: () => void;
}

const BAND_OPTIONS = [
  { label: "6.0–6.4", min: 60, max: 64 },
  { label: "6.5–6.9", min: 65, max: 69 },
  { label: "7.0–7.4", min: 70, max: 74 },
  { label: "7.5–7.9", min: 75, max: 79 },
  { label: "8.0–8.4", min: 80, max: 84 },
  { label: "8.5–8.9", min: 85, max: 89 },
  { label: "9.0–9.4", min: 90, max: 94 },
  { label: "9.5–10.0", min: 95, max: 100 },
];

interface SignResult {
  docId: string;
  publicKeyB64u: string;
  sdJwtCompact: string;
  verifyMs: number;
}

export function DesktopIssuerStudio({
  ownerId,
  defaultName,
  onSigned,
}: DesktopIssuerStudioProps) {
  const [fullName, setFullName] = useState(defaultName);
  const [institution, setInstitution] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [department, setDepartment] = useState("");
  const [dob, setDob] = useState("");
  const [bandIdx, setBandIdx] = useState(4);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SignResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!fullName.trim() || !institution.trim()) {
      setError("Full name and institution are required.");
      return;
    }
    const band = BAND_OPTIONS[bandIdx];
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<SignResult>("/api/issuer/sign", {
        method: "POST",
        body: JSON.stringify({
          ownerId,
          fullName: fullName.trim(),
          institution: institution.trim(),
          rollNo: rollNo.trim(),
          department: department.trim(),
          dob: dob.trim(),
          cgpaMinScaled: band.min,
          cgpaMaxScaled: band.max,
        }),
      });
      setResult(res);
      onSigned();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signing failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-6">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6"
      >
        <h2 className="text-sm font-semibold text-[#0F172A]">
          Issue Tier 2 Ed25519 Credential
        </h2>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="desktop-issuer-name"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Full Name
            </label>
            <input
              id="desktop-issuer-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label
              htmlFor="desktop-issuer-inst"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Institution
            </label>
            <input
              id="desktop-issuer-inst"
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="SOIT, RGPV Bhopal"
              className="h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="desktop-issuer-roll"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Roll Number
            </label>
            <input
              id="desktop-issuer-roll"
              type="text"
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value)}
              placeholder="0101CS26DEMO"
              className="h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label
              htmlFor="desktop-issuer-dept"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Department
            </label>
            <input
              id="desktop-issuer-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="B.Tech CSDS"
              className="h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="desktop-issuer-band"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              CGPA Range Band (scaled integer)
            </label>
            <select
              id="desktop-issuer-band"
              value={bandIdx}
              onChange={(e) => setBandIdx(Number(e.target.value))}
              className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
            >
              {BAND_OPTIONS.map((b, idx) => (
                <option key={b.label} value={idx}>
                  {b.label} ({b.min}..{b.max})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="desktop-issuer-dob"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Date of Birth
            </label>
            <input
              id="desktop-issuer-dob"
              type="text"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              placeholder="YYYY-MM-DD"
              className="h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[#DC2626]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex h-10 w-full items-center justify-center rounded-lg bg-[#2563EB] text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60 cv-press"
        >
          {submitting ? "Signing..." : "Sign & Save to Vault"}
        </button>
      </form>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        {result ? (
          <div className="space-y-4 cv-enter-fast">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-xs font-medium text-[#0F766E]">
                <BadgeCheck className="h-3.5 w-3.5" />
                Ed25519 Signed
              </span>
              <span className="text-xs font-mono text-[#475569] tabular-nums">
                verifyMs: {result.verifyMs} ms
              </span>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <p className="text-[#64748B]">Document ID</p>
              <p className="mt-0.5 break-all font-mono text-[#0F172A] tabular-nums">
                {result.docId}
              </p>
            </div>

            <div>
              <p className="mb-1 text-xs font-medium text-[#475569]">
                SD-JWT Compact
              </p>
              <pre className="max-h-48 overflow-auto rounded-lg bg-[#0F172A] p-3 font-mono text-[11px] tabular-nums break-all whitespace-pre-wrap text-slate-100">
                {result.sdJwtCompact}
              </pre>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#64748B]">
            Signed Ed25519 credential output will appear here.
          </p>
        )}
      </div>
    </div>
  );
}
