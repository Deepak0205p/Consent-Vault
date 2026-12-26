import Link from "next/link";
import { ShieldCheck, ArrowRight } from "lucide-react";

const screens = [
  { href: "/login", title: "Login", desc: "Vault sign-in with demo button" },
  { href: "/signup", title: "Signup", desc: "Account creation & strength bar" },
  {
    href: "/forgot-password",
    title: "Forgot Password",
    desc: "Reset link & confirmation state",
  },
  {
    href: "/loading",
    title: "Loading Screen",
    desc: "Shield pulse & progress preview",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-[100dvh] w-full bg-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[#0F172A] leading-none">
              ConsentVault
            </h1>
            <p className="text-xs text-[#475569] mt-1">
              UI Preview Switcher · HLT-FIN-40
            </p>
          </div>
        </div>

        <nav className="mt-6 grid gap-2.5" aria-label="Screen previews">
          {screens.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex min-h-[56px] items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3 transition hover:border-[#2563EB] hover:bg-[#F8FAFC]"
            >
              <div>
                <p className="text-sm font-medium text-[#0F172A]">
                  {item.title}
                </p>
                <p className="text-xs text-[#475569]">{item.desc}</p>
              </div>
              <ArrowRight className="h-4 w-4 text-[#475569] transition group-hover:translate-x-0.5 group-hover:text-[#2563EB]" />
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}
