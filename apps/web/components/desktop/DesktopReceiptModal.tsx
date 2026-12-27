"use client";

import { Download, Printer, X } from "lucide-react";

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-6 backdrop-blur-sm print:bg-white print:p-0 cv-fade">
      <div className="w-full max-w-xl rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
              {receipt.notice_version ?? receipt.receiptVersion ?? "dpdp-rule3-aligned-v1"}
            </p>
            <h3 className="mt-1 text-lg font-semibold text-[#0F172A]">
              Consent Receipt
            </h3>
            <p className="font-mono text-xs text-[#64748B]">{receiptId}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] print:hidden"
            aria-label="Close receipt"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg bg-[#F8FAFC] p-3">
            <span className="text-[#64748B]">Verifier</span>
            <p className="mt-0.5 font-medium text-[#0F172A]">
              {receipt.recipient_verifier ?? receipt.verifierName ?? "—"}
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3">
            <span className="text-[#64748B]">Purpose</span>
            <p className="mt-0.5 font-medium text-[#0F172A]">
              {receipt.specified_purpose ?? receipt.purpose ?? "—"}
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3">
            <span className="text-[#64748B]">Watermark Code</span>
            <p className="mt-0.5 font-mono font-medium text-[#0F172A]">
              {receipt.watermark_code ?? "—"}
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3">
            <span className="text-[#64748B]">QR Sanitized</span>
            <p className="mt-0.5 font-medium text-[#0F766E]">
              {receipt.qr_sanitized === false ? "No" : "Yes"}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2.5 text-xs">
          <div>
            <p className="font-medium text-[#0F172A]">
              Disclosed Fields ({disclosed.length})
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {disclosed.length === 0 ? (
                <span className="text-[#64748B]">None</span>
              ) : (
                disclosed.map((f) => (
                  <span
                    key={f}
                    className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-medium text-[#2563EB]"
                  >
                    {f}
                  </span>
                ))
              )}
            </div>
          </div>

          {withheld.length > 0 && (
            <div>
              <p className="font-medium text-[#0F172A]">
                Withheld Fields ({withheld.length})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {withheld.map((f) => (
                  <span
                    key={f}
                    className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 font-medium text-[#0F766E]"
                  >
                    {f}
                  </span>
                ))}
              </div>
            </div>
          )}

          {receipt.audit_head_hash && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 font-mono text-[11px] text-[#64748B] break-all">
              audit_head: {receipt.audit_head_hash}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4 print:hidden">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <Download className="h-3.5 w-3.5" />
            Download JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}
