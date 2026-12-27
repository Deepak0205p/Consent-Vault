import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/src/lib/firebase", () => ({
  firebaseApp: {},
  auth: { currentUser: null },
  db: {},
}));

vi.mock("@/src/lib/api", () => ({
  apiFetch: vi.fn(),
  getApiBaseUrl: () => "http://127.0.0.1:8787",
  getWsBaseUrl: () => "ws://127.0.0.1:8787",
}));

import {
  buildStudentTemplateData,
  categorizeStudentDocument,
  formatCgpaBand,
} from "@/lib/studentDocuments";
import { DesktopDocumentPage } from "@/components/desktop/DesktopDocumentPage";
import { MobileDocumentPage } from "@/components/mobile/MobileDocumentPage";
import type { VaultDocument } from "@/types/vault";

function extractAsideTextOnly(html: string): string {
  const match = /<aside\b[^>]*>([\s\S]*?)<\/aside>/i.exec(html);
  expect(match).not.toBeNull();
  return (match?.[1] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

describe("Gate 2 Adversarial Frontend & Categorization Probes", () => {
  it("handles ambiguous/conflicting titles vs filenames vs extractedFields", () => {
    expect(
      categorizeStudentDocument({
        title: "Internship Offer vs Transfer Certificate",
      })
    ).toBe("transfer_certificate");

    expect(
      categorizeStudentDocument({
        title: "Document 2025",
        fileName: "TC_2025.pdf",
      })
    ).toBe("transfer_certificate");

    expect(
      categorizeStudentDocument({
        docType: "student_id",
        title: "Admit Card",
      })
    ).toBe("id_card");

    expect(
      categorizeStudentDocument({
        title: "Semester Exam Admit Card",
        fileName: "admit-card-sem6.png",
        extractedFields: { examCenter: "Block B", semester: "Sem 6" },
      })
    ).toBe("admit_card");

    // Conflicting noisy textContent mentioning semester CGPA should not override explicit title
    expect(
      categorizeStudentDocument({
        title: "Semester Tuition Fee Receipt",
        fileName: "receipt.pdf",
        textContent: "Semester 6 tuition fee paid. Previous semester CGPA 8.2 marksheet reference.",
      })
    ).toBe("fee_scholarship");

    // CamelCase field keys (e.g. examCenter) split cleanly and title outweighs conflicting fileName
    expect(
      categorizeStudentDocument({
        title: "Semester Exam Admit Card",
        fileName: "sem6-marksheet.png",
        extractedFields: { examCenter: "Block B", semester: "Sem 6" },
      })
    ).toBe("admit_card");

    // Pure camelCase field key match with neutral title/fileName
    expect(
      categorizeStudentDocument({
        title: "Student Notice",
        fileName: "doc.pdf",
        extractedFields: { examCenter: "Hall 4", reportingTime: "09:00 AM" },
      })
    ).toBe("admit_card");
  });

  it("renders subjectsSummary when structured subjects array is absent, omits when empty/null, and escapes XSS", () => {
    const withSummary: VaultDocument = {
      id: "doc_sub_sum",
      title: "Sem 6 Marksheet",
      fileName: "marksheet.png",
      mimeType: "image/png",
      format: "image",
      category: "marksheet",
      trustTier: "tier1_self",
      issuerName: "Self-Uploaded",
      sizeBytes: 100,
      uploadedAt: "2026-12-27T00:00:00.000Z",
      qrDetected: false,
      qrStripped: true,
      encryptionLabel: "AES-256-GCM",
      claims: [],
      extractedFields: {
        documentCategory: "marksheet",
        fullName: "Neha",
        subjectsSummary: "OS: A+, DBMS: A <script>alert(9)</script>",
      },
      activeSharesCount: 0,
    };

    for (const html of [
      renderToStaticMarkup(
        <DesktopDocumentPage
          doc={withSummary}
          initialMode="cv-digital"
          onBack={() => {}}
          onDelete={() => {}}
        />
      ),
      renderToStaticMarkup(
        <MobileDocumentPage
          doc={withSummary}
          initialMode="cv-digital"
          onBack={() => {}}
          onDelete={() => {}}
        />
      ),
    ]) {
      expect(html).toContain("Subjects Summary");
      expect(html).toContain("OS: A+, DBMS: A");
      expect(html).not.toContain("<script>");
      expect(html).toContain("&lt;script&gt;alert(9)&lt;/script&gt;");
    }

    const emptySummary: VaultDocument = {
      ...withSummary,
      extractedFields: {
        documentCategory: "marksheet",
        fullName: "Neha",
        subjectsSummary: "   ",
      },
    };
    const emptyHtml = renderToStaticMarkup(
      <DesktopDocumentPage
        doc={emptySummary}
        initialMode="cv-digital"
        onBack={() => {}}
        onDelete={() => {}}
      />
    );
    expect(emptyHtml).not.toContain("Subjects Summary");
  });

  it("maps OCR-emitted OcrExtractedFields keys (programOrCourse, roleOrDesignation, resultOrStatus, purposeOrRemarks) into CV-Digital templates", () => {
    const expModel = buildStudentTemplateData({
      id: "doc_ocr_exp",
      title: "Experience Letter",
      category: "experience_certificate",
      extractedFields: {
        documentCategory: "experience_certificate",
        fullName: "Aarav Verma",
        institution: "Amber Flow",
        roleOrDesignation: "Backend Intern",
        purposeOrRemarks: "Completed 12-week backend sprint",
      },
    });
    expect(expModel.category).toBe("experience_certificate");
    if (expModel.category === "experience_certificate") {
      expect(expModel.role).toBe("Backend Intern");
      expect(expModel.remarks).toBe("Completed 12-week backend sprint");
    }

    const markModel = buildStudentTemplateData({
      id: "doc_ocr_mark",
      title: "Sem 6 Marksheet",
      category: "marksheet",
      extractedFields: {
        documentCategory: "marksheet",
        fullName: "Aarav Verma",
        institution: "RGPV Bhopal",
        programOrCourse: "B.Tech Computer Science",
        resultOrStatus: "PASS",
      },
    });
    expect(markModel.category).toBe("marksheet");
    if (markModel.category === "marksheet") {
      expect(markModel.program).toBe("B.Tech Computer Science");
      expect(markModel.resultStatus).toBe("PASS");
    }
  });

  it("handles integer-scaled CGPA edge cases (0..100)", () => {
    expect(formatCgpaBand(0, 0)).toBe("0.0");
    expect(formatCgpaBand(0, 100)).toBe("0.0–10.0");
    expect(formatCgpaBand(100, 100)).toBe("10.0");
    expect(formatCgpaBand(80, 84)).toBe("8.0–8.4");
    expect(formatCgpaBand(80, undefined)).toBe("8.0+");
    expect(formatCgpaBand(null, null)).toBeNull();
    expect(formatCgpaBand("", "")).toBeNull();
  });

  it("handles empty/null/undefined extractedFields cleanly without crashing or printing null/undefined", () => {
    const doc: VaultDocument = {
      id: "doc_empty",
      title: "Empty Doc",
      fileName: "empty.pdf",
      mimeType: "application/pdf",
      format: "pdf",
      category: "marksheet",
      trustTier: "tier1_self",
      issuerName: "Self-Uploaded",
      sizeBytes: 0,
      uploadedAt: "2026-12-27T00:00:00.000Z",
      qrDetected: false,
      qrStripped: true,
      encryptionLabel: "AES-256-GCM",
      claims: [],
      extractedFields: {
        fullName: "",
        institution: undefined as unknown as string,
        cgpaBand: null as unknown as string,
      },
      activeSharesCount: 0,
    };

    const model = buildStudentTemplateData(doc);
    expect(model.category).toBe("marksheet");
    expect(model.hasExtractedData).toBe(false);

    const desktopHtml = renderToStaticMarkup(
      <DesktopDocumentPage
        doc={doc}
        initialMode="cv-digital"
        onBack={() => {}}
        onDelete={() => {}}
      />
    );
    expect(desktopHtml).not.toContain("undefined");
    expect(desktopHtml).not.toMatch(/>\s*null\s*</i);
  });

  it("escapes XSS-like strings in title and extractedFields and keeps <aside> strictly minimal even with bait doc metadata", () => {
    const xss = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    const baitDoc: VaultDocument = {
      id: "doc_xss",
      title: `Tier 1 Self Format Size Category Issuer Added Encryption QR Status ${xss}`,
      fileName: `marksheet_${xss}.png`,
      mimeType: "image/png",
      format: "image",
      category: "marksheet",
      trustTier: "tier1_self",
      issuerName: "Tier 1 Self Issuer",
      sizeBytes: 1234,
      uploadedAt: "2026-12-27T00:00:00.000Z",
      qrDetected: false,
      qrStripped: true,
      encryptionLabel: "AES-256-GCM",
      claims: [],
      extractedFields: {
        fullName: xss,
        institution: '"><svg/onload=alert(2)>',
        rollOrRefNo: xss,
        cgpaBand: xss,
      },
      activeSharesCount: 0,
    };

    for (const html of [
      renderToStaticMarkup(
        <DesktopDocumentPage
          doc={baitDoc}
          initialMode="cv-digital"
          onBack={() => {}}
          onDelete={() => {}}
        />
      ),
      renderToStaticMarkup(
        <MobileDocumentPage
          doc={baitDoc}
          initialMode="cv-digital"
          onBack={() => {}}
          onDelete={() => {}}
        />
      ),
    ]) {
      expect(html).not.toContain("<script>");
      expect(html).not.toContain("<img src=x");
      expect(html).not.toContain("<svg/onload");
      expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

      const asideText = extractAsideTextOnly(html);
      expect(asideText).toBe("Original CV-Digital Self uploaded and verified by owner");
    }
  });
});
