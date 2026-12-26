"use client";

import { useState } from "react";
import { BadgeCheck, Download, FileJson, Printer, ShieldAlert } from "lucide-react";
import type { ShareSessionSummary } from "@/types/vault";
import { apiFetch } from "@/src/lib/api";

interface DesktopSharesTabProps {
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

export function DesktopSharesTab({ shares, onRevoke }: DesktopSharesTabProps) {
  const [audit, setAudit] = useState<AuditVerifyResult | null>(null);
  const [checkingAudit, setCheckingAudit] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);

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
    setReceiptError(null);
    try {
      const data = await apiFetch<ReceiptData>(
        `/api/sessions/${encodeURIComponent(shareId)}/receipt`
      );
      setReceipt(data);
    } catch (err) {
      setReceiptError(
        err instanceof Error ? err.message : "Failed to load receipt."
      );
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={checkingAudit}
            onClick={handleVerifyAudit}
            className="h-9 rounded-lg bg-[#0F172A] px-3.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {checkingAudit ? "Verifying..." : "Verify Audit Chain"}
          </button>
          {audit && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                audit.valid
                  ? "bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]"
                  : "bg-[#FEF2F2] text-[#DC2626] border border-[#FCA5A5]"
              }`}
            >
              {audit.valid ? (
                <BadgeCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {audit.valid
                ? `Chain Intact (${audit.totalEvents} events)`
                : `Tampered at #${audit.brokenAtSeq ?? "?"}`}
            </span>
          )}
        </div>
        {audit?.headHash && (
          <span className="max-w-xs truncate font-mono text-[11px] text-[#64748B]">
            head: {audit.headHash}
          </span>
        )}
      </div>

      {receiptError && (
        <p role="alert" className="text-xs font-medium text-[#DC2626]">
          {receiptError}
        </p>
      )}

      {shares.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white py-14 text-center text-sm text-[#64748B]">
          No share sessions created yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
              <tr>
                <th className="px-5 py-3">Document</th>
                <th className="px-5 py-3">Purpose &amp; Verifier</th>
                <th className="px-5 py-3">Views</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {shares.map((share) => (
                <tr key={share.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-4 font-medium text-[#0F172A]">
                    {share.docTitle}
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-[#0F172A]">{share.purposeLabel}</p>
                    <p className="text-xs text-[#64748B]">
                      {share.verifierLabel}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-xs text-[#475569] tabular-nums">
                    {share.viewsUsed}/{share.maxViews} · {share.expiresAtLabel}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                        share.status === "active"
                          ? "bg-[#F0FDFA] text-[#0F766E]"
                          : share.status === "revoked"
                            ? "bg-[#FEF2F2] text-[#DC2626]"
                            : "bg-[#F1F5F9] text-[#475569]"
                      }`}
                    >
                      {share.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenReceipt(share.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                      >
                        <FileJson className="h-3.5 w-3.5" />
                        Receipt
                      </button>
                      {share.status === "active" && (
                        <button
                          type="button"
                          onClick={() => onRevoke(share.id)}
                          className="h-8 rounded-lg border border-[#E2E8F0] px-3 text-xs font-medium text-[#DC2626] transition-colors hover:border-[#FCA5A5] hover:bg-[#FEF2F2]"
                        >
                          Revoke Now
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-6 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#0F172A]">
              DPDP Rule 3 Consent Receipt
            </h3>
            <pre className="mt-4 max-h-72 overflow-auto rounded-xl bg-[#0F172A] p-4 font-mono text-[11px] text-slate-100">
              {JSON.stringify(receipt, null, 2)}
            </pre>
            <div className="mt-5 flex items-center justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-medium text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Download JSON
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3.5 text-xs font-medium text-[#0F172A]"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="h-9 rounded-lg border border-[#E2E8F0] px-3.5 text-xs font-medium text-[#475569]"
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
