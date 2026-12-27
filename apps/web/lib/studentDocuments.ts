import type { VaultDocument } from "@/types/vault";

export type StudentDocCategory =
  | "id_card"
  | "marksheet"
  | "transfer_certificate"
  | "experience_certificate"
  | "degree_certificate"
  | "bonafide_certificate"
  | "admit_card"
  | "fee_scholarship"
  | "achievement_certificate"
  | "general";

export const STUDENT_DOC_CATEGORIES: readonly StudentDocCategory[] = [
  "id_card",
  "marksheet",
  "transfer_certificate",
  "experience_certificate",
  "degree_certificate",
  "bonafide_certificate",
  "admit_card",
  "fee_scholarship",
  "achievement_certificate",
  "general",
] as const;

export const STUDENT_CATEGORY_LABELS: Record<StudentDocCategory, string> = {
  id_card: "Student ID Card",
  marksheet: "Marksheet / Transcript",
  transfer_certificate: "Transfer Certificate (TC)",
  experience_certificate: "Experience / Internship Letter",
  degree_certificate: "Degree / Provisional Certificate",
  bonafide_certificate: "Bonafide Certificate",
  admit_card: "Admit Card / Hall Ticket",
  fee_scholarship: "Fee Receipt / Scholarship",
  achievement_certificate: "Achievement / Course Certificate",
  general: "General Document",
};

export interface CategorizeInput {
  docType?: string | null;
  title?: string | null;
  fileName?: string | null;
  textContent?: string | null;
  extractedFields?: Record<string, unknown> | null;
}

export interface MarksheetSubjectRow {
  code?: string;
  name: string;
  marksOrGrade: string;
  credits?: string;
  status?: string;
}

export interface StudentTemplateBase {
  category: StudentDocCategory;
  templateLabel: string;
  hasExtractedData: boolean;
  documentTitle: string;
}

export interface IdCardTemplateData extends StudentTemplateBase {
  category: "id_card";
  studentName: string;
  rollNumber: string;
  institution: string;
  program: string;
  academicYear: string;
  validThru: string;
  dob: string;
  bloodGroup: string;
  status: string;
}

export interface MarksheetTemplateData extends StudentTemplateBase {
  category: "marksheet";
  studentName: string;
  rollNumber: string;
  institution: string;
  program: string;
  semesterOrTerm: string;
  scoreOrCgpa: string;
  resultStatus: string;
  issueDate: string;
  subjects: MarksheetSubjectRow[];
  subjectsSummary: string | null;
}

export interface TransferCertificateTemplateData extends StudentTemplateBase {
  category: "transfer_certificate";
  studentName: string;
  guardianName: string;
  rollOrAdmissionNo: string;
  institution: string;
  tcNumber: string;
  dob: string;
  lastClassOrProgram: string;
  admissionDate: string;
  leavingDate: string;
  conduct: string;
  reasonForLeaving: string;
}

export interface ExperienceCertificateTemplateData extends StudentTemplateBase {
  category: "experience_certificate";
  candidateName: string;
  organization: string;
  role: string;
  department: string;
  duration: string;
  startDate: string;
  endDate: string;
  signatory: string;
  referenceNo: string;
  remarks: string;
}

export interface DegreeCertificateTemplateData extends StudentTemplateBase {
  category: "degree_certificate";
  recipientName: string;
  university: string;
  degreeTitle: string;
  branch: string;
  enrollmentNo: string;
  divisionOrCgpa: string;
  conferralDate: string;
  certificateNo: string;
}

export interface BonafideCertificateTemplateData extends StudentTemplateBase {
  category: "bonafide_certificate";
  studentName: string;
  institution: string;
  enrollmentNo: string;
  courseYear: string;
  academicSession: string;
  purpose: string;
  issueDate: string;
  refNo: string;
}

export interface AdmitCardTemplateData extends StudentTemplateBase {
  category: "admit_card";
  candidateName: string;
  examName: string;
  rollOrAppNo: string;
  authority: string;
  examDate: string;
  examCenter: string;
  reportingTime: string;
}

export interface FeeScholarshipTemplateData extends StudentTemplateBase {
  category: "fee_scholarship";
  studentName: string;
  institutionOrSponsor: string;
  receiptOrAwardNo: string;
  term: string;
  amount: string;
  paymentOrGrantDate: string;
  status: string;
}

export interface AchievementCertificateTemplateData extends StudentTemplateBase {
  category: "achievement_certificate";
  recipientName: string;
  title: string;
  issuer: string;
  credentialId: string;
  issueDate: string;
  gradeOrOutcome: string;
}

export interface GeneralEntry {
  key: string;
  label: string;
  value: string;
}

export interface GeneralTemplateData extends StudentTemplateBase {
  category: "general";
  title: string;
  summaryEntries: GeneralEntry[];
}

export type StudentTemplateModel =
  | IdCardTemplateData
  | MarksheetTemplateData
  | TransferCertificateTemplateData
  | ExperienceCertificateTemplateData
  | DegreeCertificateTemplateData
  | BonafideCertificateTemplateData
  | AdmitCardTemplateData
  | FeeScholarshipTemplateData
  | AchievementCertificateTemplateData
  | GeneralTemplateData;

const CANONICAL_SET = new Set<string>(STUDENT_DOC_CATEGORIES);

const LEGACY_TYPE_MAP: Record<string, StudentDocCategory> = {
  student_id: "id_card",
  identity_card: "id_card",
  identity: "id_card",
  idcard: "id_card",
  academic_credential: "marksheet",
  academic: "marksheet",
  transcript: "marksheet",
  mark_sheet: "marksheet",
  tc: "transfer_certificate",
  transfer: "transfer_certificate",
  leaving_certificate: "transfer_certificate",
  migration_certificate: "transfer_certificate",
  experience: "experience_certificate",
  experience_letter: "experience_certificate",
  internship: "experience_certificate",
  internship_certificate: "experience_certificate",
  internship_letter: "experience_certificate",
  degree: "degree_certificate",
  provisional_certificate: "degree_certificate",
  provisional: "degree_certificate",
  bonafide: "bonafide_certificate",
  enrollment_certificate: "bonafide_certificate",
  admit: "admit_card",
  hall_ticket: "admit_card",
  fee_receipt: "fee_scholarship",
  scholarship: "fee_scholarship",
  scholarship_letter: "fee_scholarship",
  achievement: "achievement_certificate",
  course_certificate: "achievement_certificate",
  hackathon: "achievement_certificate",
  workshop: "achievement_certificate",
};

function normalizeKeyToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function mapExplicitCategory(raw?: unknown): StudentDocCategory | null {
  if (typeof raw !== "string") return null;
  const token = normalizeKeyToken(raw);
  if (!token || token === "other" || token === "general" || token === "document") {
    return null;
  }
  if (CANONICAL_SET.has(token)) {
    return token as StudentDocCategory;
  }
  if (token in LEGACY_TYPE_MAP) {
    return LEGACY_TYPE_MAP[token];
  }
  return null;
}

const KEYWORD_RULES: Array<{
  category: Exclude<StudentDocCategory, "general">;
  patterns: Array<{ re: RegExp; weight: number }>;
}> = [
  {
    category: "transfer_certificate",
    patterns: [
      { re: /\btransfer\s+certificate\b/i, weight: 10 },
      { re: /\bschool\s+leaving\b/i, weight: 9 },
      { re: /\bcollege\s+leaving\b/i, weight: 9 },
      { re: /\bleaving\s+certificate\b/i, weight: 9 },
      { re: /\bmigration\s+certificate\b/i, weight: 9 },
      { re: /\bt\.?\s*c\.?\b/i, weight: 6 },
      { re: /\breason\s+for\s+leaving\b/i, weight: 5 },
    ],
  },
  {
    category: "experience_certificate",
    patterns: [
      { re: /\bexperience\s+(?:certificate|letter)\b/i, weight: 10 },
      { re: /\binternship\s+(?:certificate|letter)\b/i, weight: 10 },
      { re: /\brelieving\s+(?:certificate|letter)\b/i, weight: 9 },
      { re: /\bemployment\s+(?:certificate|letter)\b/i, weight: 9 },
      { re: /\bwork\s+experience\b/i, weight: 8 },
      { re: /\bintern\b|\binternship\b/i, weight: 5 },
    ],
  },
  {
    category: "degree_certificate",
    patterns: [
      { re: /\bdegree\s+certificate\b/i, weight: 10 },
      { re: /\bprovisional\s+(?:degree|certificate)\b/i, weight: 10 },
      { re: /\bconvocation\b/i, weight: 8 },
      { re: /\bconferred\s+the\s+degree\b/i, weight: 9 },
      { re: /\bbachelor\s+of\b|\bmaster\s+of\b/i, weight: 6 },
    ],
  },
  {
    category: "bonafide_certificate",
    patterns: [
      { re: /\bbona\s*fide\b/i, weight: 10 },
      { re: /\benrollment\s+certificate\b/i, weight: 9 },
      { re: /\bstudent\s+status\s+certificate\b/i, weight: 8 },
      { re: /\bbonafide\s+student\b/i, weight: 8 },
    ],
  },
  {
    category: "admit_card",
    patterns: [
      { re: /\badmit\s+card\b/i, weight: 10 },
      { re: /\bhall\s+ticket\b/i, weight: 10 },
      { re: /\bexam(?:ination)?\s+cent(?:er|re)\b/i, weight: 6 },
      { re: /\breporting\s+time\b/i, weight: 5 },
    ],
  },
  {
    category: "fee_scholarship",
    patterns: [
      { re: /\bfee\s+receipt\b/i, weight: 10 },
      { re: /\btuition\s+(?:fee|receipt)\b/i, weight: 9 },
      { re: /\bfee\s+payment\b/i, weight: 8 },
      { re: /\bscholarship\b/i, weight: 9 },
      { re: /\bfee\s+challan\b|\bchallan\b/i, weight: 7 },
      { re: /\bstipend\b/i, weight: 6 },
    ],
  },
  {
    category: "marksheet",
    patterns: [
      { re: /\bmark\s*sheet\b/i, weight: 10 },
      { re: /\bgrade\s*(?:card|sheet)\b/i, weight: 9 },
      { re: /\bacademic\s+transcript\b|\btranscript\b/i, weight: 9 },
      { re: /\bcgpa\b|\bsgpa\b/i, weight: 6 },
      { re: /\bsemester\b/i, weight: 4 },
      { re: /\bmarks\s+obtained\b/i, weight: 6 },
    ],
  },
  {
    category: "id_card",
    patterns: [
      { re: /\bstudent\s+id(?:\s+card)?\b/i, weight: 10 },
      { re: /\bidentity\s+card\b|\bid\s+card\b/i, weight: 9 },
      { re: /\bcampus\s+id\b|\blibrary\s+card\b/i, weight: 8 },
      { re: /\bvalid\s+(?:thru|upto|until)\b/i, weight: 5 },
    ],
  },
  {
    category: "achievement_certificate",
    patterns: [
      { re: /\bhackathon\b/i, weight: 8 },
      { re: /\bworkshop\b/i, weight: 7 },
      { re: /\bcourse\s+certificate\b|\bcompletion\s+certificate\b/i, weight: 9 },
      { re: /\bcertificate\s+of\s+(?:achievement|merit|completion|participation|appreciation)\b/i, weight: 9 },
      { re: /\bachievement\b|\bmerit\b/i, weight: 6 },
      { re: /\bcertificate\b/i, weight: 3 },
    ],
  },
];

export function categorizeStudentDocument(input: CategorizeInput): StudentDocCategory {
  const explicitFromFields =
    mapExplicitCategory(input.extractedFields?.documentCategory) ??
    mapExplicitCategory(input.extractedFields?.documentType) ??
    mapExplicitCategory(input.extractedFields?.category);
  if (explicitFromFields) return explicitFromFields;

  const explicitDocType = mapExplicitCategory(input.docType);
  if (explicitDocType) return explicitDocType;

  const titleText = (input.title ?? "").replace(/[_-]+/g, " ").trim();
  const fileNameText = (input.fileName ?? "").replace(/[_-]+/g, " ").trim();
  const fieldsText = input.extractedFields
    ? Object.entries(input.extractedFields)
        .filter(([, v]) => typeof v === "string" || typeof v === "number")
        .map(
          ([k, v]) =>
            `${k.replace(/([a-z0-9])([A-Z])/g, "$1 $2")} ${String(v)}`
        )
        .join(" ")
        .replace(/[_-]+/g, " ")
        .trim()
    : "";
  const bodyText = (input.textContent ?? "")
    .slice(0, 2000)
    .replace(/[_-]+/g, " ")
    .trim();

  const weightedSources: Array<{ text: string; multiplier: number }> = [
    { text: titleText, multiplier: 4 },
    { text: fileNameText, multiplier: 2 },
    { text: fieldsText, multiplier: 2 },
    { text: bodyText, multiplier: 1 },
  ];

  if (weightedSources.some((s) => s.text.length > 0)) {
    let bestCategory: StudentDocCategory = "general";
    let bestScore = 0;

    for (const rule of KEYWORD_RULES) {
      let score = 0;
      for (const source of weightedSources) {
        if (!source.text) continue;
        let sourceScore = 0;
        for (const { re, weight } of rule.patterns) {
          if (re.test(source.text)) {
            sourceScore += weight;
          }
        }
        score += sourceScore * source.multiplier;
      }
      if (score > bestScore) {
        bestScore = score;
        bestCategory = rule.category;
      }
    }

    if (bestScore > 0) return bestCategory;
  }

  // Fallback for legacy generic "certificate" docType when no specific wording matched
  if (typeof input.docType === "string" && normalizeKeyToken(input.docType) === "certificate") {
    return "achievement_certificate";
  }

  return "general";
}

function decodeBase64UrlToUtf8(b64u: string): string | null {
  try {
    const padded = b64u.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (padded.length % 4)) % 4;
    const base64 = padded + "=".repeat(padLen);
    if (typeof atob === "function") {
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    return Buffer.from(base64, "base64").toString("utf8");
  } catch {
    return null;
  }
}

export function formatCgpaBand(
  minScaled?: unknown,
  maxScaled?: unknown
): string | null {
  const minNum =
    typeof minScaled === "number"
      ? minScaled
      : typeof minScaled === "string" && minScaled.trim() !== ""
        ? Number(minScaled)
        : NaN;
  const maxNum =
    typeof maxScaled === "number"
      ? maxScaled
      : typeof maxScaled === "string" && maxScaled.trim() !== ""
        ? Number(maxScaled)
        : NaN;

  if (Number.isFinite(minNum) && Number.isFinite(maxNum)) {
    const minStr = (minNum / 10).toFixed(1);
    const maxStr = (maxNum / 10).toFixed(1);
    return minStr === maxStr ? minStr : `${minStr}–${maxStr}`;
  }
  if (Number.isFinite(minNum)) {
    return `${(minNum / 10).toFixed(1)}+`;
  }
  return null;
}

export function decodeSdJwtDisclosures(
  sdJwt?: string | null
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!sdJwt || typeof sdJwt !== "string") return result;

  const segments = sdJwt.split("~");
  const jwtPart = segments[0];
  const jwtSegments = jwtPart.split(".");
  if (jwtSegments.length >= 2) {
    const payloadJson = decodeBase64UrlToUtf8(jwtSegments[1]);
    if (payloadJson) {
      try {
        const payload = JSON.parse(payloadJson) as Record<string, unknown>;
        if (typeof payload.iss === "string" && payload.iss.trim()) {
          result.issuer = payload.iss.trim();
        }
      } catch {
        // ignore malformed jwt payload
      }
    }
  }

  let cgpaMin: unknown;
  let cgpaMax: unknown;

  for (let i = 1; i < segments.length; i += 1) {
    const seg = segments[i]?.trim();
    if (!seg) continue;
    const decoded = decodeBase64UrlToUtf8(seg);
    if (!decoded) continue;
    try {
      const arr = JSON.parse(decoded) as unknown;
      if (!Array.isArray(arr) || arr.length < 3) continue;
      const claimName = String(arr[1] ?? "").trim();
      const claimVal = arr[2];
      if (!claimName) continue;

      if (claimName === "cgpaMinScaled") {
        cgpaMin = claimVal;
        continue;
      }
      if (claimName === "cgpaMaxScaled") {
        cgpaMax = claimVal;
        continue;
      }

      if (claimVal !== null && claimVal !== undefined) {
        const strVal =
          typeof claimVal === "object"
            ? JSON.stringify(claimVal)
            : String(claimVal).trim();
        if (strVal && strVal !== "null" && strVal !== "undefined") {
          result[claimName] = strVal;
        }
      }
    } catch {
      // ignore non-JSON disclosures
    }
  }

  const band = formatCgpaBand(cgpaMin, cgpaMax);
  if (band && !result.cgpaBand) {
    result.cgpaBand = band;
  }

  return result;
}

const SYNTHETIC_KEYS = new Set([
  "docid",
  "encryption",
  "filename",
  "documentcategory",
  "documenttype",
]);

const TECHNICAL_JSON_KEYS = new Set([
  "_sd",
  "_sd_alg",
  "ciphertext",
  "ciphertext_b64",
  "nonce_b64",
  "aad",
  "wrapped_key_b64",
  "scanbase64",
  "qrstripped",
]);

function cleanValue(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "object") return null;
  const s = String(val).trim();
  if (!s || s === "null" || s === "undefined") return null;
  return s;
}

function humanizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export interface NormalizedFieldBundle {
  fields: Record<string, string>;
  lowerLookup: Record<string, string>;
  subjects: MarksheetSubjectRow[];
  hasExtractedData: boolean;
}

function parseSubjectsValue(raw: unknown): MarksheetSubjectRow[] {
  let candidate = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("[")) return [];
    try {
      candidate = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(candidate)) return [];
  const rows: MarksheetSubjectRow[] = [];
  for (const item of candidate) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const name =
      cleanValue(obj.name) ??
      cleanValue(obj.subject) ??
      cleanValue(obj.subjectName) ??
      cleanValue(obj.title);
    if (!name) continue;
    const marksOrGrade =
      cleanValue(obj.marksOrGrade) ??
      cleanValue(obj.grade) ??
      cleanValue(obj.marks) ??
      cleanValue(obj.score) ??
      "—";
    rows.push({
      name,
      marksOrGrade,
      code: cleanValue(obj.code) ?? cleanValue(obj.subjectCode) ?? undefined,
      credits: cleanValue(obj.credits) ?? undefined,
      status: cleanValue(obj.status) ?? cleanValue(obj.result) ?? undefined,
    });
  }
  return rows;
}

export function normalizeExtractedFields(
  doc: Partial<VaultDocument>
): NormalizedFieldBundle {
  const fields: Record<string, string> = {};
  const lowerLookup: Record<string, string> = {};
  let subjects: MarksheetSubjectRow[] = [];
  let hasMeaningful = false;

  const addEntry = (key: string, val: unknown, fromSyntheticCheck = false) => {
    const cleanedKey = key.trim();
    if (!cleanedKey) return;
    const lower = cleanedKey.toLowerCase().replace(/[\s_-]+/g, "");
    if (TECHNICAL_JSON_KEYS.has(lower)) return;
    if (lower === "subjects") {
      const parsedSubjects = parseSubjectsValue(val);
      if (parsedSubjects.length > 0) {
        subjects = parsedSubjects;
        hasMeaningful = true;
      }
      return;
    }
    const cleaned = cleanValue(val);
    if (!cleaned) return;
    fields[cleanedKey] = cleaned;
    lowerLookup[lower] = cleaned;
    if (!fromSyntheticCheck || !SYNTHETIC_KEYS.has(lower)) {
      hasMeaningful = true;
    }
  };

  // 1. JSON textContent (if structured credential JSON)
  if (typeof doc.textContent === "string" && doc.textContent.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(doc.textContent) as Record<string, unknown>;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const band = formatCgpaBand(parsed.cgpaMinScaled, parsed.cgpaMaxScaled);
        if (band) addEntry("cgpaBand", band);
        for (const [k, v] of Object.entries(parsed)) {
          if (k === "cgpaMinScaled" || k === "cgpaMaxScaled") continue;
          if (k === "claims" && Array.isArray(v)) continue;
          addEntry(k, v);
        }
      }
    } catch {
      // plain text, ignore JSON parse
    }
  }

  // 2. SD-JWT disclosures
  const sdFields = decodeSdJwtDisclosures(doc.sdJwt);
  for (const [k, v] of Object.entries(sdFields)) {
    addEntry(k, v);
  }

  // 3. VaultDocument.claims
  if (Array.isArray(doc.claims)) {
    for (const claim of doc.claims) {
      if (!claim?.key) continue;
      addEntry(claim.key, claim.value, true);
    }
  }

  // 4. Explicit extractedFields (highest priority)
  if (doc.extractedFields && typeof doc.extractedFields === "object") {
    const band = formatCgpaBand(
      (doc.extractedFields as Record<string, unknown>).cgpaMinScaled,
      (doc.extractedFields as Record<string, unknown>).cgpaMaxScaled
    );
    if (band) addEntry("cgpaBand", band);
    for (const [k, v] of Object.entries(doc.extractedFields)) {
      if (k === "cgpaMinScaled" || k === "cgpaMaxScaled") continue;
      addEntry(k, v);
    }
  }

  return { fields, lowerLookup, subjects, hasExtractedData: hasMeaningful };
}

function pickField(
  lookup: Record<string, string>,
  aliases: string[],
  fallback = "—"
): string {
  for (const alias of aliases) {
    const norm = alias.toLowerCase().replace(/[\s_-]+/g, "");
    const val = lookup[norm];
    if (val && val.trim()) return val.trim();
  }
  return fallback;
}

export function buildStudentTemplateData(
  doc: Partial<VaultDocument>
): StudentTemplateModel {
  const { fields, lowerLookup, subjects, hasExtractedData } =
    normalizeExtractedFields(doc);

  const category = categorizeStudentDocument({
    docType: doc.category,
    title: doc.title,
    fileName: doc.fileName,
    textContent: doc.textContent,
    extractedFields: doc.extractedFields ?? fields,
  });

  const documentTitle = cleanValue(doc.title) ?? "Document";
  const templateLabel = STUDENT_CATEGORY_LABELS[category];

  const commonNameAliases = [
    "studentName",
    "fullName",
    "recipientName",
    "candidateName",
    "name",
  ];
  const commonInstitutionAliases = [
    "institution",
    "university",
    "college",
    "school",
    "organization",
    "issuer",
    "authority",
  ];
  const commonRollAliases = [
    "rollNumber",
    "rollOrRefNo",
    "rollNo",
    "enrollmentNo",
    "registrationNo",
    "admissionNo",
    "studentId",
    "idNumber",
  ];

  switch (category) {
    case "id_card":
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        studentName: pickField(lowerLookup, commonNameAliases),
        rollNumber: pickField(lowerLookup, commonRollAliases),
        institution: pickField(lowerLookup, commonInstitutionAliases),
        program: pickField(lowerLookup, [
          "programOrCourse",
          "program",
          "course",
          "department",
          "branch",
          "class",
        ]),
        academicYear: pickField(lowerLookup, [
          "academicYear",
          "batch",
          "session",
          "year",
        ]),
        validThru: pickField(lowerLookup, [
          "validThru",
          "validUpto",
          "validUntil",
          "expiryDate",
        ]),
        dob: pickField(lowerLookup, ["dob", "dateOfBirth"]),
        bloodGroup: pickField(lowerLookup, ["bloodGroup"]),
        status: pickField(lowerLookup, ["status", "cardStatus"], "Active"),
      };

    case "marksheet": {
      const subjectsSummaryRaw = pickField(
        lowerLookup,
        ["subjectsSummary", "subjects_summary", "courseSummary"],
        ""
      );
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        studentName: pickField(lowerLookup, commonNameAliases),
        rollNumber: pickField(lowerLookup, commonRollAliases),
        institution: pickField(lowerLookup, commonInstitutionAliases),
        program: pickField(lowerLookup, [
          "programOrCourse",
          "program",
          "course",
          "degree",
          "department",
          "branch",
        ]),
        semesterOrTerm: pickField(lowerLookup, [
          "semesterOrTerm",
          "semester",
          "term",
          "year",
          "examSession",
        ]),
        scoreOrCgpa: pickField(lowerLookup, [
          "scoreOrCgpa",
          "cgpaBand",
          "cgpaBandLabel",
          "cgpa",
          "sgpa",
          "percentage",
          "marks",
          "grade",
        ]),
        resultStatus: pickField(lowerLookup, [
          "resultStatus",
          "resultOrStatus",
          "result",
          "status",
          "division",
        ]),
        issueDate: pickField(lowerLookup, ["issueDate", "date", "declaredOn"]),
        subjects,
        subjectsSummary: subjectsSummaryRaw || null,
      };
    }

    case "transfer_certificate":
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        studentName: pickField(lowerLookup, commonNameAliases),
        guardianName: pickField(lowerLookup, [
          "guardianName",
          "fatherName",
          "motherName",
          "parentName",
        ]),
        rollOrAdmissionNo: pickField(lowerLookup, [
          "rollOrAdmissionNo",
          "admissionNo",
          "enrollmentNo",
          "rollNumber",
          "rollOrRefNo",
        ]),
        institution: pickField(lowerLookup, commonInstitutionAliases),
        tcNumber: pickField(lowerLookup, [
          "tcNumber",
          "certificateNo",
          "serialNo",
          "refNo",
          "rollOrRefNo",
        ]),
        dob: pickField(lowerLookup, ["dob", "dateOfBirth"]),
        lastClassOrProgram: pickField(lowerLookup, [
          "lastClassOrProgram",
          "lastClass",
          "programOrCourse",
          "program",
          "course",
          "class",
          "department",
        ]),
        admissionDate: pickField(lowerLookup, ["admissionDate", "dateOfAdmission"]),
        leavingDate: pickField(lowerLookup, [
          "leavingDate",
          "dateOfLeaving",
          "issueDate",
          "date",
        ]),
        conduct: pickField(lowerLookup, ["conduct", "character"]),
        reasonForLeaving: pickField(lowerLookup, [
          "reasonForLeaving",
          "reason",
          "purposeOrRemarks",
          "remarks",
        ]),
      };

    case "experience_certificate":
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        candidateName: pickField(lowerLookup, commonNameAliases),
        organization: pickField(lowerLookup, [
          "organization",
          "company",
          "employer",
          "institution",
          "issuer",
        ]),
        role: pickField(lowerLookup, [
          "roleOrDesignation",
          "role",
          "designation",
          "position",
          "jobTitle",
        ]),
        department: pickField(lowerLookup, ["department", "team", "division"]),
        duration: pickField(lowerLookup, ["duration", "tenure", "period"]),
        startDate: pickField(lowerLookup, ["startDate", "fromDate", "joinedOn"]),
        endDate: pickField(lowerLookup, ["endDate", "toDate", "relievedOn"]),
        signatory: pickField(lowerLookup, [
          "signatory",
          "authorizedSignatory",
          "manager",
          "hrName",
        ]),
        referenceNo: pickField(lowerLookup, [
          "referenceNo",
          "refNo",
          "certificateNo",
          "rollOrRefNo",
        ]),
        remarks: pickField(lowerLookup, [
          "remarks",
          "purposeOrRemarks",
          "performance",
          "summary",
        ]),
      };

    case "degree_certificate":
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        recipientName: pickField(lowerLookup, commonNameAliases),
        university: pickField(lowerLookup, commonInstitutionAliases),
        degreeTitle: pickField(lowerLookup, [
          "degreeTitle",
          "degree",
          "programOrCourse",
          "program",
          "course",
          "qualification",
        ]),
        branch: pickField(lowerLookup, [
          "branch",
          "specialization",
          "department",
          "major",
        ]),
        enrollmentNo: pickField(lowerLookup, commonRollAliases),
        divisionOrCgpa: pickField(lowerLookup, [
          "divisionOrCgpa",
          "division",
          "cgpaBand",
          "cgpa",
          "class",
          "honours",
        ]),
        conferralDate: pickField(lowerLookup, [
          "conferralDate",
          "convocationDate",
          "issueDate",
          "date",
        ]),
        certificateNo: pickField(lowerLookup, [
          "certificateNo",
          "serialNo",
          "refNo",
          "rollOrRefNo",
        ]),
      };

    case "bonafide_certificate":
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        studentName: pickField(lowerLookup, commonNameAliases),
        institution: pickField(lowerLookup, commonInstitutionAliases),
        enrollmentNo: pickField(lowerLookup, commonRollAliases),
        courseYear: pickField(lowerLookup, [
          "courseYear",
          "programOrCourse",
          "program",
          "course",
          "semesterOrTerm",
          "semester",
          "year",
        ]),
        academicSession: pickField(lowerLookup, [
          "academicSession",
          "academicYear",
          "session",
          "semesterOrTerm",
        ]),
        purpose: pickField(lowerLookup, [
          "purpose",
          "purposeOrRemarks",
          "remarks",
        ]),
        issueDate: pickField(lowerLookup, ["issueDate", "date"]),
        refNo: pickField(lowerLookup, [
          "refNo",
          "referenceNo",
          "certificateNo",
          "rollOrRefNo",
        ]),
      };

    case "admit_card":
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        candidateName: pickField(lowerLookup, commonNameAliases),
        examName: pickField(lowerLookup, [
          "examName",
          "examination",
          "testName",
          "documentTitle",
        ]),
        rollOrAppNo: pickField(lowerLookup, [
          "rollOrAppNo",
          "applicationNo",
          "rollNumber",
          "rollOrRefNo",
          "seatNo",
        ]),
        authority: pickField(lowerLookup, [
          "authority",
          "board",
          "institution",
          "university",
          "issuer",
        ]),
        examDate: pickField(lowerLookup, ["examDate", "date", "schedule"]),
        examCenter: pickField(lowerLookup, [
          "examCenter",
          "examCentre",
          "center",
          "venue",
        ]),
        reportingTime: pickField(lowerLookup, [
          "reportingTime",
          "time",
          "shift",
        ]),
      };

    case "fee_scholarship":
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        studentName: pickField(lowerLookup, commonNameAliases),
        institutionOrSponsor: pickField(lowerLookup, [
          "institutionOrSponsor",
          "sponsor",
          "institution",
          "organization",
          "issuer",
        ]),
        receiptOrAwardNo: pickField(lowerLookup, [
          "receiptOrAwardNo",
          "receiptNo",
          "awardNo",
          "challanNo",
          "refNo",
          "rollOrRefNo",
        ]),
        term: pickField(lowerLookup, [
          "term",
          "semesterOrTerm",
          "semester",
          "academicYear",
          "session",
        ]),
        amount: pickField(lowerLookup, [
          "amount",
          "feeAmount",
          "scholarshipAmount",
          "total",
        ]),
        paymentOrGrantDate: pickField(lowerLookup, [
          "paymentOrGrantDate",
          "paymentDate",
          "issueDate",
          "date",
        ]),
        status: pickField(
          lowerLookup,
          ["status", "resultOrStatus", "paymentStatus"],
          "Recorded"
        ),
      };

    case "achievement_certificate":
      return {
        category,
        templateLabel,
        hasExtractedData,
        documentTitle,
        recipientName: pickField(lowerLookup, commonNameAliases),
        title: pickField(
          lowerLookup,
          ["achievementTitle", "courseName", "eventName", "documentTitle"],
          documentTitle
        ),
        issuer: pickField(lowerLookup, commonInstitutionAliases),
        credentialId: pickField(lowerLookup, [
          "credentialId",
          "certificateNo",
          "refNo",
          "rollOrRefNo",
        ]),
        issueDate: pickField(lowerLookup, ["issueDate", "date", "completedOn"]),
        gradeOrOutcome: pickField(lowerLookup, [
          "gradeOrOutcome",
          "outcome",
          "rank",
          "grade",
          "score",
        ]),
      };

    case "general":
    default: {
      const summaryEntries: GeneralEntry[] = Object.entries(fields)
        .filter(([k]) => !SYNTHETIC_KEYS.has(k.toLowerCase().replace(/[\s_-]+/g, "")))
        .map(([k, v]) => ({
          key: k,
          label: humanizeKey(k),
          value: v,
        }));

      return {
        category: "general",
        templateLabel,
        hasExtractedData,
        documentTitle,
        title: documentTitle,
        summaryEntries,
      };
    }
  }
}
