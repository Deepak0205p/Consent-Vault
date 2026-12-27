"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Copy, Lock, LogOut } from "lucide-react";
import type { ShareSessionSummary, UserProfileUI, VaultDocument } from "@/types/vault";
import { formatBytes, getInitials } from "@/lib/fileFormat";

interface DesktopProfileViewProps {
  profile: UserProfileUI;
  documents: VaultDocument[];
  shares: ShareSessionSummary[];
  onCopy: (label: string, value: string) => void;
  onSignOut: () => void;
}

const TOTAL_BASE_CLAIMS = 5;

export function DesktopProfileView({
  profile,
  documents,
  shares,
  onCopy,
  onSignOut,
}: DesktopProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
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

  const counts = {
    pdf: documents.filter((d) => d.format === "pdf").length,
    image: documents.filter((d) => d.format === "image").length,
    json: documents.filter((d) => d.format === "json").length,
    other: documents.filter((d) => d.format === "text" || d.format === "other")
      .length,
  };

  const handleCopy = (key: string, label: string, value: string) => {
    onCopy(label, value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="grid grid-cols-2 gap-6">
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0F172A] text-sm font-semibold text-white">
            {getInitials(displayName)}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[#0F172A]">
              {displayName}
            </h2>
            <div className="mt-1 flex items-center gap-2">
              <span className="truncate text-xs text-[#64748B]">
                {profile.email}
              </span>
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

        <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
          <div>
            <label
              htmlFor="desktop-profile-name"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Display Name
            </label>
            <input
              id="desktop-profile-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
              <p className="text-[#64748B]">Institution</p>
              <p className="mt-0.5 font-medium text-[#0F172A]">
                {profile.institution}
              </p>
            </div>
            <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
              <p className="text-[#64748B]">Team</p>
              <p className="mt-0.5 font-medium text-[#0F172A]">
                {profile.team}
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-[#E2E8F0] pt-4">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </section>

      <div className="space-y-6 cv-enter-fast">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Demo Identity Reference
            </h3>
            <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
              Fictional Demo Values
            </span>
          </div>

          <div className="space-y-2 text-sm">
            {[
              { key: "roll", label: "Demo Roll No", value: profile.demoRollNo },
              {
                key: "mask",
                label: "Masked ID Ref",
                value: profile.maskedDemoId,
              },
              { key: "band", label: "Default CGPA Band", value: "8.0–8.4" },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5"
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
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-white"
                >
                  {copiedKey === item.key ? (
                    <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between text-sm">
            <h3 className="font-semibold text-[#0F172A]">Vault Storage</h3>
            <span className="text-xs text-[#64748B] tabular-nums">
              {formatBytes(profile.storageUsedBytes)} /{" "}
              {formatBytes(profile.storageQuotaBytes)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all"
              style={{ width: `${Math.max(usedPct, 2)}%` }}
            />
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="rounded-lg bg-[#F8FAFC] py-2">
              <p className="font-semibold text-[#0F172A]">{counts.pdf}</p>
              <p className="text-[#64748B]">PDF</p>
            </div>
            <div className="rounded-lg bg-[#F8FAFC] py-2">
              <p className="font-semibold text-[#0F172A]">{counts.image}</p>
              <p className="text-[#64748B]">Images</p>
            </div>
            <div className="rounded-lg bg-[#F8FAFC] py-2">
              <p className="font-semibold text-[#0F172A]">{counts.json}</p>
              <p className="text-[#64748B]">SD-JWT</p>
            </div>
            <div className="rounded-lg bg-[#F8FAFC] py-2">
              <p className="font-semibold text-[#0F172A]">{counts.other}</p>
              <p className="text-[#64748B]">Other</p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Minimization Rate
            </h3>
            <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E]">
              {shares.length} {shares.length === 1 ? "share" : "shares"}
            </span>
          </div>
          <p className="text-3xl font-semibold tracking-[-0.02em] text-[#0F766E] tabular-nums">
            {minimizationRate === null ? "—" : `${minimizationRate}%`}
          </p>
          <p className="text-xs text-[#64748B]">
            Average share of fields withheld across active and past links.
          </p>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Privacy Defaults
          </h3>
          <label className="flex items-center justify-between text-sm text-[#475569] cursor-pointer">
            <span>Strip QR payloads on upload</span>
            <input
              type="checkbox"
              checked={stripQr}
              onChange={(e) => setStripQr(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F766E]"
            />
          </label>
          <label className="flex items-center justify-between text-sm text-[#475569] cursor-pointer">
            <span>Hide DOB &amp; Address by default</span>
            <input
              type="checkbox"
              checked={hideSensitive}
              onChange={(e) => setHideSensitive(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F766E]"
            />
          </label>
          <div className="flex items-center justify-between text-sm text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
              Dynamic watermark on shared cards
            </span>
            <span className="text-xs font-medium text-[#0F766E]">Locked ON</span>
          </div>
        </section>
      </div>
    </div>
  );
}
