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
  type StudentDocCategory,
} from "@/lib/studentDocuments";
import { DesktopCvDigitalView } from "@/components/desktop/DesktopCvDigitalView";
import { MobileCvDigitalView } from "@/components/mobile/MobileCvDigitalView";
import { DesktopDocumentPage } from "@/components/desktop/DesktopDocumentPage";
import { MobileDocumentPage } from "@/components/mobile/MobileDocumentPage";
import type { VaultDocument } from "@/types/vault";

function encodeB64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function makeSampleSdJwt(claims: Record<string, unknown>): string {
  const header = encodeB64UrlJson({ alg: "EdDSA", typ: "sd+jwt" });
  const payload = encodeB64UrlJson({ iss: "did:demo:rgpv-issuer", _sd_alg: "sha-256", _sd: [] });
  const disclosures = Object.entries(claims).map(([k, v]) =>
    encodeB64UrlJson(["salt123", k, v])
  );
  return `${header}.${payload}.sig~${disclosures.join("~")}~`;
}

function makeDoc(overrides: Partial<VaultDocument> = {}): VaultDocument {
  return {
    id: "doc_test_1",
    viewerAddress: "acctRandom123456.docRandom1234567890",
    title: "Student Document",
    fileName: "document.png",
    mimeType: "image/png",
    format: "image",
    category: "other",
    trustTier: "tier1_self",
    issuerName: "Self-Uploaded",
    sizeBytes: 24576,
    uploadedAt: "2026-12-20T10:00:00.000Z",
    qrDetected: false,
    qrStripped: true,
    encryptionLabel: "AES-256-GCM",
    previewUrl: "data:image/png;base64,iVBORw0KGgo=",
    claims: [],
    activeSharesCount: 0,
    payloadDecryptable: true,
    ...overrides,
  };
}

const FORBIDDEN_SIDEBAR_METADATA = [
  "Tier 1 Self",
  "Tier 2 Signed",
  "Format",
  "Size",
  "Category",
  "Issuer",
  "Added",
  "Encryption",
  "QR Status",
];

function extractAsideHtml(html: string): string {
  const match = /<aside\b[^>]*>([\s\S]*?)<\/aside>/i.exec(html);
  expect(match).not.toBeNull();
  return match?.[0] ?? "";
}

function stripAsideHtml(html: string): string {
  return html.replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, "");
}

describe("Student Document Categorization", () => {
  const cases: Array<{
    name: string;
    input: Parameters<typeof categorizeStudentDocument>[0];
    expected: StudentDocCategory;
  }> = [
    {
      name: "explicit id_card docType",
      input: { docType: "id_card", title: "My Document" },
      expected: "id_card",
    },
    {
      name: "legacy student_id alias -> id_card",
      input: { docType: "student_id", title: "RGPV Card" },
      expected: "id_card",
    },
    {
      name: "legacy identity_card alias -> id_card",
      input: { docType: "identity_card", title: "Campus Card" },
      expected: "id_card",
    },
    {
      name: "legacy academic_credential alias -> marksheet",
      input: { docType: "academic_credential", title: "Transcript" },
      expected: "marksheet",
    },
    {
      name: "inferred marksheet from title",
      input: { title: "B.Tech Semester VI Marksheet" },
      expected: "marksheet",
    },
    {
      name: "transfer certificate takes precedence over generic certificate",
      input: { title: "College Transfer Certificate (TC)", fileName: "tc-2026.pdf" },
      expected: "transfer_certificate",
    },
    {
      name: "TC word-boundary inference",
      input: { title: "RGPV TC Document" },
      expected: "transfer_certificate",
    },
    {
      name: "experience certificate takes precedence over generic certificate",
      input: { title: "Summer Internship Experience Certificate", textContent: "Worked as intern" },
      expected: "experience_certificate",
    },
    {
      name: "degree / provisional certificate",
      input: { title: "Provisional Degree Certificate 2026" },
      expected: "degree_certificate",
    },
    {
      name: "bonafide / enrollment certificate",
      input: { title: "Bonafide Student Certificate" },
      expected: "bonafide_certificate",
    },
    {
      name: "admit card / hall ticket",
      input: { title: "End Semester Hall Ticket", fileName: "admit-card.pdf" },
      expected: "admit_card",
    },
    {
      name: "fee receipt / scholarship letter",
      input: { title: "Tuition Fee Receipt Sem 6" },
      expected: "fee_scholarship",
    },
    {
      name: "hackathon / course achievement certificate",
      input: { title: "Winter Hackathon Participation Certificate" },
      expected: "achievement_certificate",
    },
    {
      name: "clean general fallback when unmatched",
      input: { docType: "other", title: "Personal Misc File", fileName: "notes.txt" },
      expected: "general",
    },
  ];

  it.each(cases)("categorizes $name -> $expected", ({ input, expected }) => {
    expect(categorizeStudentDocument(input)).toBe(expected);
  });
});

describe("CV-Digital Structured Template Builder", () => {
  const categorySamples: Array<{
    category: StudentDocCategory;
    doc: VaultDocument;
    expectedTexts: string[];
  }> = [
    {
      category: "id_card",
      doc: makeDoc({
        category: "id_card",
        title: "Student ID Card",
        extractedFields: {
          fullName: "Aarav Verma",
          rollOrRefNo: "0101CS26DEMO",
          institution: "SOIT, RGPV Bhopal",
          department: "Computer Science",
          academicYear: "2022-2026",
          validThru: "2026-06-30",
        },
      }),
      expectedTexts: ["Aarav Verma", "0101CS26DEMO", "SOIT, RGPV Bhopal"],
    },
    {
      category: "marksheet",
      doc: makeDoc({
        title: "Semester VI Marksheet",
        sdJwt: makeSampleSdJwt({
          fullName: "Deepak Singh Patel",
          institution: "SOIT, RGPV Bhopal",
          rollNumber: "0101CS26DEMO",
          cgpaMinScaled: 80,
          cgpaMaxScaled: 84,
        }),
      }),
      expectedTexts: ["Deepak Singh Patel", "SOIT, RGPV Bhopal", "8.0–8.4"],
    },
    {
      category: "transfer_certificate",
      doc: makeDoc({
        category: "other",
        title: "Transfer Certificate",
        extractedFields: {
          fullName: "Riya Sharma",
          institution: "Model Higher Secondary School",
          rollOrRefNo: "TC-2026-091",
          leavingDate: "2026-05-15",
          conduct: "Good",
        },
      }),
      expectedTexts: ["Riya Sharma", "TC-2026-091", "Good"],
    },
    {
      category: "experience_certificate",
      doc: makeDoc({
        category: "certificate",
        title: "Software Intern Experience Letter",
        extractedFields: {
          fullName: "Kabir Mehta",
          organization: "Amber Flow Labs",
          role: "Frontend Intern",
          duration: "12 Weeks",
        },
      }),
      expectedTexts: ["Kabir Mehta", "Amber Flow Labs", "Frontend Intern"],
    },
    {
      category: "degree_certificate",
      doc: makeDoc({
        category: "certificate",
        title: "Provisional Degree Certificate",
        extractedFields: {
          fullName: "Ananya Joshi",
          institution: "RGPV Bhopal",
          degreeTitle: "B.Tech",
          department: "CSE",
        },
      }),
      expectedTexts: ["Ananya Joshi", "RGPV Bhopal", "B.Tech"],
    },
    {
      category: "bonafide_certificate",
      doc: makeDoc({
        category: "certificate",
        title: "Bonafide Certificate",
        extractedFields: {
          fullName: "Devansh Rao",
          institution: "SOIT Bhopal",
          purpose: "Passport Verification",
          rollOrRefNo: "BF-114",
        },
      }),
      expectedTexts: ["Devansh Rao", "Passport Verification", "BF-114"],
    },
    {
      category: "admit_card",
      doc: makeDoc({
        category: "other",
        title: "Semester Exam Admit Card",
        extractedFields: {
          fullName: "Neha Kulkarni",
          examName: "RGPV B.Tech Sem VI",
          rollOrRefNo: "EX-9042",
          examCenter: "Block B Hall 3",
        },
      }),
      expectedTexts: ["Neha Kulkarni", "RGPV B.Tech Sem VI", "Block B Hall 3"],
    },
    {
      category: "fee_scholarship",
      doc: makeDoc({
        category: "other",
        title: "Scholarship Disbursement Letter",
        extractedFields: {
          fullName: "Sahil Tiwari",
          institution: "State Scholarship Portal",
          rollOrRefNo: "SCH-778",
          amount: "INR 25,000",
        },
      }),
      expectedTexts: ["Sahil Tiwari", "SCH-778", "INR 25,000"],
    },
    {
      category: "achievement_certificate",
      doc: makeDoc({
        category: "certificate",
        title: "Winter Hackathon Certificate",
        extractedFields: {
          fullName: "Priya Nair",
          institution: "HyperLearningTech",
          rollOrRefNo: "CERT-404",
          issueDate: "2026-01-12",
        },
      }),
      expectedTexts: ["Priya Nair", "HyperLearningTech", "CERT-404"],
    },
    {
      category: "general",
      doc: makeDoc({
        category: "other",
        title: "General Student Record",
        fileName: "record.txt",
        extractedFields: {
          fullName: "Meera Sen",
          note: "Verified copy",
        },
      }),
      expectedTexts: ["Meera Sen", "Verified copy"],
    },
  ];

  it.each(categorySamples)(
    "renders distinct structured CV-Digital template for $category on Desktop & Mobile without undefined/null",
    ({ category, doc, expectedTexts }) => {
      const model = buildStudentTemplateData(doc);
      expect(model.category).toBe(category);

      const desktopHtml = renderToStaticMarkup(
        <DesktopDocumentPage
          doc={doc}
          ownerId="owner-test"
          initialMode="cv-digital"
          onBack={() => {}}
          onDelete={async () => {}}
        />
      );
      const mobileHtml = renderToStaticMarkup(
        <MobileDocumentPage
          doc={doc}
          ownerId="owner-test"
          initialMode="cv-digital"
          onBack={() => {}}
          onDelete={async () => {}}
        />
      );

      for (const html of [desktopHtml, mobileHtml]) {
        for (const text of expectedTexts) {
          expect(html).toContain(text);
        }
        expect(html).not.toContain("undefined");
        expect(html).not.toMatch(/>\s*null\s*</i);
      }
    }
  );

  it("maps OcrExtractedFields contract keys across all applicable student templates with zero dash drops", () => {
    const idModel = buildStudentTemplateData(
      makeDoc({
        category: "id_card",
        title: "Student ID",
        extractedFields: {
          documentCategory: "id_card",
          fullName: "Aarav Verma",
          institution: "SOIT RGPV",
          rollOrRefNo: "0101CS26DEMO",
          programOrCourse: "B.Tech CSE",
          semesterOrTerm: "2022-2026",
          validThru: "2026-06-30",
          dob: "2004-01-15",
        },
      })
    );
    expect(idModel.category).toBe("id_card");
    if (idModel.category === "id_card") {
      expect(idModel.program).toBe("B.Tech CSE");
      expect(idModel.program).not.toBe("—");
    }

    const markModel = buildStudentTemplateData(
      makeDoc({
        category: "marksheet",
        title: "Sem 6 Marksheet",
        extractedFields: {
          documentCategory: "marksheet",
          fullName: "Aarav Verma",
          institution: "SOIT RGPV",
          rollOrRefNo: "0101CS26DEMO",
          programOrCourse: "B.Tech Computer Science",
          semesterOrTerm: "Semester VI",
          cgpaBandLabel: "8.0–8.4",
          resultOrStatus: "PASS",
          issueDate: "2026-05-20",
          subjectsSummary: "CS601 Algorithms (A+), CS602 DBMS (A)",
        },
      })
    );
    expect(markModel.category).toBe("marksheet");
    if (markModel.category === "marksheet") {
      expect(markModel.program).toBe("B.Tech Computer Science");
      expect(markModel.semesterOrTerm).toBe("Semester VI");
      expect(markModel.resultStatus).toBe("PASS");
      expect(markModel.subjectsSummary).toBe("CS601 Algorithms (A+), CS602 DBMS (A)");
      expect([
        markModel.program,
        markModel.semesterOrTerm,
        markModel.resultStatus,
      ]).not.toContain("—");
    }
    const desktopMarkHtml = renderToStaticMarkup(
      <DesktopCvDigitalView model={markModel} />
    );
    const mobileMarkHtml = renderToStaticMarkup(
      <MobileCvDigitalView model={markModel} />
    );
    expect(desktopMarkHtml).toContain("CS601 Algorithms (A+), CS602 DBMS (A)");
    expect(mobileMarkHtml).toContain("CS601 Algorithms (A+), CS602 DBMS (A)");

    const tcModel = buildStudentTemplateData(
      makeDoc({
        category: "transfer_certificate",
        title: "Transfer Certificate",
        extractedFields: {
          documentCategory: "transfer_certificate",
          fullName: "Riya Sharma",
          institution: "Model School",
          rollOrRefNo: "TC-99",
          programOrCourse: "Class XII Science",
          purposeOrRemarks: "Higher studies admission",
        },
      })
    );
    expect(tcModel.category).toBe("transfer_certificate");
    if (tcModel.category === "transfer_certificate") {
      expect(tcModel.lastClassOrProgram).toBe("Class XII Science");
      expect(tcModel.reasonForLeaving).toBe("Higher studies admission");
      expect([tcModel.lastClassOrProgram, tcModel.reasonForLeaving]).not.toContain("—");
    }

    const expModel = buildStudentTemplateData(
      makeDoc({
        category: "experience_certificate",
        title: "Experience Certificate",
        extractedFields: {
          documentCategory: "experience_certificate",
          fullName: "Kabir Mehta",
          institution: "Amber Flow Labs",
          roleOrDesignation: "Backend Intern",
          purposeOrRemarks: "Delivered production Cloudflare Worker APIs",
        },
      })
    );
    expect(expModel.category).toBe("experience_certificate");
    if (expModel.category === "experience_certificate") {
      expect(expModel.role).toBe("Backend Intern");
      expect(expModel.remarks).toBe("Delivered production Cloudflare Worker APIs");
      expect([expModel.role, expModel.remarks]).not.toContain("—");
    }

    const degModel = buildStudentTemplateData(
      makeDoc({
        category: "degree_certificate",
        title: "Degree Certificate",
        extractedFields: {
          documentCategory: "degree_certificate",
          fullName: "Ananya Joshi",
          institution: "RGPV Bhopal",
          programOrCourse: "Bachelor of Technology",
          department: "Computer Science",
          certificateNo: "DEG-2026-01",
        },
      })
    );
    expect(degModel.category).toBe("degree_certificate");
    if (degModel.category === "degree_certificate") {
      expect(degModel.degreeTitle).toBe("Bachelor of Technology");
      expect(degModel.degreeTitle).not.toBe("—");
    }

    const bonafideModel = buildStudentTemplateData(
      makeDoc({
        category: "bonafide_certificate",
        title: "Bonafide Certificate",
        extractedFields: {
          documentCategory: "bonafide_certificate",
          fullName: "Devansh Rao",
          institution: "SOIT Bhopal",
          programOrCourse: "B.Tech III Year",
          semesterOrTerm: "2025-2026",
          purposeOrRemarks: "Education loan verification",
        },
      })
    );
    expect(bonafideModel.category).toBe("bonafide_certificate");
    if (bonafideModel.category === "bonafide_certificate") {
      expect(bonafideModel.courseYear).toBe("B.Tech III Year");
      expect(bonafideModel.academicSession).toBe("2025-2026");
      expect(bonafideModel.purpose).toBe("Education loan verification");
      expect([
        bonafideModel.courseYear,
        bonafideModel.academicSession,
        bonafideModel.purpose,
      ]).not.toContain("—");
    }

    const feeModel = buildStudentTemplateData(
      makeDoc({
        category: "fee_scholarship",
        title: "Fee Receipt",
        extractedFields: {
          documentCategory: "fee_scholarship",
          fullName: "Sahil Tiwari",
          institution: "SOIT RGPV",
          semesterOrTerm: "Semester VI 2026",
          amount: "INR 32,000",
          resultOrStatus: "Paid",
        },
      })
    );
    expect(feeModel.category).toBe("fee_scholarship");
    if (feeModel.category === "fee_scholarship") {
      expect(feeModel.term).toBe("Semester VI 2026");
      expect(feeModel.status).toBe("Paid");
      expect([feeModel.term, feeModel.status]).not.toContain("—");
    }
  });

  it("falls back cleanly with placeholder dashes when extracted fields are missing", () => {
    const emptyDoc = makeDoc({
      category: "other",
      title: "Unparsed Upload",
      fileName: "scan.jpg",
      extractedFields: {},
      claims: [],
      sdJwt: null,
    });

    const model = buildStudentTemplateData(emptyDoc);
    expect(model.category).toBe("general");
    expect(model.hasExtractedData).toBe(false);

    const html = renderToStaticMarkup(
      <DesktopDocumentPage
        doc={emptyDoc}
        ownerId="owner-test"
        initialMode="cv-digital"
        onBack={() => {}}
        onDelete={async () => {}}
      />
    );
    expect(html).not.toContain("undefined");
    expect(html).not.toMatch(/>\s*null\s*</i);
  });
});

describe("Minimal Sidebar, Outside-Sidebar Actions & Original vs CV-Digital Modes", () => {
  it("renders minimal sidebar with only Original, CV-Digital, and owner footer on Desktop and Mobile", () => {
    const doc = makeDoc({
      trustTier: "tier2_signed",
      extractedFields: {
        fullName: "Deepak Singh Patel",
        institution: "SOIT, RGPV Bhopal",
      },
    });

    for (const html of [
      renderToStaticMarkup(
        <DesktopDocumentPage
          doc={doc}
          ownerId="owner-test"
          initialMode="original"
          onBack={() => {}}
          onDelete={async () => {}}
        />
      ),
      renderToStaticMarkup(
        <MobileDocumentPage
          doc={doc}
          ownerId="owner-test"
          initialMode="original"
          onBack={() => {}}
          onDelete={async () => {}}
        />
      ),
    ]) {
      const aside = extractAsideHtml(html);
      expect(aside).toContain("Original");
      expect(aside).toContain("CV-Digital");
      expect(aside).toContain("Self uploaded and verified by owner");

      for (const forbidden of FORBIDDEN_SIDEBAR_METADATA) {
        expect(aside).not.toContain(forbidden);
      }

      const outsideAside = stripAsideHtml(html);
      expect(outsideAside).toContain("Back");
      expect(outsideAside).toContain("Share");
      expect(outsideAside).toContain("Delete");
    }
  });

  it("switches rendered content between initialMode='original' and initialMode='cv-digital'", () => {
    const doc = makeDoc({
      title: "Campus ID Card",
      category: "student_id",
      format: "image",
      previewUrl: "data:image/png;base64,iVBORw0KGgo=",
      extractedFields: {
        fullName: "Tanya Roy",
        rollOrRefNo: "0101CS26DEMO",
        institution: "SOIT, RGPV Bhopal",
      },
    });

    const originalHtml = renderToStaticMarkup(
      <DesktopDocumentPage
        doc={doc}
        ownerId="owner-test"
        initialMode="original"
        onBack={() => {}}
        onDelete={async () => {}}
      />
    );
    expect(originalHtml).toContain("<img");
    expect(originalHtml).toContain("data:image/png;base64,iVBORw0KGgo=");

    const cvDigitalHtml = renderToStaticMarkup(
      <DesktopDocumentPage
        doc={doc}
        ownerId="owner-test"
        initialMode="cv-digital"
        onBack={() => {}}
        onDelete={async () => {}}
      />
    );
    expect(cvDigitalHtml).toContain("Tanya Roy");
    expect(cvDigitalHtml).toContain("0101CS26DEMO");
  });

  it("renders honest unavailable-preview state for legacy un-decryptable documents in Original mode", () => {
    const legacyDoc = makeDoc({
      title: "Legacy Upload",
      format: "other",
      previewUrl: undefined,
      textContent: undefined,
      sdJwt: null,
      payloadDecryptable: false,
    });

    const html = renderToStaticMarkup(
      <DesktopDocumentPage
        doc={legacyDoc}
        ownerId="owner-test"
        initialMode="original"
        onBack={() => {}}
        onDelete={async () => {}}
      />
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain("undefined");
  });
});
