import { ShieldCheck } from "lucide-react";

interface BrandPanelProps {
  headline: string;
}

export function DesktopBrandPanel({ headline }: BrandPanelProps) {
  return (
    <aside className="flex flex-col justify-between bg-[#0F172A] text-white p-12 min-h-screen">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB] text-white">
          <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
        </div>
        <p className="text-lg font-semibold tracking-tight">ConsentVault</p>
      </div>

      <h1 className="max-w-md text-4xl font-semibold tracking-tight leading-[1.15] text-white">
        {headline}
      </h1>

      <div className="h-4" aria-hidden="true" />
    </aside>
  );
}
