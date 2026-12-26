"use client";

import {
  BadgeCheck,
  FolderLock,
  Link2,
  Plus,
  ShieldCheck,
  UserCircle2,
} from "lucide-react";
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
import { MobileViewerSheet } from "@/components/mobile/MobileViewerSheet";

interface MobileDashboardProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  documents: VaultDocument[];
  filteredDocuments: VaultDocument[];
  shares: ShareSessionSummary[];
  profile: UserProfileUI;
  formatFilter: "all" | DocFormat;
  uploadOpen: boolean;
  viewerDoc: VaultDocument | null;
  toast: string | null;
  onFormatFilterChange: (f: "all" | DocFormat) => void;
  onClearFilters: () => void;
  onOpenUpload: () => void;
  onCloseUpload: () => void;
  onSaveDocument: (doc: VaultDocument) => void;
  onOpenViewer: (doc: VaultDocument) => void;
  onCloseViewer: () => void;
  onDeleteDocument: (docId: string) => void;
  onRevokeShare: (shareId: string) => void;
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

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E2E8F0] bg-white px-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-white">
            <ShieldCheck className="h-4 w-4" strokeWidth={2.2} />
          </div>
          <span className="text-sm font-semibold text-[#0F172A]">
            {TAB_LABELS[activeTab]}
          </span>
        </div>

        <button
          type="button"
          aria-label="Upload Document"
          onClick={props.onOpenUpload}
          className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#2563EB] text-white"
        >
          <Plus className="h-5 w-5" />
        </button>
      </header>

      <main className="flex-1 px-4 pb-24 pt-4">
        {activeTab === "documents" ? (
          <MobileDocumentList
            documents={props.filteredDocuments}
            formatFilter={props.formatFilter}
            hasActiveFilters={props.formatFilter !== "all"}
            onFormatFilterChange={props.onFormatFilterChange}
            onClearFilters={props.onClearFilters}
            onOpenViewer={props.onOpenViewer}
            onOpenUpload={props.onOpenUpload}
          />
        ) : activeTab === "shares" ? (
          <MobileSharesTab
            shares={props.shares}
            onRevoke={props.onRevokeShare}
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
            onCopy={props.onCopy}
            onSignOut={props.onSignOut}
          />
        )}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex h-[64px] items-center justify-around border-t border-[#E2E8F0] bg-white pb-[env(safe-area-inset-bottom)]"
      >
        {(
          [
            { key: "documents", label: "Documents", Icon: FolderLock },
            { key: "shares", label: "Shares", Icon: Link2 },
            { key: "issuer", label: "Issuer", Icon: BadgeCheck },
            { key: "profile", label: "Profile", Icon: UserCircle2 },
          ] as const
        ).map(({ key, label, Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onTabChange(key)}
              className={`relative flex h-full flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active ? "text-[#2563EB]" : "text-[#64748B]"
              }`}
            >
              {active && (
                <span className="absolute top-0 h-[2px] w-8 rounded-b bg-[#2563EB]" />
              )}
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <MobileUploadSheet
        open={props.uploadOpen}
        onClose={props.onCloseUpload}
        onSave={props.onSaveDocument}
      />

      <MobileViewerSheet
        doc={props.viewerDoc}
        onClose={props.onCloseViewer}
        onDelete={props.onDeleteDocument}
        onCopy={props.onCopy}
      />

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
