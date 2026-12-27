"use client";

import Link from "next/link";
import {
  BadgeCheck,
  Camera,
  CheckCircle2,
  FolderLock,
  Link2,
  LogOut,
  Moon,
  Plus,
  ScanLine,
  Search,
  ShieldCheck,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import { AppBackdrop } from "@/src/components/AppBackdrop";
import { useTheme } from "@/src/components/ThemeProvider";
import type {
  DashboardTab,
  DocFormat,
  ShareSessionSummary,
  TrustTier,
  UserProfileUI,
  VaultDocument,
} from "@/types/vault";
import { getInitials } from "@/lib/fileFormat";
import { DesktopDocumentGrid } from "@/components/desktop/DesktopDocumentGrid";
import { DesktopSharesTab } from "@/components/desktop/DesktopSharesTab";
import { DesktopProfileView } from "@/components/desktop/DesktopProfileView";
import { DesktopIssuerStudio } from "@/components/desktop/DesktopIssuerStudio";
import { DesktopUploadModal } from "@/components/desktop/DesktopUploadModal";

interface DesktopDashboardProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  documents: VaultDocument[];
  filteredDocuments: VaultDocument[];
  shares: ShareSessionSummary[];
  profile: UserProfileUI;
  searchQuery: string;
  formatFilter: "all" | DocFormat;
  tierFilter: "all" | TrustTier;
  uploadOpen: boolean;
  toast: string | null;
  onSearchChange: (q: string) => void;
  onFormatFilterChange: (f: "all" | DocFormat) => void;
  onTierFilterChange: (t: "all" | TrustTier) => void;
  onClearFilters: () => void;
  onOpenUpload: () => void;
  onOpenScan: () => void;
  onCloseUpload: () => void;
  onSaveDocument: (doc: VaultDocument) => Promise<void> | void;
  onOpenViewer: (doc: VaultDocument) => void;
  onDeleteDocument: (docId: string) => void;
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

const TAB_TITLES: Record<DashboardTab, string> = {
  documents: "Documents",
  shares: "Active Shares",
  issuer: "Issuer Studio",
  profile: "Profile",
};

export function DesktopDashboard(props: DesktopDashboardProps) {
  const { activeTab, onTabChange, documents, shares, profile } = props;
  const { theme, toggleTheme } = useTheme();
  const activeShareCount = shares.filter((s) => s.status === "active").length;
  const hasActiveFilters =
    props.formatFilter !== "all" ||
    props.tierFilter !== "all" ||
    props.searchQuery.trim().length > 0;

  return (
    <div className="relative flex min-h-screen text-[var(--cv-text-primary)]">
      <AppBackdrop />
      <aside className="glass-strong sticky top-4 z-20 my-4 ml-4 flex h-[calc(100vh-2rem)] w-[76px] shrink-0 flex-col justify-between overflow-hidden rounded-[var(--cv-radius-xl)] transition-[width] duration-200 xl:w-[264px]">
        <div>
          <div className="flex h-16 items-center justify-center gap-3 border-b border-[var(--cv-glass-divider)] px-4 xl:justify-start xl:px-5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              style={{
                background:
                  "linear-gradient(135deg, var(--cv-primary), var(--cv-accent))",
              }}
            >
              <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <span className="cv-h3 hidden truncate xl:inline">
              ConsentVault
            </span>
          </div>

          <div className="space-y-2.5 px-3 pb-2 pt-4 xl:px-4">
            <button
              type="button"
              onClick={props.onOpenUpload}
              title="Upload Document"
              aria-label="Upload Document"
              className="cv-btn cv-btn-primary w-full px-0 xl:px-[18px]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="hidden xl:inline">Upload Document</span>
            </button>
            <button
              type="button"
              onClick={props.onOpenScan}
              title="Scan Document"
              aria-label="Scan Document"
              className="cv-btn cv-btn-secondary w-full px-0 xl:px-[18px]"
            >
              <Camera className="h-4 w-4 shrink-0" />
              <span className="hidden xl:inline">Scan Document</span>
            </button>
          </div>

          <nav className="space-y-1.5 px-2.5 py-3 xl:px-3" aria-label="Vault navigation">
            <button
              type="button"
              onClick={() => onTabChange("documents")}
              aria-current={activeTab === "documents" ? "page" : undefined}
              title="Documents"
              className={`relative flex h-11 w-full items-center justify-center rounded-[12px] px-2 text-sm font-medium transition-colors duration-[180ms] xl:justify-between xl:px-3 ${
                activeTab === "documents"
                  ? "bg-[var(--cv-primary-soft)] text-[var(--cv-text-primary)]"
                  : "text-[var(--cv-text-secondary)] hover:bg-[var(--cv-surface-glass-inner)] hover:text-[var(--cv-text-primary)]"
              }`}
            >
              {activeTab === "documents" && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[var(--cv-primary)]"
                />
              )}
              <span className="flex items-center gap-2.5">
                <FolderLock className="h-4 w-4 shrink-0" />
                <span className="hidden xl:inline">Documents</span>
              </span>
              <span
                className={`hidden rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums xl:inline ${
                  activeTab === "documents"
                    ? "bg-[var(--cv-primary-soft)] text-[var(--cv-primary)]"
                    : "bg-[var(--cv-surface-glass-inner)] text-[var(--cv-text-muted)]"
                }`}
              >
                {documents.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange("shares")}
              aria-current={activeTab === "shares" ? "page" : undefined}
              title="Active Shares"
              className={`relative flex h-11 w-full items-center justify-center rounded-[12px] px-2 text-sm font-medium transition-colors duration-[180ms] xl:justify-between xl:px-3 ${
                activeTab === "shares"
                  ? "bg-[var(--cv-primary-soft)] text-[var(--cv-text-primary)]"
                  : "text-[var(--cv-text-secondary)] hover:bg-[var(--cv-surface-glass-inner)] hover:text-[var(--cv-text-primary)]"
              }`}
            >
              {activeTab === "shares" && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[var(--cv-primary)]"
                />
              )}
              <span className="flex items-center gap-2.5">
                <Link2 className="h-4 w-4 shrink-0" />
                <span className="hidden xl:inline">Active Shares</span>
              </span>
              <span
                className={`hidden rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums xl:inline ${
                  activeTab === "shares"
                    ? "bg-[var(--cv-primary-soft)] text-[var(--cv-primary)]"
                    : "bg-[var(--cv-surface-glass-inner)] text-[var(--cv-text-muted)]"
                }`}
              >
                {activeShareCount}
              </span>
            </button>
          </nav>
        </div>

        <div className="border-t border-[var(--cv-glass-divider)] p-3">
          <div className="glass-inset flex items-center justify-center gap-2.5 p-2 xl:justify-start">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-xs font-semibold text-white">
              {getInitials(profile.displayName)}
            </div>
            <div className="hidden min-w-0 flex-1 xl:block">
              <p className="flex items-center gap-1 truncate text-xs font-semibold text-[var(--cv-text-primary)]">
                <span className="truncate">{profile.displayName}</span>
                {profile.emailVerified && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--cv-accent)]" />
                )}
              </p>
              <p className="truncate text-[11px] text-[var(--cv-text-muted)]">
                {profile.email}
              </p>
            </div>
            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={props.onSignOut}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--cv-text-secondary)] transition-colors hover:bg-[var(--cv-danger-soft)] hover:text-[var(--cv-danger)] xl:flex"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="glass-strong sticky top-0 z-20 mx-4 mt-4 flex h-16 items-center justify-between rounded-[var(--cv-radius-lg)] px-6">
          <h1 className="cv-h2">
            {TAB_TITLES[activeTab]}
          </h1>

          <div className="flex items-center gap-3">
            {activeTab === "documents" && (
              <div className="relative w-[clamp(200px,26vw,320px)]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cv-text-muted)]" />
                <input
                  type="text"
                  value={props.searchQuery}
                  onChange={(e) => props.onSearchChange(e.target.value)}
                  placeholder="Search files"
                  className="cv-input h-10 w-full pl-9 pr-8 text-xs"
                />
                {props.searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => props.onSearchChange("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--cv-text-muted)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              aria-label="Toggle theme"
              title="Toggle theme"
              onClick={toggleTheme}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface-glass-inner)] text-[var(--cv-text-secondary)] transition-colors hover:text-[var(--cv-text-primary)]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {profile.emailVerified ? (
              <span className="cv-badge cv-badge-trust">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified
              </span>
            ) : (
              <Link
                href="/verify-email"
                className="cv-badge cv-badge-warn"
              >
                Unverified
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] p-8">
          {activeTab === "documents" ? (
            <DesktopDocumentGrid
              documents={props.filteredDocuments}
              totalCount={documents.length}
              formatFilter={props.formatFilter}
              tierFilter={props.tierFilter}
              hasActiveFilters={hasActiveFilters}
              onFormatFilterChange={props.onFormatFilterChange}
              onTierFilterChange={props.onTierFilterChange}
              onClearFilters={props.onClearFilters}
              onOpenViewer={props.onOpenViewer}
              onOpenUpload={props.onOpenUpload}
              onOpenScan={props.onOpenScan}
              onDelete={props.onDeleteDocument}
            />
          ) : activeTab === "shares" ? (
            <DesktopSharesTab
              shares={shares}
              ownerId={props.ownerId}
              onRevoke={props.onRevokeShare}
              onRevokeAll={props.onRevokeAll}
            />
          ) : activeTab === "issuer" ? (
            <DesktopIssuerStudio
              ownerId={props.ownerId}
              defaultName={profile.displayName}
              onSigned={props.onRefresh}
            />
          ) : (
            <DesktopProfileView
              profile={profile}
              documents={documents}
              shares={shares}
              onCopy={props.onCopy}
              onSignOut={props.onSignOut}
            />
          )}
        </main>
      </div>

      <DesktopUploadModal
        open={props.uploadOpen}
        onClose={props.onCloseUpload}
        onSave={props.onSaveDocument}
      />

      {props.pendingApproval && (
        <div
          role="dialog"
          aria-label="Approval request"
          className="fixed bottom-20 right-6 z-50 w-[340px] rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-xl"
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
              className="flex-1 rounded-lg bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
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
              className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Deny
            </button>
          </div>
        </div>
      )}

      {props.toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {props.toast}
        </div>
      )}
    </div>
  );
}
