import { ShieldCheck } from "lucide-react";

interface BrandPanelProps {
  headline: string;
  subcopy: string;
}

export function DesktopBrandPanel({ headline, subcopy }: BrandPanelProps) {
  return (
    <aside className="relative flex flex-col justify-between bg-[#0F172A] text-white p-12 overflow-hidden min-h-screen">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, #94A3B8 1px, transparent 0)",
          backgroundSize: "28px 28px",
        }}
      />

      <div className="relative z-10 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] text-white">
          <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
        </div>
        <div>
          <p className="text-lg font-semibold tracking-tight leading-none">
            ConsentVault
          </p>
          <p className="text-xs text-slate-400 mt-1">
            HLT-FIN-40 · DPDP Rule 3-aligned
          </p>
        </div>
      </div>

      <div className="relative z-10 max-w-md space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-[#0F766E]/20 px-3 py-1 text-xs font-medium text-teal-200">
          <span className="h-1.5 w-1.5 rounded-full bg-teal-300" />
          Purpose-limited &amp; revocable proof
        </div>
        <h1 className="text-4xl font-semibold tracking-tight leading-[1.15] text-white">
          {headline}
        </h1>
        <p className="text-base leading-relaxed text-slate-300">{subcopy}</p>

        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-800">
          <div>
            <p className="text-sm font-semibold text-white">0 views burned</p>
            <p className="text-xs text-slate-400 mt-1">
              Bot-safe preview routing
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">1-click revoke</p>
            <p className="text-xs text-slate-400 mt-1">
              Instant HTTP 403 cutoff
            </p>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
        <span>Demo identity: Aarav Verma (SOIT, RGPV Bhopal)</span>
        <span>Free Tier · Zero PDFs</span>
      </div>
    </aside>
  );
}
