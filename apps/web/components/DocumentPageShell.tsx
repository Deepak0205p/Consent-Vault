"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { useAuth } from "@/src/components/AuthProvider";
import { apiFetch } from "@/src/lib/api";
import type {
  DocCategory,
  DocFormat,
  TrustTier,
  VaultClaimField,
  VaultDocument,
} from "@/types/vault";
import { LoadingScreen } from "@/components/LoadingScreen";
import { DesktopDocumentPage } from "@/components/desktop/DesktopDocumentPage";
import { MobileDocumentPage } from "@/components/mobile/MobileDocumentPage";

interface ApiVaultDocDetail {
  id: string;
  viewerAddress?: string;
  title: string;
  docType: string;
  trustTier: TrustTier;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  format?: DocFormat;
  textContent?: string;
  previewDataUrl?: string;
  extractedFields?: Record<string, string>;
  sdJwt?: string | null;
  payloadDecryptable?: boolean;
  createdAt: number;
}

const VIEWER_ADDRESS_RE = /^[A-Za-z0-9_-]{12,64}\.[A-Za-z0-9_-]{12,64}$/;

function inferFormat(
  explicitFormat?: DocFormat,
  mimeType?: string,
  fileName?: string,
  hasSdJwt?: boolean
): DocFormat {
  if (explicitFormat) return explicitFormat;
  const mime = (mimeType ?? "").toLowerCase();
  const name = (fileName ?? "").toLowerCase();
  if (mime === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    mime.startsWith("image/") ||
    /\.(png|jpg|jpeg|webp|svg|gif)$/i.test(name)
  ) {
    return "image";
  }
  if (mime === "application/json" || name.endsWith(".json") || hasSdJwt) {
    return "json";
  }
  if (mime.startsWith("text/") || /\.(txt|md|csv)$/i.test(name)) {
    return "text";
  }
  return "other";
}

function mapDetailToVaultDocument(detail: ApiVaultDocDetail): VaultDocument {
  const fileName = detail.fileName || `${detail.docType || "document"}.enc`;
  const mimeType =
    detail.mimeType ||
    (detail.sdJwt ? "application/json" : "application/octet-stream");
  const format = inferFormat(
    detail.format,
    mimeType,
    fileName,
    Boolean(detail.sdJwt)
  );

  const claims: VaultClaimField[] = detail.extractedFields
    ? Object.entries(detail.extractedFields)
        .filter(([, v]) => typeof v === "string" && v.trim() !== "")
        .map(([k, v]) => ({
          key: k,
          label: k
            .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
            .replace(/[_-]+/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase()),
          value: v,
          sensitive: false,
          disclosedByDefault: true,
        }))
    : [];

  return {
    id: detail.id,
    viewerAddress: detail.viewerAddress,
    title: detail.title,
    fileName,
    mimeType,
    format,
    category: (detail.docType as DocCategory) || "other",
    trustTier: detail.trustTier,
    issuerName: detail.sdJwt ? "Ed25519 Signed" : "Self-Uploaded",
    sizeBytes: typeof detail.sizeBytes === "number" ? detail.sizeBytes : 0,
    uploadedAt: new Date(detail.createdAt || Date.now()).toISOString(),
    qrDetected: false,
    qrStripped: true,
    encryptionLabel: "AES-256-GCM",
    previewUrl: detail.previewDataUrl,
    textContent: detail.textContent,
    extractedFields: detail.extractedFields,
    payloadDecryptable: detail.payloadDecryptable,
    sdJwt: detail.sdJwt,
    claims,
    activeSharesCount: 0,
  };
}

function AccessNotice({
  title,
  message,
  actionHref,
  actionLabel,
  onRetry,
}: {
  title: string;
  message: string;
  actionHref: string;
  actionLabel: string;
  onRetry?: () => void;
}) {
  return (
    <main className="flex min-h-[100dvh] w-full items-center justify-center bg-[#F8FAFC] p-4 text-[#0F172A]">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-[0_4px_20px_rgba(15,23,42,0.04)]">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-semibold tracking-[-0.01em] text-[#0F172A]">
          {title}
        </h1>
        <p className="mt-1.5 text-sm text-[#475569]">{message}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href={actionHref}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-4 text-sm font-medium text-white hover:bg-[#1E293B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {actionLabel}
          </Link>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

export function DocumentPageShell() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading, emailVerified } = useAuth();

  const rawAddrFromHook = searchParams.get("addr");
  const rawAddr =
    rawAddrFromHook ??
    (typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("addr")
      : null);
  const addr = rawAddr?.trim() ?? "";
  const isAddrValid = VIEWER_ADDRESS_RE.test(addr);

  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);
  const [doc, setDoc] = useState<VaultDocument | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2500);
  }, []);

  const loadDocument = useCallback(async () => {
    if (authLoading || !user || !emailVerified || !isAddrValid) {
      setDoc(null);
      return;
    }

    setFetching(true);
    setFetchError(null);
    setDoc(null);

    try {
      const detail = await apiFetch<ApiVaultDocDetail>(
        `/api/vault/by-address/${encodeURIComponent(addr)}`
      );
      setDoc(mapDetailToVaultDocument(detail));
    } catch (err) {
      setDoc(null);
      setFetchError(
        err instanceof Error ? err.message : "Failed to load document."
      );
    } finally {
      setFetching(false);
    }
  }, [authLoading, user, emailVerified, isAddrValid, addr]);

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  const handleBack = useCallback(() => {
    router.push("/dashboard");
  }, [router]);

  const handleDelete = useCallback(
    async (docId: string) => {
      if (!user || !emailVerified || deleting) return;
      setDeleting(true);
      try {
        if (isAddrValid) {
          await apiFetch(`/api/vault/by-address/${encodeURIComponent(addr)}`, {
            method: "DELETE",
          });
        } else {
          await apiFetch(`/api/vault/documents/${encodeURIComponent(docId)}`, {
            method: "DELETE",
          });
        }
        router.push("/dashboard");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Delete failed.");
        setDeleting(false);
      }
    },
    [user, emailVerified, deleting, isAddrValid, addr, router, showToast]
  );

  if (authLoading || isDesktop === null) {
    return <LoadingScreen />;
  }

  if (!user) {
    return (
      <AccessNotice
        title="Sign in required"
        message="Sign in with the owning account to view this document."
        actionHref="/login"
        actionLabel="Sign in"
      />
    );
  }

  if (!emailVerified) {
    return (
      <AccessNotice
        title="Email verification required"
        message="Verify your account email before opening vault documents."
        actionHref="/verify-email"
        actionLabel="Verify Email"
      />
    );
  }

  if (!isAddrValid) {
    return (
      <AccessNotice
        title="Document not found"
        message="This document address is missing or invalid."
        actionHref="/dashboard"
        actionLabel="Back to Vault"
      />
    );
  }

  if (fetching) {
    return <LoadingScreen />;
  }

  if (fetchError || !doc) {
    const isForbidden =
      fetchError === "FORBIDDEN" ||
      fetchError?.toLowerCase().includes("unauthorized");
    const isNotFound = fetchError === "DOCUMENT_NOT_FOUND";

    return (
      <AccessNotice
        title={
          isForbidden
            ? "Access denied"
            : isNotFound
              ? "Document not found"
              : "Unable to open document"
        }
        message={
          isForbidden
            ? "This document belongs to a different account."
            : isNotFound
              ? "No document exists at this address for your account."
              : fetchError || "Failed to load document."
        }
        actionHref="/dashboard"
        actionLabel="Back to Vault"
        onRetry={!isForbidden && !isNotFound ? loadDocument : undefined}
      />
    );
  }

  return (
    <>
      {isDesktop ? (
        <DesktopDocumentPage
          doc={doc}
          ownerId={user.uid}
          onBack={handleBack}
          onDelete={handleDelete}
          deleting={deleting}
          onShareCreated={() => showToast("Share link created")}
          onCopy={(label) => showToast(`Copied ${label}`)}
        />
      ) : (
        <MobileDocumentPage
          doc={doc}
          ownerId={user.uid}
          onBack={handleBack}
          onDelete={handleDelete}
          deleting={deleting}
          onShareCreated={() => showToast("Share link created")}
          onCopy={(label) => showToast(`Copied ${label}`)}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </>
  );
}
