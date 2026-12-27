"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  Eye,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { apiFetch, getWsBaseUrl } from "@/src/lib/api";

interface MetaResponse {
  sessionId: string;
  purpose: string;
  verifierName: string;
  maxViews: number;
  viewsUsed: number;
  expiresAt: number;
  status: string;
}

interface ClaimResponse {
  sessionId: string;
  watermarkCode?: string;
  purpose: string;
  verifierName: string;
  allowedFields: string[];
  disclosedFields?: string[];
  withheldFields?: string[];
  fieldValues?: Record<string, string>;
  predicate?: { status?: string; field?: string } | null;
  viewsUsed: number;
  maxViews: number;
  expiresAt: number;
  claimedAt: number;
}

function getTokenFromUrl(): string {
  if (typeof window === "undefined") return "";
  const sp = new URLSearchParams(window.location.search);
  const q = sp.get("token");
  if (q) return q;
  const parts = window.location.pathname.split("/").filter(Boolean);
  const vIdx = parts.indexOf("v");
  return vIdx >= 0 && parts[vIdx + 1] ? parts[vIdx + 1] : "";
}

export function MobileVerifier() {
  const [token, setToken] = useState("");
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [claim, setClaim] = useState<ClaimResponse | null>(null);
  const [revoked, setRevoked] = useState(false);
  const [curtain, setCurtain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [approvalState, setApprovalState] = useState<
    "idle" | "pending" | "approved_once" | "denied"
  >("idle");
  const [unlockedField, setUnlockedField] = useState<string | null>(null);

  const loadMeta = useCallback(async (tok: string) => {
    if (!tok) {
      setError("Missing verification token.");
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<MetaResponse>(
        `/api/v/${encodeURIComponent(tok)}/meta`
      );
      if (data.status === "revoked") {
        setRevoked(true);
        setClaim(null);
      } else {
        setMeta(data);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load proof.";
      if (msg.includes("REVOKED") || msg.includes("403")) {
        setRevoked(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tok = getTokenFromUrl();
    setToken(tok);
    loadMeta(tok);
  }, [loadMeta]);

  useEffect(() => {
    const hide = () => setCurtain(document.hidden);
    const onBlur = () => setCurtain(true);
    const onFocus = () => setCurtain(false);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    if (!claim || revoked) return;
    const ws = new WebSocket(
      `${getWsBaseUrl()}/ws/sessions/${encodeURIComponent(claim.sessionId)}`
    );
    const ping = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data as string) as {
          type?: string;
          approvalStatus?: string;
          unlockedField?: string | null;
        };
        if (msg.type === "APPROVAL_RESULT") {
          if (msg.approvalStatus === "approved_once") {
            setApprovalState("approved_once");
            setUnlockedField(msg.unlockedField ?? null);
          } else if (msg.approvalStatus === "denied") {
            setApprovalState("denied");
          }
          return;
        }
        if (msg.type === "REVOKE_NOW") {
          setClaim(null);
          setMeta(null);
          setRevoked(true);
          sessionStorage.clear();
        }
      } catch {
        // ignore
      }
    };
    return () => {
      clearInterval(ping);
      ws.close();
    };
  }, [claim, revoked]);

  const handleReveal = async () => {
    if (!token || claiming) return;
    setClaiming(true);
    setError(null);
    try {
      const data = await apiFetch<ClaimResponse>(
        `/api/v/${encodeURIComponent(token)}/claim`,
        { method: "POST" }
      );
      setClaim(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to claim proof.";
      if (msg.includes("REVOKED") || msg.includes("403")) {
        setClaim(null);
        setRevoked(true);
        sessionStorage.clear();
      } else {
        setError(msg);
      }
    } finally {
      setClaiming(false);
    }
  };

  if (revoked) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[#F8FAFC] p-6 safe-area-mobile">
        <div className="w-full max-w-[390px] rounded-2xl border border-[#E2E8F0] bg-white p-7 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-[#0F172A]">Link expired</h1>
        </div>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-[100dvh] flex-col bg-[#F8FAFC] safe-area-mobile print:hidden">
      {claim && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center overflow-hidden opacity-[0.07]"
        >
          <p className="rotate-[-28deg] whitespace-nowrap font-mono text-lg tabular-nums font-bold text-[#0F172A]">
            {claim.watermarkCode ? `${claim.watermarkCode} | ` : ""}
            {claim.verifierName} | {claim.sessionId}
          </p>
        </div>
      )}
      <div
        className={`relative z-20 mx-auto w-full max-w-[390px] rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm transition ${
          curtain ? "blur-lg" : ""
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="text-base font-semibold text-[#0F172A]">
            ConsentVault
          </span>
        </div>

        {loading ? (
          <p className="mt-5 text-sm text-[#64748B]">Loading session...</p>
        ) : error ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
          >
            {error}
          </p>
        ) : !claim && meta ? (
          <div className="mt-5 space-y-4">
            <h1 className="text-lg font-semibold text-[#0F172A]">
              {meta.purpose}
            </h1>
            <p className="text-xs text-[#64748B]">
              {meta.verifierName} · {meta.viewsUsed}/{meta.maxViews}
            </p>
            <button
              type="button"
              disabled={claiming}
              onClick={handleReveal}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-base font-medium text-white disabled:opacity-60"
            >
              <Eye className="h-4 w-4" />
              {claiming ? "Verifying..." : "Reveal"}
            </button>
          </div>
        ) : claim ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-end text-xs">
              <span className="font-mono text-[#475569] tabular-nums">
                {claim.viewsUsed}/{claim.maxViews}
              </span>
            </div>
            <div className="divide-y divide-[var(--cv-glass-divider)] rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface-glass-inner)] px-3.5">
              {claim.allowedFields.map((field) => (
                <div
                  key={field}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <span className="text-[var(--cv-text-secondary)]">{field}</span>
                  <span className="truncate font-semibold text-[var(--cv-text-primary)]">
                    {claim.fieldValues?.[field] ?? "—"}
                  </span>
                </div>
              ))}
            </div>

            {claim.predicate?.status === "INCONCLUSIVE" && (
              <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-2">
                <p className="text-xs font-medium text-[#0F172A]">
                  Boundary overlap — owner approval required.
                </p>
                {approvalState === "idle" && (
                  <button
                    type="button"
                    onClick={async () => {
                      setApprovalState("pending");
                      try {
                        await apiFetch(
                          `/api/v/${encodeURIComponent(token)}/request-approval`,
                          {
                            method: "POST",
                            body: JSON.stringify({
                              requestedField: claim.predicate?.field ?? "exact_value",
                            }),
                          }
                        );
                      } catch {
                        setApprovalState("idle");
                      }
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#2563EB] text-xs font-medium text-white"
                  >
                    Request One-Time Approval
                  </button>
                )}
                {approvalState === "pending" && (
                  <p className="text-xs font-medium text-[#2563EB]">
                    Waiting for owner decision...
                  </p>
                )}
                {approvalState === "approved_once" && (
                  <p className="text-xs font-medium text-[#0F766E]">
                    Approved once: unlocked {unlockedField ?? "requested field"}.
                  </p>
                )}
                {approvalState === "denied" && (
                  <p className="text-xs font-medium text-[#DC2626]">
                    Approval denied by owner.
                  </p>
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </main>
  );
}
