"use client";

import Link from "next/link";
import {
  BadgeCheck,
  Camera,
  FolderLock,
  Link2,
  Moon,
  Plus,
  ScanLine,
  ShieldCheck,
  Sun,
  UserCircle2,
} from "lucide-react";
import { AppBackdrop } from "@/src/components/AppBackdrop";
import { useTheme } from "@/src/components/ThemeProvider";
import type {
  DashboardTab,
  DocFormat,
  ShareSessionSummary,
  UserProfileUI,
  VaultDocument,
} from "@/types/vault";
import { MobileDocumentList } from "@/components/mobile/MobileDocumentList";
import { MobileSharesTab } from "@/components/mobile/MobileSharesTab";
import { MobileProfileView } from "@/components/mobile/MobileProfileView";
import { MobileIssuerStudio } from "@/components/mobile/MobileIssuerStudio";
import { MobileUploadSheet } from "@/components/mobile/MobileUploadSheet";

interface MobileDashboardProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  documents: VaultDocument[];
  filteredDocuments: VaultDocument[];
  shares: ShareSessionSummary[];
  profile: UserProfileUI;
  formatFilter: "all" | DocFormat;
  uploadOpen: boolean;
  toast: string | null;
  onFormatFilterChange: (f: "all" | DocFormat) => void;
  onClearFilters: () => void;
  onOpenUpload: () => void;
  onOpenScan: () => void;
  onCloseUpload: () => void;
  onSaveDocument: (doc: VaultDocument) => Promise<void> | void;
  onOpenViewer: (doc: VaultDocument) => void;
  onRevokeShare: (shareId: string) => void;
  onRevokeAll: () => Promise<void> | void;
  pendingApproval: {
    sessionId: string;
    requestedField: string;
    verifierLabel?: string;
    purposeLabel?: string;
  } | null;
  onRespondApproval: (
    sessionId: string,
    decision: "approve_once" | "deny"
  ) => void;
  onCopy: (label: string, value: string) => void;
  onSignOut: () => void;
  ownerId: string;
  onRefresh: () => void;
}

const TAB_LABELS: Record<DashboardTab, string> = {
  documents: "Documents",
  shares: "Shares",
  issuer: "Issuer Studio",
  profile: "Profile",
};

export function MobileDashboard(props: MobileDashboardProps) {
  const { activeTab, onTabChange } = props;
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-hidden text-[var(--cv-text-primary)]">
      <AppBackdrop />
      <header className="glass-strong sticky top-0 z-20 flex h-14 items-center justify-between rounded-none border-x-0 border-t-0 px-4">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
            style={{
              background:
                "linear-gradient(135deg, var(--cv-primary), var(--cv-accent))",
            }}
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={2.2} />
          </div>
          <span className="text-sm font-semibold text-[var(--cv-text-primary)]">
            {TAB_LABELS[activeTab]}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Toggle theme"
            onClick={toggleTheme}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface-glass-inner)] text-[var(--cv-text-secondary)]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            aria-label="Scan Document"
            onClick={props.onOpenScan}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface-glass-inner)] text-[var(--cv-text-primary)]"
          >
            <Camera className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 px-4 pb-28 pt-4">
        {activeTab === "documents" ? (
          <MobileDocumentList
            documents={props.filteredDocuments}
            formatFilter={props.formatFilter}
            hasActiveFilters={props.formatFilter !== "all"}
            onFormatFilterChange={props.onFormatFilterChange}
            onClearFilters={props.onClearFilters}
            onOpenViewer={props.onOpenViewer}
            onOpenUpload={props.onOpenUpload}
            onOpenScan={props.onOpenScan}
          />
        ) : activeTab === "shares" ? (
          <MobileSharesTab
            shares={props.shares}
            ownerId={props.ownerId}
            onRevoke={props.onRevokeShare}
            onRevokeAll={props.onRevokeAll}
          />
        ) : activeTab === "issuer" ? (
          <MobileIssuerStudio
            ownerId={props.ownerId}
            defaultName={props.profile.displayName}
            onSigned={props.onRefresh}
          />
        ) : (
          <MobileProfileView
            profile={props.profile}
            documents={props.documents}
            shares={props.shares}
            onCopy={props.onCopy}
            onSignOut={props.onSignOut}
          />
        )}
      </main>

      <nav
        aria-label="Vault navigation"
        className="glass-strong fixed inset-x-4 bottom-3 z-30 mx-auto flex h-[64px] max-w-[360px] items-center justify-around rounded-[22px] px-4 pb-[env(safe-area-inset-bottom)]"
      >
        <button
          type="button"
          onClick={() => onTabChange("documents")}
          aria-current={activeTab === "documents" ? "page" : undefined}
          className={`flex h-full flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            activeTab === "documents"
              ? "text-[var(--cv-primary)]"
              : "text-[var(--cv-text-muted)]"
          }`}
        >
          <FolderLock className="h-5 w-5" />
          <span>Documents</span>
        </button>

        <button
          type="button"
          aria-label="Upload Document"
          onClick={props.onOpenUpload}
          className="-mt-6 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-lg transition-transform active:scale-95"
          style={{
            background:
              "linear-gradient(135deg, var(--cv-primary), var(--cv-primary-hover))",
            boxShadow: "0 8px 20px var(--cv-primary-shadow)",
          }}
        >
          <Plus className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => onTabChange("shares")}
          aria-current={activeTab === "shares" ? "page" : undefined}
          className={`flex h-full flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            activeTab === "shares"
              ? "text-[var(--cv-primary)]"
              : "text-[var(--cv-text-muted)]"
          }`}
        >
          <Link2 className="h-5 w-5" />
          <span>Shares</span>
        </button>
      </nav>

      <MobileUploadSheet
        open={props.uploadOpen}
        onClose={props.onCloseUpload}
        onSave={props.onSaveDocument}
      />

      {props.pendingApproval && (
        <div
          role="dialog"
          aria-label="Approval request"
          className="fixed inset-x-4 bottom-20 z-50 rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-xl"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
            Approval Request
          </p>
          <p className="mt-1 text-sm font-semibold text-[#0F172A]">
            {props.pendingApproval.requestedField}
          </p>
          {(props.pendingApproval.verifierLabel ||
            props.pendingApproval.purposeLabel) && (
            <p className="mt-1 text-xs text-[#64748B]">
              {[
                props.pendingApproval.verifierLabel,
                props.pendingApproval.purposeLabel,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                props.onRespondApproval(
                  props.pendingApproval!.sessionId,
                  "approve_once"
                )
              }
              className="flex-1 rounded-lg bg-[#0F766E] px-3 py-2.5 text-xs font-semibold text-white"
            >
              Approve Once
            </button>
            <button
              type="button"
              onClick={() =>
                props.onRespondApproval(
                  props.pendingApproval!.sessionId,
                  "deny"
                )
              }
              className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs font-semibold text-[#0F172A]"
            >
              Deny
            </button>
          </div>
        </div>
      )}

      {props.toast && (
        <div
          role="status"
          className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white shadow-lg"
        >
          {props.toast}
        </div>
      )}
    </div>
  );
}
