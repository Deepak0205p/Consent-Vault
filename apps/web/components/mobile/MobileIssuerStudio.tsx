"use client";

import { useState } from "react";
import { BadgeCheck } from "lucide-react";
import { apiFetch } from "@/src/lib/api";

interface MobileIssuerStudioProps {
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
  sdJwtCompact: string;
  verifyMs: number;
}

export function MobileIssuerStudio({
  ownerId,
  defaultName,
  onSigned,
}: MobileIssuerStudioProps) {
  const [fullName, setFullName] = useState(defaultName);
  const [institution, setInstitution] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [department, setDepartment] = useState("");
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
    <div className="space-y-4 cv-enter-fast">
      <form
        onSubmit={handleSubmit}
        className="space-y-3.5 rounded-xl border border-[#E2E8F0] bg-white p-4"
      >
        <div>
          <label
            htmlFor="mobile-issuer-name"
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            Full Name
          </label>
          <input
            id="mobile-issuer-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#2563EB]"
          />
        </div>

        <div>
          <label
            htmlFor="mobile-issuer-inst"
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            Institution
          </label>
          <input
            id="mobile-issuer-inst"
            type="text"
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            placeholder="SOIT, RGPV Bhopal"
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#2563EB]"
          />
        </div>

        <div>
          <label
            htmlFor="mobile-issuer-roll"
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            Roll Number
          </label>
          <input
            id="mobile-issuer-roll"
            type="text"
            value={rollNo}
            onChange={(e) => setRollNo(e.target.value)}
            placeholder="0101CS26DEMO"
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#2563EB]"
          />
        </div>

        <div>
          <label
            htmlFor="mobile-issuer-dept"
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            Department
          </label>
          <input
            id="mobile-issuer-dept"
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="B.Tech CSDS"
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#2563EB]"
          />
        </div>

        <div>
          <label
            htmlFor="mobile-issuer-band"
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            CGPA Range Band
          </label>
          <select
            id="mobile-issuer-band"
            value={bandIdx}
            onChange={(e) => setBandIdx(Number(e.target.value))}
            className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] outline-none focus:border-[#2563EB]"
          >
            {BAND_OPTIONS.map((b, idx) => (
              <option key={b.label} value={idx}>
                {b.label} ({b.min}..{b.max})
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[#DC2626]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#2563EB] text-base font-medium text-white disabled:opacity-60"
        >
          {submitting ? "Signing..." : "Sign & Save to Vault"}
        </button>
      </form>

      {result && (
        <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] px-2.5 py-1 text-xs font-medium text-[#0F766E]">
              <BadgeCheck className="h-3.5 w-3.5" />
              Ed25519 Signed
            </span>
            <span className="font-mono text-xs tabular-nums text-[#475569]">
              {result.verifyMs} ms
            </span>
          </div>
          <p className="break-all font-mono text-xs tabular-nums text-[#0F172A]">
            {result.docId}
          </p>
        </div>
      )}
    </div>
  );
}
