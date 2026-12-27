"use client";

import type { ReactNode } from "react";
import { Clock, FileCheck2, ShieldCheck } from "lucide-react";
import { AppBackdrop } from "@/src/components/AppBackdrop";

interface AuthShellProps {
  children: ReactNode;
}

const VALUE_ITEMS = [
  {
    Icon: ShieldCheck,
    text: "Consent-scoped sharing — reveal exactly the fields you approve",
  },
  {
    Icon: Clock,
    text: "Auto-expiring links with view limits",
  },
  {
    Icon: FileCheck2,
    text: "Tamper-evident audit chain & consent receipts",
  },
];

export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col justify-center overflow-x-hidden px-4 py-8 text-[var(--cv-text-primary)] lg:px-8">
      <AppBackdrop />

      <div className="relative z-10 mx-auto flex w-full max-w-[1040px] flex-col items-center gap-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
        {/* Compact mobile header */}
        <div className="flex flex-col items-center text-center lg:hidden">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-sm"
            style={{
              background:
                "linear-gradient(135deg, var(--cv-primary), var(--cv-accent))",
            }}
          >
            <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <p className="cv-h3 mt-3">ConsentVault</p>
          <p className="cv-caption mt-0.5">Share proof, not permanent PDFs.</p>
        </div>

        {/* Desktop brand column */}
        <div className="hidden max-w-[480px] flex-1 space-y-6 lg:block">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-sm"
              style={{
                background:
                  "linear-gradient(135deg, var(--cv-primary), var(--cv-accent))",
              }}
            >
              <ShieldCheck className="h-6 w-6" strokeWidth={2.2} />
            </div>
            <span className="cv-h3">ConsentVault</span>
          </div>

          <h1 className="cv-h1">Share proof, not permanent PDFs.</h1>

          <ul className="space-y-4">
            {VALUE_ITEMS.map(({ Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <span className="glass-inset mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center text-[var(--cv-accent)]">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="cv-body">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Centered floating glass auth card */}
        <main className="glass-strong cv-enter w-full max-w-[460px] rounded-[var(--cv-radius-xl)] p-6 sm:p-9">
          {children}
        </main>
      </div>
    </div>
  );
}
