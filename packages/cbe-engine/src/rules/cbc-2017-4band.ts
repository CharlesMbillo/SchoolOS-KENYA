import type { CbcBand2017, VersionedRuleSet } from '../types.js';

/** Legacy band identifiers only; mapping and descriptors require authoritative source verification. */
export const CBC_2017_4_BAND: VersionedRuleSet<CbcBand2017> = Object.freeze({
  ruleSetId: 'CBC-2017-4BAND',
  effectiveFrom: '2017-01-01',
  effectiveTo: null,
  bands: Object.freeze(['EE', 'ME', 'AE', 'BE']),
  officialSourceRef: null,
  status: 'DRAFT_UNVERIFIED',
});
