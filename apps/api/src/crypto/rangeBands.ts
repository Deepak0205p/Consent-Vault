/**
 * Disjoint 0.5-step CGPA range bands using scaled integers (scale = 10).
 * e.g., 8.0–8.4 -> minScaled: 80, maxScaled: 84 (inclusive integer bounds).
 * Never compares raw IEEE-754 floats.
 * Partial boundary overlaps return INCONCLUSIVE ("Needs Owner Approval").
 */

export type RangeBandVerdict = 'PASS' | 'FAIL' | 'INCONCLUSIVE';

export interface ScaledBand {
  label: string;
  minScaled: number; // inclusive, scale = 10
  maxScaled: number; // inclusive, scale = 10
}

export interface BandEvaluationResult {
  verdict: RangeBandVerdict;
  band: ScaledBand;
  thresholdScaled: number;
  detail: string;
}

export const CGPA_SCALE = 10;

/**
 * Generates disjoint 0.5-step bands from 0.0 to 10.0 using scaled integers:
 * e.g. 0..4 (0.0–0.4), 5..9 (0.5–0.9), ..., 80..84 (8.0–8.4), 85..89 (8.5–8.9), 90..94 (9.0–9.4), 95..100 (9.5–10.0).
 */
export function buildCgpaBands(): ScaledBand[] {
  const bands: ScaledBand[] = [];
  for (let start = 0; start <= 95; start += 5) {
    const end = start === 95 ? 100 : start + 4;
    const minStr = (start / CGPA_SCALE).toFixed(1);
    const maxStr = (end / CGPA_SCALE).toFixed(1);
    bands.push({
      label: `${minStr}–${maxStr}`,
      minScaled: start,
      maxScaled: end,
    });
  }
  return bands;
}

export function scaleCgpa(value: number): number {
  return Math.round(value * CGPA_SCALE);
}

export function getCgpaBand(value: number): ScaledBand {
  const scaled = Math.max(0, Math.min(100, scaleCgpa(value)));
  const start = scaled === 100 ? 95 : Math.floor(scaled / 5) * 5;
  const end = start === 95 ? 100 : start + 4;
  return {
    label: `${(start / CGPA_SCALE).toFixed(1)}–${(end / CGPA_SCALE).toFixed(1)}`,
    minScaled: start,
    maxScaled: end,
  };
}

/**
 * Evaluates whether a disjoint scaled band satisfies `>= thresholdScaled`.
 * - If band.minScaled >= thresholdScaled -> PASS
 * - If band.maxScaled < thresholdScaled -> FAIL
 * - Otherwise (partial boundary overlap) -> INCONCLUSIVE ("Needs Owner Approval")
 */
export function evaluateMinimumThreshold(
  band: ScaledBand,
  thresholdScaled: number
): BandEvaluationResult {
  if (band.minScaled >= thresholdScaled) {
    return {
      verdict: 'PASS',
      band,
      thresholdScaled,
      detail: `Band ${band.label} is entirely >= ${(thresholdScaled / CGPA_SCALE).toFixed(1)}`,
    };
  }
  if (band.maxScaled < thresholdScaled) {
    return {
      verdict: 'FAIL',
      band,
      thresholdScaled,
      detail: `Band ${band.label} is entirely < ${(thresholdScaled / CGPA_SCALE).toFixed(1)}`,
    };
  }
  return {
    verdict: 'INCONCLUSIVE',
    band,
    thresholdScaled,
    detail: 'Needs Owner Approval',
  };
}
