import { ShieldCheck } from "lucide-react";

interface BrandPanelProps {
  headline: string;
}

export function DesktopBrandPanel({ headline }: BrandPanelProps) {
  return (
    <aside className="relative flex flex-col justify-between bg-[#0F172A] cv-grid-pattern text-white p-12 min-h-screen overflow-hidden">
      <div className="relative z-10 flex items-center gap-3 cv-enter-fast">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-sm ring-1 ring-white/10">
          <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
        </div>
        <p className="text-lg font-semibold tracking-[-0.02em]">ConsentVault</p>
      </div>

      <h1 className="relative z-10 max-w-md text-4xl font-semibold tracking-[-0.02em] leading-[1.14] text-white cv-enter">
        {headline}
      </h1>

      <div className="relative z-10 h-4" aria-hidden="true" />
    </aside>
  );
}
