"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/components/AuthProvider";
import { apiFetch, getWsBaseUrl } from "@/src/lib/api";
import type {
  DashboardTab,
  DocCategory,
  DocFormat,
  ShareSessionSummary,
  TrustTier,
  UserProfileUI,
  VaultDocument,
} from "@/types/vault";
import { DesktopDashboard } from "@/components/desktop/DesktopDashboard";
import { MobileDashboard } from "@/components/mobile/MobileDashboard";
import { CameraScannerModal } from "@/components/CameraScannerModal";

interface ApiVaultDoc {
  id: string;
  ownerId: string;
  docType: string;
  title: string;
  viewerAddress?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  trustTier: TrustTier;
  encryptionLabel: "AES-256-GCM";
  hasSdJwt: boolean;
  createdAt: number;
}

const DEMO_QUOTA_BYTES = 50 * 1024 * 1024;

function inferFormatFromMeta(
  mimeType?: string,
  fileName?: string,
  hasSdJwt?: boolean
): DocFormat {
  const mime = (mimeType || "").toLowerCase();
  const name = (fileName || "").toLowerCase();
  if (mime === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    mime.startsWith("image/") ||
    /\.(png|jpg|jpeg|webp|svg|gif)$/i.test(name)
  ) {
    return "image";
  }
  if (hasSdJwt || mime === "application/json" || name.endsWith(".json")) {
    return "json";
  }
  if (mime.startsWith("text/") || /\.(txt|md|csv)$/i.test(name)) {
    return "text";
  }
  return "other";
}

function mapApiDoc(row: ApiVaultDoc): VaultDocument {
  const mimeType =
    row.mimeType || (row.hasSdJwt ? "application/json" : "application/octet-stream");
  const fileName = row.fileName || `${row.docType || "document"}.enc`;
  const format = inferFormatFromMeta(mimeType, fileName, row.hasSdJwt);

  return {
    id: row.id,
    viewerAddress: row.viewerAddress,
    title: row.title,
    fileName,
    mimeType,
    format,
    category: (row.docType as DocCategory) || "other",
    trustTier: row.trustTier,
    issuerName: row.hasSdJwt ? "Ed25519 Signed" : "Self-Uploaded",
    sizeBytes: typeof row.sizeBytes === "number" ? row.sizeBytes : 0,
    uploadedAt: new Date(row.createdAt).toISOString(),
    qrDetected: false,
    qrStripped: true,
    encryptionLabel: "AES-256-GCM",
    activeSharesCount: 0,
    claims: [
      {
        key: "docId",
        label: "Document ID",
        value: row.id,
        sensitive: false,
        disclosedByDefault: true,
      },
      {
        key: "encryption",
        label: "Encryption",
        value: "AES-256-GCM",
        sensitive: false,
        disclosedByDefault: true,
      },
    ],
  };
}

export function DashboardShell() {
  const router = useRouter();
  const { user, emailVerified, signOutUser } = useAuth();
  const [activeTab, setActiveTab] = useState<DashboardTab>("documents");
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [shares, setShares] = useState<ShareSessionSummary[]>([]);
  const [dataError, setDataError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<"all" | DocFormat>("all");
  const [tierFilter, setTierFilter] = useState<"all" | TrustTier>("all");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] = useState<{
    sessionId: string;
    requestedField: string;
    verifierLabel?: string;
    purposeLabel?: string;
  } | null>(null);

  const blobUrlsRef = useRef<Set<string>>(new Set());

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2500);
  };

  const loadLiveVault = useCallback(async () => {
    if (!user?.uid) return;
    setDataError(null);
    try {
      const [docsRes, sharesRes] = await Promise.all([
        apiFetch<{ documents: ApiVaultDoc[] }>(
          `/api/vault/documents?ownerId=${encodeURIComponent(user.uid)}`
        ),
        apiFetch<{ sessions: ShareSessionSummary[] }>(
          `/api/sessions?ownerId=${encodeURIComponent(user.uid)}`
        ),
      ]);
      setDocuments((docsRes.documents ?? []).map(mapApiDoc));
      setShares(sharesRes.sessions ?? []);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : "Failed to load vault data."
      );
    }
  }, [user?.uid]);

  useEffect(() => {
    loadLiveVault();
  }, [loadLiveVault]);

  useEffect(() => {
    if (!user?.uid) return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(
        `${getWsBaseUrl()}/ws/owner/${encodeURIComponent(user.uid)}`
      );
    } catch {
      return;
    }
    const ping = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data as string) as {
          type?: string;
          sessionId?: string;
          requestedField?: string;
          verifierLabel?: string;
          purposeLabel?: string;
        };
        if (msg.type === "VIEW_PING") {
          showToast("Live VIEW_PING: verifier opened your proof");
          loadLiveVault();
        } else if (msg.type === "APPROVAL_REQUEST" && msg.sessionId) {
          setPendingApproval({
            sessionId: msg.sessionId,
            requestedField: msg.requestedField || "Requested field",
            verifierLabel: msg.verifierLabel,
            purposeLabel: msg.purposeLabel,
          });
          showToast("Approval requested by verifier");
        }
      } catch {
        // ignore
      }
    };
    return () => {
      clearInterval(ping);
      ws?.close();
    };
  }, [user?.uid, loadLiveVault]);

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (formatFilter !== "all" && doc.format !== formatFilter) return false;
      if (tierFilter !== "all" && doc.trustTier !== tierFilter) return false;
      if (
        q &&
        !doc.title.toLowerCase().includes(q) &&
        !doc.fileName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [documents, formatFilter, tierFilter, searchQuery]);

  const storageUsedBytes = useMemo(
    () => documents.reduce((sum, d) => sum + d.sizeBytes, 0),
    [documents]
  );

  const profile: UserProfileUI = {
    displayName: user?.displayName || "Vault User",
    email: user?.email || "",
    emailVerified,
    institution: "SOIT, RGPV Bhopal",
    team: "Amber Flow",
    demoRollNo: "—",
    maskedDemoId: "—",
    storageUsedBytes,
    storageQuotaBytes: DEMO_QUOTA_BYTES,
  };

  const handleSaveDocument = async (doc: VaultDocument) => {
    if (!user?.uid) return;
    if (doc.previewUrl?.startsWith("blob:")) {
      blobUrlsRef.current.add(doc.previewUrl);
    }
    const created = await apiFetch<ApiVaultDoc>("/api/vault/documents", {
      method: "POST",
      body: JSON.stringify({
        ownerId: user.uid,
        title: doc.title,
        docType: doc.category,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        textContent: doc.textContent,
        scanBase64: doc.scanBase64,
        extractedFields: doc.extractedFields,
        qrStripped: doc.qrStripped,
      }),
    });
    const savedDoc: VaultDocument = {
      ...doc,
      id: created.id,
      viewerAddress: created.viewerAddress,
      fileName: created.fileName || doc.fileName,
      mimeType: created.mimeType || doc.mimeType,
      sizeBytes:
        typeof created.sizeBytes === "number" ? created.sizeBytes : doc.sizeBytes,
      category: (created.docType as DocCategory) || doc.category,
      uploadedAt: new Date(created.createdAt).toISOString(),
    };
    setDocuments((prev) => [savedDoc, ...prev]);
    setActiveTab("documents");
    showToast("Saved to encrypted vault");
  };

  const handleOpenDocument = (doc: VaultDocument) => {
    if (!doc.viewerAddress) {
      showToast("Document address unavailable. Refreshing vault...");
      void loadLiveVault();
      return;
    }
    router.push(`/document?addr=${encodeURIComponent(doc.viewerAddress)}`);
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!user?.uid) return;
    try {
      await apiFetch(
        `/api/vault/documents/${encodeURIComponent(docId)}?ownerId=${encodeURIComponent(user.uid)}`,
        { method: "DELETE" }
      );
      setDocuments((prev) => {
        const target = prev.find((d) => d.id === docId);
        if (target?.previewUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(target.previewUrl);
          blobUrlsRef.current.delete(target.previewUrl);
        }
        return prev.filter((d) => d.id !== docId);
      });
      showToast("Deleted");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    try {
      await apiFetch(`/api/sessions/${encodeURIComponent(shareId)}/revoke`, {
        method: "POST",
      });
      setShares((prev) =>
        prev.map((s) =>
          s.id === shareId
            ? { ...s, status: "revoked", expiresAtLabel: "Revoked" }
            : s
        )
      );
      showToast("Session revoked");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Revoke failed");
    }
  };

  const handleRevokeAll = async () => {
    setShares((prev) =>
      prev.map((s) =>
        s.status === "active"
          ? { ...s, status: "revoked", expiresAtLabel: "Revoked" }
          : s
      )
    );
    await loadLiveVault();
  };

  const handleRespondApproval = async (
    sessionId: string,
    decision: "approve_once" | "deny"
  ) => {
    if (!user?.uid) return;
    try {
      await apiFetch(
        `/api/sessions/${encodeURIComponent(sessionId)}/respond-approval`,
        {
          method: "POST",
          body: JSON.stringify({ ownerId: user.uid, decision }),
        }
      );
      setPendingApproval(null);
      showToast(
        decision === "approve_once"
          ? "One-time approval granted"
          : "Approval request denied"
      );
      loadLiveVault();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Response failed");
    }
  };

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    showToast(`Copied ${label}`);
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setFormatFilter("all");
    setTierFilter("all");
  };

  const handleSignOut = async () => {
    await signOutUser();
    router.replace("/login");
  };

  return (
    <>
      {dataError && (
        <div
          role="alert"
          className="fixed left-1/2 top-4 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2 text-xs font-medium text-[#DC2626] shadow-sm"
        >
          <span>{dataError}</span>
          <button
            type="button"
            onClick={loadLiveVault}
            className="underline font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      <div className="hidden lg:block">
        <DesktopDashboard
          activeTab={activeTab}
          onTabChange={setActiveTab}
          documents={documents}
          filteredDocuments={filteredDocuments}
          shares={shares}
          profile={profile}
          searchQuery={searchQuery}
          formatFilter={formatFilter}
          tierFilter={tierFilter}
          uploadOpen={uploadOpen}
          toast={toast}
          onSearchChange={setSearchQuery}
          onFormatFilterChange={setFormatFilter}
          onTierFilterChange={setTierFilter}
          onClearFilters={handleClearFilters}
          onOpenUpload={() => setUploadOpen(true)}
          onOpenScan={() => setScanOpen(true)}
          onCloseUpload={() => setUploadOpen(false)}
          onSaveDocument={handleSaveDocument}
          onOpenViewer={handleOpenDocument}
          onDeleteDocument={handleDeleteDocument}
          onRevokeShare={handleRevokeShare}
          onRevokeAll={handleRevokeAll}
          pendingApproval={pendingApproval}
          onRespondApproval={handleRespondApproval}
          onCopy={handleCopy}
          onSignOut={handleSignOut}
          ownerId={user?.uid ?? ""}
          onRefresh={loadLiveVault}
        />
      </div>
      <div className="block lg:hidden">
        <MobileDashboard
          activeTab={activeTab}
          onTabChange={setActiveTab}
          documents={documents}
          filteredDocuments={filteredDocuments}
          shares={shares}
          profile={profile}
          formatFilter={formatFilter}
          uploadOpen={uploadOpen}
          toast={toast}
          onFormatFilterChange={setFormatFilter}
          onClearFilters={handleClearFilters}
          onOpenUpload={() => setUploadOpen(true)}
          onOpenScan={() => setScanOpen(true)}
          onCloseUpload={() => setUploadOpen(false)}
          onSaveDocument={handleSaveDocument}
          onOpenViewer={handleOpenDocument}
          onRevokeShare={handleRevokeShare}
          onRevokeAll={handleRevokeAll}
          pendingApproval={pendingApproval}
          onRespondApproval={handleRespondApproval}
          onCopy={handleCopy}
          onSignOut={handleSignOut}
          ownerId={user?.uid ?? ""}
          onRefresh={loadLiveVault}
        />
      </div>

      <CameraScannerModal
        open={scanOpen}
        ownerId={user?.uid ?? ""}
        onClose={() => setScanOpen(false)}
        onSaved={() => {
          showToast("Encrypted with AES-256-GCM");
          loadLiveVault();
        }}
      />
    </>
  );
}
