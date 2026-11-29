import type { CbeBand2025, VersionedRuleSet } from '../types.js';

/** Band order is enumerated; score thresholds/descriptors intentionally await D-3. */
export const CBE_2025_8_BAND: VersionedRuleSet<CbeBand2025> = Object.freeze({
  ruleSetId: 'CBE-2025-8BAND',
  effectiveFrom: '2025-01-01',
  effectiveTo: null,
  bands: Object.freeze(['EE1', 'EE2', 'ME1', 'ME2', 'AE1', 'AE2', 'BE1', 'BE2']),
  officialSourceRef: null,
  status: 'DRAFT_UNVERIFIED',
});
