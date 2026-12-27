import { ShieldCheck } from "lucide-react";

export function MobileLoading() {
  return (
    <main className="min-h-[100dvh] w-full bg-[#F8FAFC] safe-area-mobile flex flex-col items-center justify-center">
      <div className="cv-enter w-full max-w-[390px] rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-6 py-10 text-center shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F172A] text-white relative">
          <ShieldCheck className="h-7 w-7" strokeWidth={2} />
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0F766E] ring-2 ring-white">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          </span>
        </div>

        <h1 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-[#0F172A]">
          ConsentVault
        </h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Preparing your consent vault...
        </p>

        <div className="mt-7 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
          <div className="h-full w-1/2 rounded-full bg-[#2563EB] animate-vault-progress" />
        </div>
      </div>
    </main>
  );
}
