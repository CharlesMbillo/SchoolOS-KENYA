export const EXAM_SUBJECTS = [
  { code: 'ENV-ACT', name: 'Environmental Activities' },
  { code: 'ENG', name: 'English' },
  { code: 'KIS', name: 'Kiswahili' },
  { code: 'SCT', name: 'Science and Technology' },
  { code: 'INT-SCI', name: 'Integrated Science' },
  { code: 'HSS', name: 'Humanities & Social Studies' },
  { code: 'AGN', name: 'Agriculture & Nutrition' },
  { code: 'AGR', name: 'Agriculture' },
  { code: 'CRA-ACT', name: 'Creative Arts & Creative Activities' },
  { code: 'CRA', name: 'Creative Arts' },
  { code: 'CRE', name: 'CRE' },
  { code: 'IRE', name: 'IRE' },
  { code: 'MAT', name: 'Mathematics' },
] as const;

export const EXAM_TITLES = [
  'Targeted Series Examination',
  'Term 3 End-Term CBE Assessment',
  'Term 3 Practical & Theory',
] as const;

export const EXAM_TERM_LABELS = ['Term 1 — 2026', 'Term 2 — 2026', 'Term 3 — 2026'] as const;

export const DEFAULT_CBE_RULES_VERSION = 'CBE-RUBRIC-2026.2';
