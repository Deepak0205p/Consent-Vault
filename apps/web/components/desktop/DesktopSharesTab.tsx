"use client";

import { useState } from "react";
import { BadgeCheck, FileJson, Search, ShieldAlert } from "lucide-react";
import type { ShareSessionSummary } from "@/types/vault";
import { apiFetch } from "@/src/lib/api";
import { DesktopReceiptModal, type ReceiptPayload } from "./DesktopReceiptModal";

interface DesktopSharesTabProps {
  shares: ShareSessionSummary[];
  onRevoke: (shareId: string) => void;
  ownerId?: string;
  onRevokeAll?: () => Promise<void> | void;
}

interface AuditVerifyResult {
  valid: boolean;
  totalEvents: number;
  checkedCount?: number;
  brokenAtSeq: number | null;
  headHash: string;
}

interface TraceResult {
  found: boolean;
  watermarkCode?: string;
  docTitle?: string;
  verifierLabel?: string;
  purposeLabel?: string;
  status?: string;
  viewsUsed?: number;
  maxViews?: number;
  createdAt?: number;
  revokedAt?: number | null;
  auditHeadHash?: string;
}

export function DesktopSharesTab({
  shares,
  onRevoke,
  ownerId = "demo-deepak-rgpv",
  onRevokeAll,
}: DesktopSharesTabProps) {
  const [audit, setAudit] = useState<AuditVerifyResult | null>(null);
  const [checkingAudit, setCheckingAudit] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [confirmPanic, setConfirmPanic] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);
  const [panicToast, setPanicToast] = useState<string | null>(null);
  const [traceCode, setTraceCode] = useState("");
  const [tracing, setTracing] = useState(false);
  const [traceResult, setTraceResult] = useState<TraceResult | null>(null);
  const [traceNotFound, setTraceNotFound] = useState(false);

  const activeCount = shares.filter((s) => s.status === "active").length;

  const handleVerifyAudit = async () => {
    setCheckingAudit(true);
    try {
      const res = await apiFetch<AuditVerifyResult>("/api/audit/verify");
      setAudit(res);
    } catch {
      setAudit({
        valid: false,
        totalEvents: 0,
        checkedCount: 0,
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
      const data = await apiFetch<ReceiptPayload>(
        `/api/sessions/${encodeURIComponent(shareId)}/receipt?ownerId=${encodeURIComponent(ownerId)}`
      );
      setReceipt(data);
    } catch (err) {
      setReceiptError(
        err instanceof Error ? err.message : "Failed to load receipt."
      );
    }
  };

  const handleConfirmPanic = async () => {
    setRevokingAll(true);
    try {
      const res = await apiFetch<{ revokedCount: number }>("/api/sessions/revoke-all", {
        method: "POST",
        body: JSON.stringify({ ownerId }),
      });
      setConfirmPanic(false);
      setPanicToast(`Revoked ${res.revokedCount} active links`);
      setTimeout(() => setPanicToast(null), 4000);
      if (onRevokeAll) await onRevokeAll();
    } catch (err) {
      setReceiptError(
        err instanceof Error ? err.message : "Panic revoke failed."
      );
    } finally {
      setRevokingAll(false);
    }
  };

  const handleTrace = async () => {
    const code = traceCode.trim().toUpperCase();
    if (!code) return;
    setTracing(true);
    setTraceNotFound(false);
    setTraceResult(null);
    try {
      const res = await apiFetch<TraceResult>(
        `/api/audit/trace?code=${encodeURIComponent(code)}&ownerId=${encodeURIComponent(ownerId)}`
      );
      if (res.found) {
        setTraceResult(res);
      } else {
        setTraceNotFound(true);
      }
    } catch {
      setTraceNotFound(true);
    } finally {
      setTracing(false);
    }
  };

  return (
    <div className="space-y-5 cv-enter-fast">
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
          <span className="max-w-xs truncate font-mono text-[11px] tabular-nums text-[#64748B]">
            head: {audit.headHash}
          </span>
        )}
        {activeCount > 0 && (
          <div className="flex items-center gap-2">
            {confirmPanic ? (
              <>
                <button
                  type="button"
                  disabled={revokingAll}
                  onClick={handleConfirmPanic}
                  className="h-9 rounded-lg bg-[#DC2626] px-3.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {revokingAll ? "Revoking..." : "Confirm Kill All"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPanic(false)}
                  className="h-9 rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmPanic(true)}
                className="h-9 rounded-lg border border-[#FCA5A5] bg-white px-3.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                Revoke All ({activeCount})
              </button>
            )}
          </div>
        )}
      </div>

      {panicToast && (
        <div className="rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white">
          {panicToast}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={traceCode}
            onChange={(e) => setTraceCode(e.target.value)}
            placeholder="Trace Watermark ID (CV-XXXXXX)"
            className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-3 font-mono text-xs tabular-nums text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <button
          type="button"
          disabled={tracing || !traceCode.trim()}
          onClick={handleTrace}
          className="h-9 rounded-lg bg-[#2563EB] px-3.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {tracing ? "Tracing..." : "Trace"}
        </button>
        {traceNotFound && (
          <span className="text-xs font-medium text-[#DC2626]">
            No matching session found
          </span>
        )}
      </div>

      {traceResult && (
        <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-4 text-xs text-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
              {traceResult.watermarkCode}
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 font-medium capitalize text-[#0F766E] border border-[#99F6E4]">
              {traceResult.status}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-3">
            <div>
              <span className="text-[#64748B]">Verifier</span>
              <p className="font-medium">{traceResult.verifierLabel}</p>
            </div>
            <div>
              <span className="text-[#64748B]">Purpose</span>
              <p className="font-medium">{traceResult.purposeLabel}</p>
            </div>
            <div>
              <span className="text-[#64748B]">Views</span>
              <p className="font-medium tabular-nums">
                {traceResult.viewsUsed}/{traceResult.maxViews}
              </p>
            </div>
          </div>
          {traceResult.auditHeadHash && (
            <p className="mt-2 truncate font-mono text-[11px] tabular-nums text-[#64748B]">
              audit_head: {traceResult.auditHeadHash}
            </p>
          )}
        </div>
      )}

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
        <DesktopReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
      )}
    </div>
  );
}
