import type { DocFormat } from "@/types/vault";

export function detectDocFormat(file: File): DocFormat {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();

  if (type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    type.startsWith("image/") ||
    /\.(png|jpg|jpeg|webp|svg|gif)$/i.test(name)
  ) {
    return "image";
  }
  if (type === "application/json" || name.endsWith(".json")) return "json";
  if (
    type.startsWith("text/") ||
    /\.(txt|md|csv)$/i.test(name)
  ) {
    return "text";
  }
  return "other";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatDateShort(iso);
}

export function getFormatMeta(format: DocFormat): {
  label: string;
  badgeClass: string;
} {
  switch (format) {
    case "pdf":
      return {
        label: "PDF",
        badgeClass: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
      };
    case "image":
      return {
        label: "IMAGE",
        badgeClass: "bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]",
      };
    case "json":
      return {
        label: "SD-JWT",
        badgeClass: "bg-[#0F172A] text-white border-[#0F172A]",
      };
    case "text":
      return {
        label: "TEXT",
        badgeClass: "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]",
      };
    default:
      return {
        label: "FILE",
        badgeClass: "bg-white text-[#475569] border-[#E2E8F0]",
      };
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function triggerFileDownload(
  fileName: string,
  previewUrl?: string,
  textContent?: string,
  mimeType = "application/octet-stream"
): void {
  if (previewUrl) {
    const a = document.createElement("a");
    a.href = previewUrl;
    a.download = fileName;
    a.click();
    return;
  }
  if (typeof textContent === "string") {
    const blob = new Blob([textContent], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
