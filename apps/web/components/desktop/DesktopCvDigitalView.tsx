"use client";

import type { StudentTemplateModel } from "@/lib/studentDocuments";

interface DesktopCvDigitalViewProps {
  model: StudentTemplateModel;
}

function FieldCell({
  label,
  value,
  mono = false,
  colSpan = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  colSpan?: boolean;
}) {
  return (
    <div className={colSpan ? "col-span-2" : undefined}>
      <dt className="text-[11px] font-medium text-[#475569]">{label}</dt>
      <dd
        className={`mt-1 text-sm font-medium text-[#0F172A] break-words ${
          mono ? "font-mono tabular-nums text-[13px]" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function TemplateHeader({
  categoryLabel,
  title,
  subtitle,
  rightLabel,
  rightValue,
}: {
  categoryLabel: string;
  title: string;
  subtitle?: string;
  rightLabel?: string;
  rightValue?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-[#E2E8F0] pb-5">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#0F766E]">{categoryLabel}</p>
        <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[#0F172A] break-words">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-sm text-[#475569] break-words">{subtitle}</p>
        )}
      </div>
      {rightLabel && rightValue && (
        <div className="shrink-0 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-right">
          <p className="text-[11px] font-medium text-[#475569]">{rightLabel}</p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
            {rightValue}
          </p>
        </div>
      )}
    </div>
  );
}

export function DesktopCvDigitalView({ model }: DesktopCvDigitalViewProps) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <section
        data-template={model.category}
        aria-label={`CV-Digital ${model.templateLabel}`}
        className="rounded-xl border border-[#E2E8F0] bg-white p-8 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
      >
        {!model.hasExtractedData && model.category !== "general" && (
          <p className="mb-5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#475569]">
            No extracted fields stored for this file yet.
          </p>
        )}

        {model.category === "id_card" && (
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-6 rounded-xl bg-[#0F172A] p-6 text-white">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300">
                  {model.templateLabel}
                </p>
                <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] break-words">
                  {model.studentName}
                </h2>
                <p className="mt-1 text-sm text-slate-300 break-words">
                  {model.institution}
                </p>
              </div>
              <div className="shrink-0 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-right">
                <p className="text-[11px] text-slate-300">Roll / ID No</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {model.rollNumber}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-3 gap-x-6 gap-y-5">
              <FieldCell label="Program / Department" value={model.program} colSpan />
              <FieldCell label="Academic Year" value={model.academicYear} />
              <FieldCell label="Valid Thru" value={model.validThru} mono />
              <FieldCell label="Date of Birth" value={model.dob} mono />
              <FieldCell label="Blood Group" value={model.bloodGroup} />
              <FieldCell label="Card Status" value={model.status} />
            </dl>
          </div>
        )}

        {model.category === "marksheet" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.studentName}
              subtitle={model.institution}
              rightLabel="Roll / Registration"
              rightValue={model.rollNumber}
            />

            <div className="grid grid-cols-3 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div>
                <p className="text-[11px] font-medium text-[#475569]">
                  CGPA / Score
                </p>
                <p className="mt-1 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                  {model.scoreOrCgpa}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#475569]">
                  Semester / Term
                </p>
                <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                  {model.semesterOrTerm}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#475569]">Result</p>
                <p className="mt-1 text-sm font-semibold text-[#0F766E]">
                  {model.resultStatus}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
              <FieldCell label="Program / Course" value={model.program} />
              <FieldCell label="Issue Date" value={model.issueDate} mono />
            </dl>

            {model.subjects.length > 0 ? (
              <div className="overflow-hidden rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
                    <tr>
                      <th className="px-4 py-2.5">Subject</th>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Credits</th>
                      <th className="px-4 py-2.5 text-right">Marks / Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {model.subjects.map((sub, idx) => (
                      <tr key={`${sub.name}-${idx}`}>
                        <td className="px-4 py-2.5 font-medium text-[#0F172A]">
                          {sub.name}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-[#475569] tabular-nums">
                          {sub.code || "—"}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-[#475569] tabular-nums">
                          {sub.credits || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                          {sub.marksOrGrade}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : model.subjectsSummary ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <p className="text-[11px] font-medium text-[#475569]">
                  Subjects Summary
                </p>
                <p className="mt-1 text-sm text-[#0F172A] break-words">
                  {model.subjectsSummary}
                </p>
              </div>
            ) : null}
          </div>
        )}

        {model.category === "transfer_certificate" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.studentName}
              subtitle={model.institution}
              rightLabel="TC Number"
              rightValue={model.tcNumber}
            />

            <dl className="grid grid-cols-2 gap-x-8 gap-y-5">
              <FieldCell
                label="Guardian / Parent Name"
                value={model.guardianName}
              />
              <FieldCell
                label="Admission / Roll No"
                value={model.rollOrAdmissionNo}
                mono
              />
              <FieldCell label="Date of Birth" value={model.dob} mono />
              <FieldCell
                label="Last Class / Program"
                value={model.lastClassOrProgram}
              />
              <FieldCell
                label="Date of Admission"
                value={model.admissionDate}
                mono
              />
              <FieldCell
                label="Date of Leaving"
                value={model.leavingDate}
                mono
              />
              <FieldCell label="Conduct & Character" value={model.conduct} />
              <FieldCell
                label="Reason for Leaving"
                value={model.reasonForLeaving}
              />
            </dl>
          </div>
        )}

        {model.category === "experience_certificate" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.candidateName}
              subtitle={`${model.role} · ${model.organization}`}
              rightLabel="Reference No"
              rightValue={model.referenceNo}
            />

            <div className="grid grid-cols-3 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <FieldCell label="Duration" value={model.duration} />
              <FieldCell label="Start Date" value={model.startDate} mono />
              <FieldCell label="End Date" value={model.endDate} mono />
            </div>

            <dl className="grid grid-cols-2 gap-x-8 gap-y-5">
              <FieldCell label="Department / Team" value={model.department} />
              <FieldCell label="Authorized Signatory" value={model.signatory} />
              <FieldCell label="Remarks" value={model.remarks} colSpan />
            </dl>
          </div>
        )}

        {model.category === "degree_certificate" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.recipientName}
              subtitle={model.university}
              rightLabel="Certificate No"
              rightValue={model.certificateNo}
            />

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
              <p className="text-[11px] font-medium text-[#475569]">
                Degree Conferred
              </p>
              <p className="mt-1 text-lg font-semibold text-[#0F172A]">
                {model.degreeTitle}
              </p>
              <p className="mt-1 text-sm text-[#475569]">{model.branch}</p>
            </div>

            <dl className="grid grid-cols-3 gap-x-6 gap-y-4">
              <FieldCell label="Enrollment No" value={model.enrollmentNo} mono />
              <FieldCell
                label="Division / CGPA"
                value={model.divisionOrCgpa}
                mono
              />
              <FieldCell
                label="Conferral Date"
                value={model.conferralDate}
                mono
              />
            </dl>
          </div>
        )}

        {model.category === "bonafide_certificate" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.studentName}
              subtitle={model.institution}
              rightLabel="Reference No"
              rightValue={model.refNo}
            />

            <dl className="grid grid-cols-2 gap-x-8 gap-y-5">
              <FieldCell label="Enrollment No" value={model.enrollmentNo} mono />
              <FieldCell label="Course / Year" value={model.courseYear} />
              <FieldCell
                label="Academic Session"
                value={model.academicSession}
                mono
              />
              <FieldCell label="Issue Date" value={model.issueDate} mono />
              <FieldCell label="Stated Purpose" value={model.purpose} colSpan />
            </dl>
          </div>
        )}

        {model.category === "admit_card" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.examName}
              subtitle={model.authority}
              rightLabel="Roll / App No"
              rightValue={model.rollOrAppNo}
            />

            <dl className="grid grid-cols-2 gap-x-8 gap-y-5">
              <FieldCell label="Candidate Name" value={model.candidateName} />
              <FieldCell label="Exam Date" value={model.examDate} mono />
              <FieldCell
                label="Reporting Time"
                value={model.reportingTime}
                mono
              />
              <FieldCell label="Exam Center" value={model.examCenter} />
            </dl>
          </div>
        )}

        {model.category === "fee_scholarship" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.studentName}
              subtitle={model.institutionOrSponsor}
              rightLabel="Receipt / Award No"
              rightValue={model.receiptOrAwardNo}
            />

            <div className="grid grid-cols-3 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <FieldCell label="Amount" value={model.amount} mono />
              <FieldCell label="Academic Term" value={model.term} />
              <FieldCell label="Status" value={model.status} />
            </div>

            <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
              <FieldCell
                label="Payment / Grant Date"
                value={model.paymentOrGrantDate}
                mono
              />
            </dl>
          </div>
        )}

        {model.category === "achievement_certificate" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.title}
              subtitle={model.issuer}
              rightLabel="Credential ID"
              rightValue={model.credentialId}
            />

            <dl className="grid grid-cols-3 gap-x-6 gap-y-5">
              <FieldCell label="Recipient" value={model.recipientName} />
              <FieldCell label="Issue Date" value={model.issueDate} mono />
              <FieldCell
                label="Grade / Outcome"
                value={model.gradeOrOutcome}
              />
            </dl>
          </div>
        )}

        {model.category === "general" && (
          <div className="space-y-6">
            <TemplateHeader
              categoryLabel={model.templateLabel}
              title={model.title}
            />

            {model.summaryEntries.length > 0 ? (
              <dl className="divide-y divide-[#E2E8F0]">
                {model.summaryEntries.map((entry) => (
                  <div
                    key={entry.key}
                    className="grid grid-cols-3 gap-4 py-3 text-sm"
                  >
                    <dt className="font-medium text-[#475569]">{entry.label}</dt>
                    <dd className="col-span-2 font-medium text-[#0F172A] break-words">
                      {entry.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-sm text-[#475569]">
                No structured fields were extracted for this document. Switch to Original to view the uploaded file.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
