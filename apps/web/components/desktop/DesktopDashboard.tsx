"use client";

import Link from "next/link";
import {
  BadgeCheck,
  Camera,
  CheckCircle2,
  FolderLock,
  Link2,
  LogOut,
  Plus,
  ScanLine,
  Search,
  ShieldCheck,
  UserCircle2,
  X,
} from "lucide-react";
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
import { DesktopViewerModal } from "@/components/desktop/DesktopViewerModal";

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
  viewerDoc: VaultDocument | null;
  toast: string | null;
  onSearchChange: (q: string) => void;
  onFormatFilterChange: (f: "all" | DocFormat) => void;
  onTierFilterChange: (t: "all" | TrustTier) => void;
  onClearFilters: () => void;
  onOpenUpload: () => void;
  onOpenScan: () => void;
  onCloseUpload: () => void;
  onSaveDocument: (doc: VaultDocument) => void;
  onOpenViewer: (doc: VaultDocument) => void;
  onCloseViewer: () => void;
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
  const activeShareCount = shares.filter((s) => s.status === "active").length;
  const hasActiveFilters =
    props.formatFilter !== "all" ||
    props.tierFilter !== "all" ||
    props.searchQuery.trim().length > 0;

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <aside className="sticky top-0 flex h-screen w-[240px] shrink-0 flex-col justify-between border-r border-[#E2E8F0] bg-white">
        <div>
          <div className="flex h-16 items-center gap-2.5 border-b border-[#E2E8F0] px-5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-white">
              <ShieldCheck className="h-4 w-4" strokeWidth={2.2} />
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-[#0F172A]">
              ConsentVault
            </span>
          </div>

          <div className="space-y-2 px-4 pb-2 pt-4">
            <button
              type="button"
              onClick={props.onOpenUpload}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] cv-press"
            >
              <Plus className="h-4 w-4" />
              Upload Document
            </button>
            <button
              type="button"
              onClick={props.onOpenScan}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]"
            >
              <Camera className="h-3.5 w-3.5" />
              Scan Document
            </button>
          </div>

          <nav className="space-y-1 px-3 py-2" aria-label="Vault navigation">
            <button
              type="button"
              onClick={() => onTabChange("documents")}
              className={`flex h-9 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors ${
                activeTab === "documents"
                  ? "bg-[#F1F5F9] text-[#0F172A]"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderLock className="h-4 w-4" />
                Documents
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-[#64748B] border border-[#E2E8F0] tabular-nums">
                {documents.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange("shares")}
              className={`flex h-9 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors ${
                activeTab === "shares"
                  ? "bg-[#F1F5F9] text-[#0F172A]"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Link2 className="h-4 w-4" />
                Active Shares
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-[#64748B] border border-[#E2E8F0] tabular-nums">
                {activeShareCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange("issuer")}
              className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                activeTab === "issuer"
                  ? "bg-[#F1F5F9] text-[#0F172A]"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
            >
              <BadgeCheck className="h-4 w-4" />
              Issuer Studio
            </button>

            <button
              type="button"
              onClick={() => onTabChange("profile")}
              className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                activeTab === "profile"
                  ? "bg-[#F1F5F9] text-[#0F172A]"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
            >
              <UserCircle2 className="h-4 w-4" />
              Profile
            </button>

            <Link
              href="/qr-xray"
              className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <ScanLine className="h-4 w-4" />
              QR X-Ray
            </Link>
          </nav>
        </div>

        <div className="border-t border-[#E2E8F0] p-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-xs font-semibold text-white">
              {getInitials(profile.displayName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 truncate text-xs font-semibold text-[#0F172A]">
                <span className="truncate">{profile.displayName}</span>
                {profile.emailVerified && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                )}
              </p>
              <p className="truncate text-[11px] text-[#64748B]">
                {profile.email}
              </p>
            </div>
            <button
              type="button"
              aria-label="Sign out"
              onClick={props.onSignOut}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white/90 px-8 backdrop-blur">
          <h1 className="text-lg font-semibold tracking-[-0.02em] text-[#0F172A]">
            {TAB_TITLES[activeTab]}
          </h1>

          <div className="flex items-center gap-3">
            {activeTab === "documents" && (
              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={props.searchQuery}
                  onChange={(e) => props.onSearchChange(e.target.value)}
                  placeholder="Search files"
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pl-8 pr-8 text-xs text-[#0F172A] outline-none focus:border-[#2563EB] focus:bg-white"
                />
                {props.searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => props.onSearchChange("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {profile.emailVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-xs font-medium text-[#0F766E]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified
              </span>
            ) : (
              <Link
                href="/verify-email"
                className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-1 text-xs font-medium text-[#334155]"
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

      <DesktopViewerModal
        doc={props.viewerDoc}
        onClose={props.onCloseViewer}
        onDelete={props.onDeleteDocument}
        onCopy={props.onCopy}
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
