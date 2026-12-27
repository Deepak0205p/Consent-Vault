"use client";

import { useState } from "react";
import { BadgeCheck, FileJson, Search, ShieldAlert } from "lucide-react";
import type { ShareSessionSummary } from "@/types/vault";
import { apiFetch } from "@/src/lib/api";
import { MobileReceiptSheet } from "./MobileReceiptSheet";
import type { ReceiptPayload } from "@/components/desktop/DesktopReceiptModal";

interface MobileSharesTabProps {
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
  verifierLabel?: string;
  purposeLabel?: string;
  status?: string;
  viewsUsed?: number;
  maxViews?: number;
}

export function MobileSharesTab({
  shares,
  onRevoke,
  ownerId = "demo-deepak-rgpv",
  onRevokeAll,
}: MobileSharesTabProps) {
  const [audit, setAudit] = useState<AuditVerifyResult | null>(null);
  const [checkingAudit, setCheckingAudit] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);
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
    try {
      const data = await apiFetch<ReceiptPayload>(
        `/api/sessions/${encodeURIComponent(shareId)}/receipt?ownerId=${encodeURIComponent(ownerId)}`
      );
      setReceipt(data);
    } catch {
      // ignore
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
      if (res.found) setTraceResult(res);
      else setTraceNotFound(true);
    } catch {
      setTraceNotFound(true);
    } finally {
      setTracing(false);
    }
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
        {activeCount > 0 && (
          <div className="pt-1">
            {confirmPanic ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={revokingAll}
                  onClick={handleConfirmPanic}
                  className="flex min-h-[44px] items-center justify-center rounded-xl bg-[#DC2626] text-xs font-medium text-white"
                >
                  {revokingAll ? "Revoking..." : "Confirm Kill All"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPanic(false)}
                  className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#CBD5E1] text-xs font-medium text-[#475569]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmPanic(true)}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#FCA5A5] bg-white text-xs font-medium text-[#DC2626]"
              >
                Revoke All ({activeCount})
              </button>
            )}
          </div>
        )}
      </div>

      {panicToast && (
        <div className="rounded-xl bg-[#0F172A] px-3.5 py-2.5 text-xs font-medium text-white">
          {panicToast}
        </div>
      )}

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={traceCode}
              onChange={(e) => setTraceCode(e.target.value)}
              placeholder="Trace CV-XXXXXX"
              className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-white pl-8 pr-3 font-mono text-xs tabular-nums text-[#0F172A]"
            />
          </div>
          <button
            type="button"
            disabled={tracing || !traceCode.trim()}
            onClick={handleTrace}
            className="min-h-[44px] rounded-xl bg-[#2563EB] px-4 text-xs font-medium text-white disabled:opacity-50"
          >
            {tracing ? "..." : "Trace"}
          </button>
        </div>
        {traceNotFound && (
          <p className="text-xs font-medium text-[#DC2626]">
            No matching session found
          </p>
        )}
        {traceResult && (
          <div className="rounded-lg border border-[#99F6E4] bg-[#F0FDFA] p-2.5 text-xs">
            <p className="font-mono tabular-nums font-semibold text-[#0F766E]">
              {traceResult.watermarkCode} · {traceResult.status}
            </p>
            <p className="mt-1 text-[#0F172A]">
              {traceResult.verifierLabel} · {traceResult.purposeLabel} ({traceResult.viewsUsed}/{traceResult.maxViews})
            </p>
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
        <MobileReceiptSheet receipt={receipt} onClose={() => setReceipt(null)} />
      )}
    </div>
  );
}
