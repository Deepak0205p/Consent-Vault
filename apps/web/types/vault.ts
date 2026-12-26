export type DocFormat = "pdf" | "image" | "json" | "text" | "other";

export type DocCategory =
  | "marksheet"
  | "student_id"
  | "identity_card"
  | "certificate"
  | "address_proof"
  | "resume"
  | "other";

export type TrustTier = "tier1_self" | "tier2_signed";

export type DashboardTab = "documents" | "shares" | "issuer" | "profile";

export type ViewerMode = "original" | "scoped" | "raw";

export interface VaultClaimField {
  key: string;
  label: string;
  value: string;
  sensitive: boolean;
  disclosedByDefault: boolean;
  isRangeBand?: boolean;
  bandLabel?: string;
}

export interface VaultDocument {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  format: DocFormat;
  category: DocCategory;
  trustTier: TrustTier;
  issuerName: string;
  sizeBytes: number;
  uploadedAt: string;
  qrDetected: boolean;
  qrStripped: boolean;
  encryptionLabel: "AES-256-GCM";
  previewUrl?: string;
  textContent?: string;
  claims: VaultClaimField[];
  activeSharesCount: number;
  notes?: string;
}

export interface ShareSessionSummary {
  id: string;
  docId: string;
  docTitle: string;
  purposeLabel: string;
  verifierLabel: string;
  status: "active" | "expired" | "revoked";
  viewsUsed: number;
  maxViews: number;
  expiresAtLabel: string;
  fieldsShared: string[];
}

export interface UserProfileUI {
  displayName: string;
  email: string;
  emailVerified: boolean;
  institution: string;
  team: string;
  demoRollNo: string;
  maskedDemoId: string;
  storageUsedBytes: number;
  storageQuotaBytes: number;
}
