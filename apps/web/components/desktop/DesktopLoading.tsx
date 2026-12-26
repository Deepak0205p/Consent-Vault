import { ShieldCheck } from "lucide-react";

export function DesktopLoading() {
  return (
    <main className="min-h-screen w-full bg-[#F8FAFC] flex items-center justify-center p-12">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-10 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F172A] text-white relative">
          <ShieldCheck className="h-7 w-7" strokeWidth={2} />
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0F766E] ring-2 ring-white">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          </span>
        </div>

        <h1 className="mt-6 text-xl font-semibold tracking-tight text-[#0F172A]">
          ConsentVault
        </h1>
        <p className="mt-2 text-sm text-[#475569]">
          Preparing your consent vault...
        </p>

        <div className="mt-8 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
          <div className="h-full w-1/2 rounded-full bg-[#2563EB] animate-vault-progress" />
        </div>

        <p className="mt-5 text-xs text-[#475569]">
          Initializing local session UI
        </p>
      </div>
    </main>
  );
}
