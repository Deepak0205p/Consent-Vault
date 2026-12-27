"use client";

import { Download, Printer, X } from "lucide-react";
import type { ReceiptPayload } from "@/components/desktop/DesktopReceiptModal";

interface MobileReceiptSheetProps {
  receipt: ReceiptPayload;
  onClose: () => void;
}

export function MobileReceiptSheet({ receipt, onClose }: MobileReceiptSheetProps) {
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
    <div className="fixed inset-0 z-50 flex items-end bg-[#0F172A]/40 backdrop-blur-sm print:items-start print:bg-white cv-fade">
      <div className="w-full max-h-[90vh] overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl print:max-h-none print:rounded-none print:shadow-none">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
              {receipt.notice_version ?? receipt.receiptVersion ?? "dpdp-rule3-aligned-v1"}
            </p>
            <h3 className="mt-0.5 text-base font-semibold text-[#0F172A]">
              Consent Receipt
            </h3>
            <p className="font-mono text-[11px] text-[#64748B] truncate max-w-[260px]">
              {receiptId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC] print:hidden"
            aria-label="Close receipt"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-lg bg-[#F8FAFC] p-2.5">
            <span className="text-[#64748B]">Verifier</span>
            <p className="mt-0.5 font-medium text-[#0F172A]">
              {receipt.recipient_verifier ?? receipt.verifierName ?? "—"}
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-2.5">
            <span className="text-[#64748B]">Purpose</span>
            <p className="mt-0.5 font-medium text-[#0F172A]">
              {receipt.specified_purpose ?? receipt.purpose ?? "—"}
            </p>
          </div>
          <div className="col-span-2 rounded-lg bg-[#F8FAFC] p-2.5 flex items-center justify-between">
            <span className="text-[#64748B]">Watermark Code</span>
            <span className="font-mono font-medium text-[#0F172A]">
              {receipt.watermark_code ?? "—"}
            </span>
          </div>
        </div>

        <div className="mt-3.5 space-y-2.5 text-xs">
          <div>
            <p className="font-medium text-[#0F172A]">
              Disclosed ({disclosed.length})
            </p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {disclosed.map((f) => (
                <span
                  key={f}
                  className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-medium text-[#2563EB]"
                >
                  {f}
                </span>
              ))}
            </div>
          </div>

          {withheld.length > 0 && (
            <div>
              <p className="font-medium text-[#0F172A]">
                Withheld ({withheld.length})
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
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
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2 font-mono text-[10px] text-[#64748B] break-all">
              head: {receipt.audit_head_hash}
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 print:hidden">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A]"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] text-xs font-medium text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>
    </div>
  );
}
