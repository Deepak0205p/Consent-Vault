"use client";

import { useState } from "react";
import { BadgeCheck, Download, FileJson, Printer, ShieldAlert } from "lucide-react";
import type { ShareSessionSummary } from "@/types/vault";
import { apiFetch } from "@/src/lib/api";

interface MobileSharesTabProps {
  shares: ShareSessionSummary[];
  onRevoke: (shareId: string) => void;
}

interface AuditVerifyResult {
  valid: boolean;
  totalEvents: number;
  brokenAtSeq: number | null;
  headHash: string;
}

interface ReceiptData {
  receiptVersion: string;
  sessionId: string;
  docId: string | null;
  purpose: string;
  verifierName: string;
  fieldsDisclosed: string[];
  viewsUsed: number;
  maxViews: number;
  createdAt: number;
  expiresAt: number;
  revokedAt: number | null;
}

export function MobileSharesTab({ shares, onRevoke }: MobileSharesTabProps) {
  const [audit, setAudit] = useState<AuditVerifyResult | null>(null);
  const [checkingAudit, setCheckingAudit] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const handleVerifyAudit = async () => {
    setCheckingAudit(true);
    try {
      const res = await apiFetch<AuditVerifyResult>("/api/audit/verify");
      setAudit(res);
    } catch {
      setAudit({
        valid: false,
        totalEvents: 0,
        brokenAtSeq: null,
        headHash: "",
      });
    } finally {
      setCheckingAudit(false);
    }
  };

  const handleOpenReceipt = async (shareId: string) => {
    try {
      const data = await apiFetch<ReceiptData>(
        `/api/sessions/${encodeURIComponent(shareId)}/receipt`
      );
      setReceipt(data);
    } catch {
      // ignore
    }
  };

  const handleDownloadJson = () => {
    if (!receipt) return;
    const blob = new Blob([JSON.stringify(receipt, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `consent-receipt-${receipt.sessionId}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2">
        <button
          type="button"
          disabled={checkingAudit}
          onClick={handleVerifyAudit}
          className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#0F172A] text-xs font-medium text-white disabled:opacity-60"
        >
          {checkingAudit ? "Verifying..." : "Verify Audit Chain"}
        </button>
        {audit && (
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              audit.valid
                ? "bg-[#F0FDFA] text-[#0F766E]"
                : "bg-[#FEF2F2] text-[#DC2626]"
            }`}
          >
            {audit.valid ? (
              <BadgeCheck className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            {audit.valid
              ? `Chain Intact (${audit.totalEvents})`
              : `Tampered at #${audit.brokenAtSeq ?? "?"}`}
          </div>
        )}
      </div>

      {shares.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white px-4 py-12 text-center text-sm text-[#64748B]">
          No share sessions created yet.
        </div>
      ) : (
        shares.map((share) => (
          <div
            key={share.id}
            className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#0F172A]">
                  {share.docTitle}
                </p>
                <p className="text-xs text-[#64748B]">
                  {share.purposeLabel} · {share.verifierLabel}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                  share.status === "active"
                    ? "bg-[#F0FDFA] text-[#0F766E]"
                    : share.status === "revoked"
                      ? "bg-[#FEF2F2] text-[#DC2626]"
                      : "bg-[#F1F5F9] text-[#475569]"
                }`}
              >
                {share.status}
              </span>
            </div>

            <div className="flex items-center justify-between border-t border-[#F1F5F9] pt-2.5">
              <span className="text-xs text-[#475569] tabular-nums">
                {share.viewsUsed}/{share.maxViews} · {share.expiresAtLabel}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenReceipt(share.id)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 text-xs font-medium text-[#0F172A]"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  Receipt
                </button>
                {share.status === "active" && (
                  <button
                    type="button"
                    onClick={() => onRevoke(share.id)}
                    className="min-h-[36px] rounded-lg border border-[#E2E8F0] px-3 text-xs font-medium text-[#DC2626]"
                  >
                    Revoke Now
                  </button>
                )}
              </div>
            </div>
          </div>
        ))
      )}

      {receipt && (
        <div className="fixed inset-0 z-50 flex items-end bg-[#0F172A]/45">
          <div className="max-h-[85dvh] w-full overflow-auto rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Consent Receipt
            </h3>
            <pre className="mt-3 overflow-auto rounded-xl bg-[#0F172A] p-3 font-mono text-[11px] text-slate-100">
              {JSON.stringify(receipt, null, 2)}
            </pre>
            <div className="mt-4 grid grid-cols-3 gap-2 print:hidden">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-[#2563EB] text-xs font-medium text-white"
              >
                <Download className="h-3.5 w-3.5" />
                JSON
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] text-xs font-medium"
              >
                <Printer className="h-3.5 w-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] text-xs font-medium text-[#475569]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
