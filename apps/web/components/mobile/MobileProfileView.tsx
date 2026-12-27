"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Copy, Lock, LogOut } from "lucide-react";
import type { ShareSessionSummary, UserProfileUI, VaultDocument } from "@/types/vault";
import { formatBytes, getInitials } from "@/lib/fileFormat";

interface MobileProfileViewProps {
  profile: UserProfileUI;
  documents: VaultDocument[];
  shares: ShareSessionSummary[];
  onCopy: (label: string, value: string) => void;
  onSignOut: () => void;
}

const TOTAL_BASE_CLAIMS = 5;

export function MobileProfileView({
  profile,
  documents,
  shares,
  onCopy,
  onSignOut,
}: MobileProfileViewProps) {
  const [stripQr, setStripQr] = useState(true);
  const [hideSensitive, setHideSensitive] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const usedPct = Math.min(
    100,
    Math.round((profile.storageUsedBytes / profile.storageQuotaBytes) * 100)
  );

  const minimizationRate =
    shares.length === 0
      ? null
      : Math.round(
          shares.reduce((sum, s) => {
            const disclosed = s.fieldsShared?.length ?? 0;
            const total = Math.max(TOTAL_BASE_CLAIMS, disclosed);
            const withheld = Math.max(0, total - disclosed);
            return sum + (withheld / total) * 100;
          }, 0) / shares.length
        );

  const handleCopy = (key: string, label: string, value: string) => {
    onCopy(label, value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="space-y-4 cv-enter-fast">
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-sm font-semibold text-white">
            {getInitials(profile.displayName)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-[#0F172A]">
              {profile.displayName}
            </p>
            <p className="truncate text-xs text-[#64748B]">{profile.email}</p>
            <div className="mt-1">
              {profile.emailVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-medium text-[#0F766E]">
                  <CheckCircle2 className="h-3 w-3" />
                  Verified
                </span>
              ) : (
                <Link
                  href="/verify-email"
                  className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                >
                  Unverified
                </Link>
              )}
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-[#475569]">
          {profile.institution} · {profile.team}
        </p>
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#0F172A]">
            Fictional Demo Values
          </h2>
        </div>
        {[
          { key: "roll", label: "Demo Roll No", value: profile.demoRollNo },
          { key: "mask", label: "Masked ID Ref", value: profile.maskedDemoId },
          { key: "band", label: "Default CGPA Band", value: "8.0–8.4" },
        ].map((item) => (
          <div
            key={item.key}
            className="flex min-h-[52px] items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
          >
            <div>
              <p className="text-[11px] text-[#64748B]">{item.label}</p>
              <p className="font-mono text-xs tabular-nums font-medium text-[#0F172A]">
                {item.value}
              </p>
            </div>
            <button
              type="button"
              aria-label={`Copy ${item.label}`}
              onClick={() => handleCopy(item.key, item.label, item.value)}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-[#475569]"
            >
              {copiedKey === item.key ? (
                <Check className="h-4 w-4 text-[#0F766E]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#0F172A]">
            Vault Storage ({documents.length} files)
          </span>
          <span className="text-[#64748B] tabular-nums">
            {formatBytes(profile.storageUsedBytes)} /{" "}
            {formatBytes(profile.storageQuotaBytes)}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
          <div
            className="h-full rounded-full bg-[#2563EB]"
            style={{ width: `${Math.max(usedPct, 2)}%` }}
          />
        </div>
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#0F172A]">
            Minimization Rate
          </span>
          <span className="rounded-full bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-medium text-[#0F766E]">
            {shares.length} {shares.length === 1 ? "share" : "shares"}
          </span>
        </div>
        <p className="text-2xl font-semibold tracking-[-0.02em] text-[#0F766E] tabular-nums">
          {minimizationRate === null ? "—" : `${minimizationRate}%`}
        </p>
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3 text-sm text-[#475569]">
        <label className="flex min-h-[44px] items-center justify-between">
          <span>Strip QR payloads on upload</span>
          <input
            type="checkbox"
            checked={stripQr}
            onChange={(e) => setStripQr(e.target.checked)}
            className="h-5 w-5 accent-[#0F766E]"
          />
        </label>
        <label className="flex min-h-[44px] items-center justify-between">
          <span>Hide DOB &amp; Address by default</span>
          <input
            type="checkbox"
            checked={hideSensitive}
            onChange={(e) => setHideSensitive(e.target.checked)}
            className="h-5 w-5 accent-[#0F766E]"
          />
        </label>
        <div className="flex min-h-[36px] items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
            Dynamic watermark
          </span>
          <span className="text-xs font-medium text-[#0F766E]">ON</span>
        </div>
      </section>

      <button
        type="button"
        onClick={onSignOut}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-[#0F172A]"
      >
        <LogOut className="h-4 w-4" />
        Sign Out
      </button>
    </div>
  );
}
