"use client";

import { Download, Printer } from "lucide-react";
import { GlassModal } from "@/src/components/GlassModal";

export interface ReceiptPayload {
  receipt_id?: string;
  notice_version?: string;
  issued_at?: string;
  expires_at?: string;
  revoked_at?: string | null;
  recipient_verifier?: string;
  specified_purpose?: string;
  itemised_fields_disclosed?: string[];
  fields_withheld?: string[];
  qr_sanitized?: boolean;
  watermark_code?: string;
  withdrawal_link?: string;
  rights_exercise_link?: string;
  dpb_complaint_link?: string;
  audit_head_hash?: string;
  receiptVersion?: string;
  sessionId?: string;
  purpose?: string;
  verifierName?: string;
  fieldsDisclosed?: string[];
  viewsUsed?: number;
  maxViews?: number;
}

interface DesktopReceiptModalProps {
  receipt: ReceiptPayload;
  onClose: () => void;
}

export function DesktopReceiptModal({ receipt, onClose }: DesktopReceiptModalProps) {
  const disclosed = receipt.itemised_fields_disclosed ?? receipt.fieldsDisclosed ?? [];
  const withheld = receipt.fields_withheld ?? [];
  const receiptId = receipt.receipt_id ?? receipt.sessionId ?? "receipt";

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(receipt, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `consent-receipt-${receiptId}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <GlassModal
      open
      onClose={onClose}
      title="Consent Receipt"
      closeOnOverlayClick
      widthClass="sm:max-w-xl"
      footer={
        <div className="flex items-center justify-end gap-2.5 print:hidden">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="cv-btn cv-btn-secondary h-10 px-4 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Download JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="cv-btn cv-btn-primary h-10 px-4 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="cv-badge cv-badge-trust">
            {receipt.notice_version ?? receipt.receiptVersion ?? "dpdp-rule3-aligned-v1"}
          </span>
          <span className="font-mono text-xs text-[var(--cv-text-muted)]">
            {receiptId}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="glass-inset p-3">
            <span className="cv-caption">Verifier</span>
            <p className="mt-0.5 font-semibold text-[var(--cv-text-primary)]">
              {receipt.recipient_verifier ?? receipt.verifierName ?? "—"}
            </p>
          </div>
          <div className="glass-inset p-3">
            <span className="cv-caption">Purpose</span>
            <p className="mt-0.5 font-semibold text-[var(--cv-text-primary)]">
              {receipt.specified_purpose ?? receipt.purpose ?? "—"}
            </p>
          </div>
          <div className="glass-inset p-3">
            <span className="cv-caption">Watermark Code</span>
            <p className="mt-0.5 font-mono font-semibold text-[var(--cv-text-primary)]">
              {receipt.watermark_code ?? "—"}
            </p>
          </div>
          <div className="glass-inset p-3">
            <span className="cv-caption">QR Sanitized</span>
            <p className="mt-0.5 font-semibold text-[var(--cv-accent)]">
              {receipt.qr_sanitized === false ? "No" : "Yes"}
            </p>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <p className="cv-label">
              Disclosed to verifier ({disclosed.length})
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {disclosed.length === 0 ? (
                <span className="cv-caption">None</span>
              ) : (
                disclosed.map((f) => (
                  <span key={f} className="cv-badge cv-badge-info">
                    {f}
                  </span>
                ))
              )}
            </div>
          </div>

          {withheld.length > 0 && (
            <div>
              <p className="cv-label">
                Withheld from verifier ({withheld.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {withheld.map((f) => (
                  <span key={f} className="cv-badge cv-badge-trust">
                    {f}
                  </span>
                ))}
              </div>
            </div>
          )}

          {receipt.audit_head_hash && (
            <div className="glass-inset p-3 font-mono text-[11px] text-[var(--cv-text-muted)] break-all">
              audit_head: {receipt.audit_head_hash}
            </div>
          )}
        </div>
      </div>
    </GlassModal>
  );
}
