/**
 * Deterministic Purpose Over-Sharing Firewall.
 * Evaluates requested fields against purpose-limited allowlists (DPDP Rule 3-aligned)
 * and trims unnecessary/sensitive fields automatically.
 */

import type { PurposeType } from '../types';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface FirewallCheckResult {
  riskLevel: RiskLevel;
  warnings: string[];
  recommendedFields: string[];
  trimmedFields: string[];
}

const PURPOSE_ALLOWLIST: Record<PurposeType, string[]> = {
  internship: ['name', 'college', 'degree', 'cgpa_band', 'grad_year', 'email'],
  pg_room: ['name', 'college', 'age_over_18', 'emergency_contact'],
  hackathon: ['name', 'college', 'team_name', 'grad_year', 'student_verified'],
  custom: ['name', 'college', 'student_verified'],
};

const HIGH_RISK_FIELDS = new Set([
  'aadhaar',
  'aadhaar_number',
  'pan',
  'pan_number',
  'bank_account',
  'full_address',
  'home_address',
  'raw_pdf',
  'phone',
  'dob',
  'exact_cgpa',
  'marksheet_full',
]);

export function checkPurposeFirewall(
  purpose: string,
  requestedFields: string[]
): FirewallCheckResult {
  const lowered = purpose.trim().toLowerCase();
  const normalizedPurpose: PurposeType =
    lowered === 'internship' || lowered.includes('intern') || lowered.includes('scholarship')
      ? 'internship'
      : lowered === 'pg_room' || lowered.includes('pg') || lowered.includes('room') || lowered.includes('hostel')
        ? 'pg_room'
        : lowered === 'hackathon' || lowered.includes('hack')
          ? 'hackathon'
          : 'custom';

  const allowlist = new Set(PURPOSE_ALLOWLIST[normalizedPurpose]);
  const recommendedFields: string[] = [];
  const trimmedFields: string[] = [];
  const warnings: string[] = [];

  let highRiskCount = 0;

  for (const rawField of requestedFields) {
    const field = rawField.trim().toLowerCase();
    if (!field) continue;

    if (allowlist.has(field)) {
      if (!recommendedFields.includes(field)) {
        recommendedFields.push(field);
      }
      continue;
    }

    if (!trimmedFields.includes(field)) {
      trimmedFields.push(field);
    }

    if (HIGH_RISK_FIELDS.has(field)) {
      highRiskCount++;
      warnings.push(`Blocked sensitive field "${field}" for purpose "${normalizedPurpose}".`);
    } else {
      warnings.push(`Trimmed excessive field "${field}" not needed for "${normalizedPurpose}".`);
    }
  }

  let riskLevel: RiskLevel = 'LOW';
  if (highRiskCount > 0 || trimmedFields.length >= 3) {
    riskLevel = 'HIGH';
  } else if (trimmedFields.length > 0) {
    riskLevel = 'MEDIUM';
  }

  return {
    riskLevel,
    warnings,
    recommendedFields,
    trimmedFields,
  };
}
