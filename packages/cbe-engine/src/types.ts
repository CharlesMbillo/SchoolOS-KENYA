/** Versioned rule identifiers only. Numeric thresholds and official descriptors require D-3 evidence. */
export type CbeBand2025 =
  | 'EE1' | 'EE2'
  | 'ME1' | 'ME2'
  | 'AE1' | 'AE2'
  | 'BE1' | 'BE2';

export type CbcBand2017 = 'EE' | 'ME' | 'AE' | 'BE';

export type SeniorSecondaryPathway =
  | 'STEM'
  | 'ARTS_SPORTS'
  | 'SOCIAL_SCIENCES';

export type MathematicsTrack =
  | 'PURE_MATHEMATICS'
  | 'APPLIED_PRACTICAL_MATHEMATICS';

export interface VersionedRuleSet<TBand extends string> {
  readonly ruleSetId: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly bands: readonly TBand[];
  readonly officialSourceRef: string | null;
  readonly status: 'DRAFT_UNVERIFIED' | 'APPROVED';
}

export interface PathwaySubjectSelection {
  readonly pathway: SeniorSecondaryPathway;
  readonly mathematicsTrack: MathematicsTrack;
  readonly subjects: readonly string[];
  readonly accreditationRef: string | null;
}

/** Fail closed until official pathway subject/accreditation catalogue is configured. */
export function validatePathwaySelection(
  _selection: PathwaySubjectSelection,
  catalogue: ReadonlyMap<string, ReadonlySet<string>>,
): { readonly valid: boolean; readonly errors: readonly string[] } {
  if (catalogue.size === 0) {
    return {
      valid: false,
      errors: ['PATHWAY_CATALOGUE_NOT_CONFIGURED: D-4 official accreditation evidence required'],
    };
  }
  return {
    valid: false,
    errors: ['PATHWAY_VALIDATOR_INCOMPLETE: implement against approved D-4 catalogue and rules'],
  };
}
