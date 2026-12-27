"use client";

import type { StudentTemplateModel } from "@/lib/studentDocuments";

interface MobileCvDigitalViewProps {
  model: StudentTemplateModel;
}

function MobileFieldRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 text-sm">
      <dt className="shrink-0 text-xs font-medium text-[#475569]">{label}</dt>
      <dd
        className={`min-w-0 text-right font-medium text-[#0F172A] break-words ${
          mono ? "font-mono tabular-nums text-xs" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function MobileTemplateHeader({
  categoryLabel,
  title,
  subtitle,
  badgeLabel,
  badgeValue,
}: {
  categoryLabel: string;
  title: string;
  subtitle?: string;
  badgeLabel?: string;
  badgeValue?: string;
}) {
  return (
    <div className="border-b border-[#E2E8F0] pb-3.5">
      <p className="text-xs font-semibold text-[#0F766E]">{categoryLabel}</p>
      <h2 className="mt-1 text-base font-semibold tracking-[-0.01em] text-[#0F172A] break-words">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-0.5 text-xs text-[#475569] break-words">{subtitle}</p>
      )}
      {badgeLabel && badgeValue && (
        <div className="mt-2.5 inline-flex max-w-full items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
          <span className="text-[11px] font-medium text-[#475569]">
            {badgeLabel}:
          </span>
          <span className="truncate font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
            {badgeValue}
          </span>
        </div>
      )}
    </div>
  );
}

export function MobileCvDigitalView({ model }: MobileCvDigitalViewProps) {
  return (
    <section
      data-template={model.category}
      aria-label={`CV-Digital ${model.templateLabel}`}
      className="w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-4"
    >
      {!model.hasExtractedData && model.category !== "general" && (
        <p className="mb-3.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
          No extracted fields stored for this file yet.
        </p>
      )}

      {model.category === "id_card" && (
        <div className="space-y-3.5">
          <div className="rounded-xl bg-[#0F172A] p-4 text-white">
            <p className="text-[11px] font-medium text-slate-300">
              {model.templateLabel}
            </p>
            <h2 className="mt-1 text-base font-semibold break-words">
              {model.studentName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300 break-words">
              {model.institution}
            </p>
            <p className="mt-2.5 font-mono text-xs font-semibold text-slate-100 tabular-nums">
              Roll / ID: {model.rollNumber}
            </p>
          </div>

          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow label="Program" value={model.program} />
            <MobileFieldRow label="Academic Year" value={model.academicYear} />
            <MobileFieldRow label="Valid Thru" value={model.validThru} mono />
            <MobileFieldRow label="Date of Birth" value={model.dob} mono />
            <MobileFieldRow label="Blood Group" value={model.bloodGroup} />
            <MobileFieldRow label="Status" value={model.status} />
          </dl>
        </div>
      )}

      {model.category === "marksheet" && (
        <div className="space-y-3.5">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.studentName}
            subtitle={model.institution}
            badgeLabel="Roll No"
            badgeValue={model.rollNumber}
          />

          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#475569]">
                CGPA / Score
              </p>
              <p className="mt-0.5 font-mono text-base font-semibold text-[#0F172A] tabular-nums break-words">
                {model.scoreOrCgpa}
              </p>
            </div>
            <div className="min-w-0 text-right">
              <p className="text-[11px] font-medium text-[#475569]">Result</p>
              <p className="mt-0.5 text-sm font-semibold text-[#0F766E] break-words">
                {model.resultStatus}
              </p>
            </div>
          </div>

          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow label="Program" value={model.program} />
            <MobileFieldRow label="Semester" value={model.semesterOrTerm} />
            <MobileFieldRow label="Issue Date" value={model.issueDate} mono />
          </dl>

          {model.subjects.length > 0 ? (
            <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">Subjects</p>
              <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
                {model.subjects.map((sub, idx) => (
                  <div
                    key={`${sub.name}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] break-words">
                        {sub.name}
                      </p>
                      {(sub.code || sub.credits) && (
                        <p className="mt-0.5 font-mono text-[11px] text-[#475569] tabular-nums">
                          {[sub.code, sub.credits ? `${sub.credits} cr` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-mono font-semibold text-[#0F172A] tabular-nums">
                      {sub.marksOrGrade}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : model.subjectsSummary ? (
            <div className="space-y-1.5 border-t border-[#E2E8F0] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">
                Subjects Summary
              </p>
              <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A] break-words">
                {model.subjectsSummary}
              </p>
            </div>
          ) : null}
        </div>
      )}

      {model.category === "transfer_certificate" && (
        <div className="space-y-3">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.studentName}
            subtitle={model.institution}
            badgeLabel="TC No"
            badgeValue={model.tcNumber}
          />
          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow label="Guardian" value={model.guardianName} />
            <MobileFieldRow
              label="Admission No"
              value={model.rollOrAdmissionNo}
              mono
            />
            <MobileFieldRow label="Date of Birth" value={model.dob} mono />
            <MobileFieldRow
              label="Last Class"
              value={model.lastClassOrProgram}
            />
            <MobileFieldRow
              label="Admission Date"
              value={model.admissionDate}
              mono
            />
            <MobileFieldRow
              label="Leaving Date"
              value={model.leavingDate}
              mono
            />
            <MobileFieldRow label="Conduct" value={model.conduct} />
            <MobileFieldRow label="Reason" value={model.reasonForLeaving} />
          </dl>
        </div>
      )}

      {model.category === "experience_certificate" && (
        <div className="space-y-3">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.candidateName}
            subtitle={`${model.role} · ${model.organization}`}
            badgeLabel="Ref No"
            badgeValue={model.referenceNo}
          />
          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow label="Duration" value={model.duration} />
            <MobileFieldRow label="Start Date" value={model.startDate} mono />
            <MobileFieldRow label="End Date" value={model.endDate} mono />
            <MobileFieldRow label="Department" value={model.department} />
            <MobileFieldRow label="Signatory" value={model.signatory} />
            <MobileFieldRow label="Remarks" value={model.remarks} />
          </dl>
        </div>
      )}

      {model.category === "degree_certificate" && (
        <div className="space-y-3.5">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.recipientName}
            subtitle={model.university}
            badgeLabel="Certificate No"
            badgeValue={model.certificateNo}
          />
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] font-medium text-[#475569]">Degree</p>
            <p className="mt-0.5 text-sm font-semibold text-[#0F172A] break-words">
              {model.degreeTitle}
            </p>
            <p className="mt-0.5 text-xs text-[#475569] break-words">
              {model.branch}
            </p>
          </div>
          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow
              label="Enrollment No"
              value={model.enrollmentNo}
              mono
            />
            <MobileFieldRow
              label="Division / CGPA"
              value={model.divisionOrCgpa}
              mono
            />
            <MobileFieldRow
              label="Conferral Date"
              value={model.conferralDate}
              mono
            />
          </dl>
        </div>
      )}

      {model.category === "bonafide_certificate" && (
        <div className="space-y-3">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.studentName}
            subtitle={model.institution}
            badgeLabel="Ref No"
            badgeValue={model.refNo}
          />
          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow
              label="Enrollment No"
              value={model.enrollmentNo}
              mono
            />
            <MobileFieldRow label="Course / Year" value={model.courseYear} />
            <MobileFieldRow
              label="Session"
              value={model.academicSession}
              mono
            />
            <MobileFieldRow label="Issue Date" value={model.issueDate} mono />
            <MobileFieldRow label="Purpose" value={model.purpose} />
          </dl>
        </div>
      )}

      {model.category === "admit_card" && (
        <div className="space-y-3">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.examName}
            subtitle={model.authority}
            badgeLabel="Roll / App No"
            badgeValue={model.rollOrAppNo}
          />
          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow label="Candidate" value={model.candidateName} />
            <MobileFieldRow label="Exam Date" value={model.examDate} mono />
            <MobileFieldRow
              label="Reporting Time"
              value={model.reportingTime}
              mono
            />
            <MobileFieldRow label="Exam Center" value={model.examCenter} />
          </dl>
        </div>
      )}

      {model.category === "fee_scholarship" && (
        <div className="space-y-3">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.studentName}
            subtitle={model.institutionOrSponsor}
            badgeLabel="Receipt / Award"
            badgeValue={model.receiptOrAwardNo}
          />
          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow label="Amount" value={model.amount} mono />
            <MobileFieldRow label="Term" value={model.term} />
            <MobileFieldRow
              label="Date"
              value={model.paymentOrGrantDate}
              mono
            />
            <MobileFieldRow label="Status" value={model.status} />
          </dl>
        </div>
      )}

      {model.category === "achievement_certificate" && (
        <div className="space-y-3">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.title}
            subtitle={model.issuer}
            badgeLabel="Credential ID"
            badgeValue={model.credentialId}
          />
          <dl className="divide-y divide-[#E2E8F0]">
            <MobileFieldRow label="Recipient" value={model.recipientName} />
            <MobileFieldRow label="Issue Date" value={model.issueDate} mono />
            <MobileFieldRow label="Outcome" value={model.gradeOrOutcome} />
          </dl>
        </div>
      )}

      {model.category === "general" && (
        <div className="space-y-3">
          <MobileTemplateHeader
            categoryLabel={model.templateLabel}
            title={model.title}
          />
          {model.summaryEntries.length > 0 ? (
            <dl className="divide-y divide-[#E2E8F0]">
              {model.summaryEntries.map((entry) => (
                <MobileFieldRow
                  key={entry.key}
                  label={entry.label}
                  value={entry.value}
                />
              ))}
            </dl>
          ) : (
            <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#475569]">
              No structured fields were extracted for this document. Switch to Original to view the uploaded file.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
