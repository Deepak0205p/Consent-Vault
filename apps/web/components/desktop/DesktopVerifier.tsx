"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  ShieldAlert,
  ShieldCheck,
  Eye,
  Lock,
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
  predicate: { status?: string; field?: string } | null;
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

export function DesktopVerifier() {
  const [token, setToken] = useState("");
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [claim, setClaim] = useState<ClaimResponse | null>(null);
  const [revoked, setRevoked] = useState(false);
  const [curtain, setCurtain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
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
        setRemainingSec(
          Math.max(0, Math.floor((data.expiresAt - Date.now()) / 1000))
        );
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

  useEffect(() => {
    if (!claim || remainingSec <= 0) return;
    const timer = setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [claim, remainingSec]);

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
      setRemainingSec(
        Math.max(0, Math.floor((data.expiresAt - Date.now()) / 1000))
      );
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
      <main className="flex min-h-screen items-center justify-center bg-[#0F172A] p-8 text-white">
        <div className="max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-10 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h1 className="mt-4 text-xl font-semibold">
            ACCESS REVOKED BY OWNER (HTTP 403)
          </h1>
          <p className="mt-2 text-xs text-slate-400">
            This proof session is permanently closed.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-[#F8FAFC] p-10 print:hidden">
      {claim && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center overflow-hidden opacity-[0.07]"
        >
          <p className="rotate-[-28deg] whitespace-nowrap font-mono text-2xl tabular-nums font-bold text-[#0F172A]">
            {claim.watermarkCode ? `${claim.watermarkCode} | ` : ""}
            {claim.verifierName} | {claim.sessionId} |{" "}
            {new Date(claim.claimedAt).toISOString()} | {claim.purpose}
          </p>
        </div>
      )}

      <div
        className={`relative z-20 w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm transition ${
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
          <p className="mt-6 text-sm text-[#64748B]">Loading session...</p>
        ) : error ? (
          <p
            role="alert"
            className="mt-6 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#DC2626]"
          >
            {error}
          </p>
        ) : !claim && meta ? (
          <div className="mt-6 space-y-5">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-xs font-medium text-[#0F766E]">
                <BadgeCheck className="h-3.5 w-3.5" />
                Bot-Safe Preview (0 views burned)
              </span>
              <h1 className="mt-3 text-xl font-semibold text-[#0F172A]">
                {meta.purpose}
              </h1>
              <p className="mt-1 text-xs text-[#64748B]">
                Verifier: {meta.verifierName} · Views {meta.viewsUsed}/
                {meta.maxViews}
              </p>
            </div>
            <button
              type="button"
              disabled={claiming}
              onClick={handleReveal}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60 cv-press"
            >
              <Eye className="h-4 w-4" />
              {claiming ? "Verifying..." : "Reveal & Verify Proof"}
            </button>
          </div>
        ) : claim ? (
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] px-2.5 py-1 text-xs font-medium text-[#0F766E]">
                <BadgeCheck className="h-3.5 w-3.5" />
                QR Stripped
              </span>
              <span className="text-xs font-mono text-[#475569] tabular-nums">
                View {claim.viewsUsed} of {claim.maxViews} · {remainingSec}s
              </span>
            </div>

            <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4">
              {claim.allowedFields.map((field) => (
                <div
                  key={field}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <span className="text-[#475569]">{field}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E]">
                    <Lock className="h-3 w-3" />
                    Disclosed
                  </span>
                </div>
              ))}
            </div>

            {(() => {
              const disclosed = claim.disclosedFields ?? claim.allowedFields;
              const withheld = claim.withheldFields ?? [];
              const total = disclosed.length + withheld.length;
              const pct = total > 0 ? Math.round((withheld.length / total) * 100) : 0;
              const disclosedPct = total > 0 ? 100 - pct : 0;
              if (withheld.length === 0) return null;
              return (
                <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-[#0F766E]">
                    {withheld.length} sensitive fields kept private · {pct}% less PII shared
                  </p>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="bg-[#2563EB]"
                      style={{ width: `${disclosedPct}%` }}
                    />
                    <div
                      className="bg-[#0F766E]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {withheld.map((f) => (
                      <span
                        key={f}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E] border border-[#99F6E4]"
                      >
                        <Lock className="h-2.5 w-2.5" />
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}

            {claim.predicate?.status === "INCONCLUSIVE" && (
              <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-2.5">
                <p className="text-xs font-medium text-[#0F172A]">
                  Boundary overlap detected — owner approval required.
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
                    className="h-9 rounded-lg bg-[#2563EB] px-3.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Request One-Time Approval
                  </button>
                )}
                {approvalState === "pending" && (
                  <p className="text-xs text-[#2563EB] font-medium">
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
