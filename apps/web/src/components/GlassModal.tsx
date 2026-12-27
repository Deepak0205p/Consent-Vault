"use client";

import { useEffect, useId, type ReactNode } from "react";
import { X } from "lucide-react";

interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: ReactNode;
  footer?: ReactNode;
  widthClass?: string;
  closeOnOverlayClick?: boolean;
  children: ReactNode;
}

export function GlassModal({
  open,
  onClose,
  title,
  icon,
  footer,
  widthClass = "sm:max-w-[560px]",
  closeOnOverlayClick = false,
  children,
}: GlassModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="cv-fade fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      style={{
        backgroundColor: "rgba(8, 14, 26, 0.45)",
        backdropFilter: "blur(10px) saturate(120%)",
        WebkitBackdropFilter: "blur(10px) saturate(120%)",
      }}
      onClick={(e) => {
        if (closeOnOverlayClick && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`glass-strong cv-modal-panel flex max-h-[min(88vh,900px)] w-full flex-col overflow-hidden rounded-b-none rounded-t-[20px] sm:rounded-[var(--cv-radius-xl)] ${widthClass}`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--cv-border)] sm:hidden"
        />

        <div className="flex shrink-0 items-center justify-between border-b border-[var(--cv-glass-divider)] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon}
            <h2 id={titleId} className="cv-h3 truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--cv-text-secondary)] transition-colors hover:bg-[var(--cv-surface-glass-inner)] hover:text-[var(--cv-text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-[var(--cv-glass-divider)] px-5 py-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
