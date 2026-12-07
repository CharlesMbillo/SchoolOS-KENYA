import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Filter,
  ShieldCheck,
} from 'lucide-react';
import { ApiClientError, apiFetch, formatUtcTime } from '../api/client';
import type {
  AcademicTransitionBatch,
  Assessment,
  AssessmentResult,
  AuthSession,
  Learner,
  SchoolClass,
} from '../types';

interface ExaminationViewProps {
  session: AuthSession;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
  initialTab?: ExamSubTab;
  initialResultsMode?: ResultsViewMode;
}

interface ExamsOverviewPayload {
  assessments: Assessment[];
  results: AssessmentResult[];
  learners: Learner[];
  classes: SchoolClass[];
  academicTransitions: AcademicTransitionBatch[];
  subjects: ReadonlyArray<{ code: string; name: string }>;
  examTitles: readonly string[];
  terms: readonly string[];
}

export type ExamSubTab = 'matrix' | 'results' | 'progress';
export type ResultsViewMode = 'broad_sheet' | 'per_student' | 'per_subject' | 'per_exam';

function derivePreviewGrade(score: number, maxScore: number): { grade: string; cbc: string } {
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  const grade =
    pct >= 80
      ? 'A'
      : pct >= 75
        ? 'A-'
        : pct >= 70
          ? 'B+'
          : pct >= 65
            ? 'B'
            : pct >= 55
              ? 'C+'
              : 'C';
  const cbc =
    pct >= 75
      ? 'Exceeding Expectations (EE)'
      : pct >= 50
        ? 'Meeting Expectations (ME)'
        : 'Approaching Expectations (AE)';
  return { grade, cbc };
}

export function ExaminationView({
  session,
  onNotify,
  initialTab = 'matrix',
  initialResultsMode = 'broad_sheet',
}: ExaminationViewProps) {
  const [data, setData] = useState<ExamsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [subTab, setSubTab] = useState<ExamSubTab>(initialTab);
  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);
  const [resultsMode, setResultsMode] = useState<ResultsViewMode>(initialResultsMode);
  useEffect(() => {
    setResultsMode(initialResultsMode);
  }, [initialResultsMode]);

  // Matrix Context Filters
  const [filterSession] = useState('26/27');
  const [filterTerm, setFilterTerm] = useState('Term 3 — 2026');
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSubjectCode, setFilterSubjectCode] = useState('');
  const [filterExamTitle, setFilterExamTitle] = useState('');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState('');
  const [matrixLoaded, setMatrixLoaded] = useState(true);
  const [creatingAssessment, setCreatingAssessment] = useState(false);

  // Batch score draft keyed by learnerId
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [submittingBatch, setSubmittingBatch] = useState(false);

  // Results selectors
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedSubjectCode, setSelectedSubjectCode] = useState('');

  async function loadExams() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<ExamsOverviewPayload>('/api/v1/exams/overview');
      setData(res);

      const defaultAsm =
        res.assessments.find((a) => a.id === selectedAssessmentId) ?? res.assessments[0];
      if (defaultAsm) {
        setSelectedAssessmentId(defaultAsm.id);
        setFilterClassId((prev) => prev || defaultAsm.classId);
        setFilterSubjectCode((prev) => prev || defaultAsm.subjectCode);
        setFilterExamTitle((prev) => prev || defaultAsm.title);
        setSelectedSubjectCode((prev) => prev || defaultAsm.subjectCode);
      } else if (res.classes.length > 0 && !filterClassId) {
        setFilterClassId(res.classes[0].id);
      }

      if (res.learners.length > 0 && !res.learners.some((l) => l.id === selectedStudentId)) {
        setSelectedStudentId(res.learners[0].id);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.apiError.code}: ${err.apiError.message}`);
      } else {
        setErrorMsg('Failed to load examination & assessment records.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadExams();
  }, [session.user.id, session.tenant.id]);

  // Sync draftScores whenever active assessment or results reload
  useEffect(() => {
    if (!data || !selectedAssessmentId) return;
    const asm = data.assessments.find((a) => a.id === selectedAssessmentId);
    if (!asm) return;
    const clsLearners = data.learners.filter(
      (l) => l.classId === asm.classId && l.enrolmentStatus === 'ACTIVE'
    );
    const nextDrafts: Record<string, string> = {};
    for (const l of clsLearners) {
      const existing = data.results.find(
        (r) => r.assessmentId === asm.id && r.learnerId === l.id
      );
      nextDrafts[l.id] = existing ? String(existing.score) : '';
    }
    setDraftScores(nextDrafts);
  }, [data, selectedAssessmentId]);

  function handleSelectAssessment(asmId: string) {
    setSelectedAssessmentId(asmId);
    const asm = data?.assessments.find((a) => a.id === asmId);
    if (asm) {
      setFilterClassId(asm.classId);
      setFilterSubjectCode(asm.subjectCode);
      setFilterExamTitle(asm.title);
      setSelectedSubjectCode(asm.subjectCode);
      setMatrixLoaded(true);
    }
  }

  async function handleLoadMatrix(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !filterClassId || !filterSubjectCode || !filterExamTitle) {
      onNotify('Select class, subject and examination before loading the matrix.', 'error');
      return;
    }
    const existing = data.assessments.find(
      (a) =>
        a.classId === filterClassId &&
        a.subjectCode === filterSubjectCode &&
        a.title === filterExamTitle &&
        a.termLabel === filterTerm
    );
    if (existing) {
      handleSelectAssessment(existing.id);
      onNotify('Mark entry matrix loaded for selected academic context.');
      return;
    }

    setCreatingAssessment(true);
    try {
      const created = await apiFetch<Assessment>('/api/v1/exams/assessments', {
        method: 'POST',
        body: JSON.stringify({
          classId: filterClassId,
          subjectCode: filterSubjectCode,
          title: filterExamTitle,
          termLabel: filterTerm,
        }),
      });
      await loadExams();
      setSelectedAssessmentId(created.id);
      setSelectedSubjectCode(created.subjectCode);
      setMatrixLoaded(true);
      onNotify(`Created ${created.subjectName} assessment for ${created.className} and loaded the matrix.`);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to create the assessment for this matrix.';
      onNotify(msg, 'error');
    } finally {
      setCreatingAssessment(false);
    }
  }

  async function handleSaveMatrix(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAssessmentId || !data) return;
    const entries: Array<{ learnerId: string; score: number }> = [];
    for (const [learnerId, rawVal] of Object.entries(draftScores)) {
      if (rawVal.trim() === '') continue;
      const num = Number(rawVal);
      if (Number.isNaN(num)) {
        onNotify('VALIDATION_FAILED: Numeric scores only in mark entry matrix.', 'error');
        return;
      }
      entries.push({ learnerId, score: num });
    }
    if (entries.length === 0) {
      onNotify('Enter at least one numeric learner score before saving.', 'error');
      return;
    }

    setSubmittingBatch(true);
    try {
      const res = await apiFetch<{ items: AssessmentResult[] }>('/api/v1/exams/results/batch', {
        method: 'POST',
        body: JSON.stringify({
          assessmentId: selectedAssessmentId,
          entries,
        }),
      });
      onNotify(
        `Saved batch mark matrix: ${res.items.length} learner score(s) graded & audited.`
      );
      await loadExams();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to save assessment mark matrix.';
      onNotify(msg, 'error');
    } finally {
      setSubmittingBatch(false);
    }
  }

  async function handleApproveTransition(batchId: string) {
    try {
      const updated = await apiFetch<AcademicTransitionBatch>(
        `/api/v1/exams/transitions/${batchId}/approve`,
        { method: 'POST' }
      );
      onNotify(
        `Approved cohort promotion ${updated.fromClassName} -> ${updated.toClassName} (${updated.promotedCount} learners).`
      );
      await loadExams();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Cohort promotion blocked.';
      onNotify(msg, 'error');
    }
  }

  const activeAssessment = data?.assessments.find((a) => a.id === selectedAssessmentId);
  const filterStream = data?.classes.find((c) => c.id === filterClassId)?.stream ?? '';
  const filteredResults = useMemo(() => {
    if (!data) return [];
    return selectedAssessmentId
      ? data.results.filter((r) => r.assessmentId === selectedAssessmentId)
      : data.results;
  }, [data, selectedAssessmentId]);

  const classMatrixLearners = useMemo(() => {
    if (!data) return [];
    const targetClassId = activeAssessment?.classId || filterClassId;
    return data.learners.filter(
      (l) => l.enrolmentStatus === 'ACTIVE' && (!targetClassId || l.classId === targetClassId)
    );
  }, [data, activeAssessment, filterClassId]);

  const uniqueSubjects = useMemo(() => {
    if (!data) return [];
    const seen = new Map<string, string>();
    for (const a of data.assessments) {
      if (!seen.has(a.subjectCode)) seen.set(a.subjectCode, a.subjectName);
    }
    return Array.from(seen.entries()).map(([code, name]) => ({ code, name }));
  }, [data]);

  const broadSheetRows = useMemo(() => {
    if (!data) return [];
    const subjectCodes = uniqueSubjects.map((s) => s.code);
    return data.learners
      .filter((l) => l.enrolmentStatus === 'ACTIVE')
      .map((lrn) => {
        const scoresBySub: Record<string, number | null> = {};
        let total = 0;
        let count = 0;
        for (const code of subjectCodes) {
          const matchingAsm = data.assessments.find(
            (a) => a.subjectCode === code && a.classId === lrn.classId
          );
          const res = matchingAsm
            ? data.results.find(
                (r) => r.assessmentId === matchingAsm.id && r.learnerId === lrn.id
              )
            : undefined;
          scoresBySub[code] = res ? res.score : null;
          if (res) {
            total += res.score;
            count += 1;
          }
        }
        const mean = count > 0 ? Number((total / count).toFixed(1)) : null;
        const summaryGrade = mean !== null ? derivePreviewGrade(mean, 100) : null;
        return {
          learner: lrn,
          scoresBySub,
          total,
          mean,
          grade: summaryGrade?.grade ?? '—',
          cbc: summaryGrade?.cbc ?? 'Unrecorded',
        };
      });
  }, [data, uniqueSubjects]);

  const cbcSummary = useMemo(() => {
    if (!data || data.results.length === 0) {
      return { ee: 0, me: 0, ae: 0, total: 0 };
    }
    let ee = 0;
    let me = 0;
    let ae = 0;
    for (const r of data.results) {
      if (r.cbcLevel.includes('(EE)')) ee += 1;
      else if (r.cbcLevel.includes('(ME)')) me += 1;
      else ae += 1;
    }
    return { ee, me, ae, total: data.results.length };
  }, [data]);

  function handleExportKnecCsv() {
    if (!data) return;
    const rows = [
      [
        'Assessment Title',
        'Class',
        'Subject Code',
        'Rules Version',
        'Term',
        'Learner Number',
        'Learner Name',
        'Score',
        'Max Score',
        'Grade',
        'CBE Competency Level',
        'Recorded At (UTC)',
      ].join(','),
    ];
    for (const res of filteredResults) {
      const asm = data.assessments.find((a) => a.id === res.assessmentId);
      const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      rows.push(
        [
          escape(asm?.title ?? ''),
          escape(asm?.className ?? ''),
          escape(asm?.subjectCode ?? ''),
          escape(asm?.rulesVersion ?? ''),
          escape(asm?.termLabel ?? ''),
          escape(res.learnerNumber),
          escape(res.learnerName),
          res.score,
          asm?.maxScore ?? 100,
          escape(res.grade),
          escape(res.cbcLevel),
          escape(res.recordedAt),
        ].join(',')
      );
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `schoolos-knec-cbe-sba-${activeAssessment?.subjectCode || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${filteredResults.length} KNEC SBA / CBE record(s) to CSV.`);
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 space-y-2">
        <div className="text-sm font-semibold text-red-800">
          Examination Access Restricted
        </div>
        <div className="text-xs font-mono text-red-700">
          {errorMsg || 'Assessment records are unavailable for the current persona.'}
        </div>
        <div className="text-xs text-slate-600">
          Learner academic results follow strict SEC-001 child-sensitive RBAC. Switch to Principal, School Admin, or assigned Class Teacher to inspect or enter marks.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Governance Header & Sub-Navigation */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">
              Kenyan CBE Grading &amp; Academic Lifecycle Engine (ACA-005):
            </span>{' '}
            {data.assessments.length} Assessments · {data.results.length} Recorded Results · Versioned KNEC SBA Rules
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          {(
            [
              { id: 'matrix', label: 'Mark Entry Matrix' },
              { id: 'results', label: 'Exam Results & Broad Sheet' },
              { id: 'progress', label: 'Progress & Academic Transition' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: MARK ENTRY MATRIX */}
      {subTab === 'matrix' && (
        <div className="space-y-6">
          {/* Context Filter Bar */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Academic Context Filter — Mark Entry Matrix
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select Academic Session, Term, Class, Stream, and Examination Subject to load editable learner score rows.
                </p>
              </div>
              <Filter className="w-4 h-4 text-slate-400" />
            </div>

            <form
              onSubmit={handleLoadMatrix}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Academic Session
                </label>
                <input
                  type="text"
                  readOnly
                  value={filterSession}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-slate-50 text-slate-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Academic Term
                </label>
                <select
                  value={filterTerm}
                  onChange={(e) => setFilterTerm(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.terms.map((term) => (
                    <option key={term} value={term}>
                      {term}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Class
                </label>
                <select
                  value={filterClassId}
                  onChange={(e) => setFilterClassId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Stream
                </label>
                <input
                  type="text"
                  value={filterStream}
                  readOnly
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-slate-50 text-slate-700"
                />
              </div>

              <div>
                <label
                  htmlFor="filter-examination"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Examination
                </label>
                <select
                  id="filter-examination"
                  value={filterExamTitle}
                  onChange={(e) => setFilterExamTitle(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.examTitles.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-subject"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Subject
                </label>
                <select
                  id="filter-subject"
                  value={filterSubjectCode}
                  onChange={(e) => setFilterSubjectCode(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.subjects.map((subject) => (
                    <option key={subject.code} value={subject.code}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={creatingAssessment}
                className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                {creatingAssessment ? 'Loading Matrix' : 'Load Matrix'}
              </button>
            </form>

            {/* Quick Assessment Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
              {data.assessments.map((asm) => {
                const isSelected = asm.id === selectedAssessmentId;
                const count = data.results.filter((r) => r.assessmentId === asm.id).length;
                return (
                  <button
                    key={asm.id}
                    type="button"
                    onClick={() => handleSelectAssessment(asm.id)}
                    className={`text-left p-3.5 rounded-md border transition-colors ${
                      isSelected
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-slate-500">
                        {asm.subjectCode} · {asm.rulesVersion}
                      </span>
                      <span
                        className={
                          asm.status === 'PUBLISHED'
                            ? 'text-emerald-700 font-semibold'
                            : 'text-sky-700 font-semibold'
                        }
                      >
                        {asm.status}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1">
                      {asm.title}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      {asm.className} · {count} score(s) recorded
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Editable Batch Mark Entry Table */}
          {matrixLoaded && activeAssessment && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {activeAssessment.subjectName} ({activeAssessment.subjectCode}) — {activeAssessment.className}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeAssessment.title} · Max Score: {activeAssessment.maxScore} · Rule Version: {activeAssessment.rulesVersion}
                  </p>
                </div>
                <BookOpenCheck className="w-4 h-4 text-slate-400" />
              </div>

              <form onSubmit={handleSaveMatrix}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-2.5 px-4">Learner Number</th>
                        <th className="py-2.5 px-4">Learner Name</th>
                        <th className="py-2.5 px-4">Numeric Score (0 – {activeAssessment.maxScore})</th>
                        <th className="py-2.5 px-4">Derived Grade</th>
                        <th className="py-2.5 px-4">CBE Competency Level</th>
                        <th className="py-2.5 px-4">Last Recorded By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {classMatrixLearners.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            No active learners scoped in {activeAssessment.className} for this persona.
                          </td>
                        </tr>
                      ) : (
                        classMatrixLearners.map((lrn) => {
                          const existing = data.results.find(
                            (r) =>
                              r.assessmentId === activeAssessment.id && r.learnerId === lrn.id
                          );
                          const rawVal = draftScores[lrn.id] ?? '';
                          const numVal = rawVal.trim() === '' ? null : Number(rawVal);
                          const preview =
                            numVal !== null &&
                            !Number.isNaN(numVal) &&
                            numVal >= 0 &&
                            numVal <= activeAssessment.maxScore
                              ? derivePreviewGrade(numVal, activeAssessment.maxScore)
                              : null;

                          return (
                            <tr key={lrn.id} className="hover:bg-slate-50/60">
                              <td className="py-2.5 px-4 font-mono text-slate-600">
                                {lrn.learnerNumber}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-sm text-slate-900">
                                {lrn.firstName} {lrn.lastName}
                              </td>
                              <td className="py-2.5 px-4">
                                <input
                                  type="number"
                                  min={0}
                                  max={activeAssessment.maxScore}
                                  value={rawVal}
                                  onChange={(e) =>
                                    setDraftScores((prev) => ({
                                      ...prev,
                                      [lrn.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Enter score"
                                  className="w-28 px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                                />
                              </td>
                              <td className="py-2.5 px-4 font-mono font-semibold text-emerald-700">
                                {preview ? preview.grade : '—'}
                              </td>
                              <td className="py-2.5 px-4 text-slate-700">
                                {preview ? preview.cbc : 'Pending Score'}
                              </td>
                              <td className="py-2.5 px-4 text-slate-500">
                                {existing ? (
                                  <>
                                    <div>{existing.recordedBy}</div>
                                    <div className="font-mono text-[11px]">
                                      {formatUtcTime(existing.recordedAt)}
                                    </div>
                                  </>
                                ) : (
                                  'Unrecorded'
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {classMatrixLearners.length > 0 && (
                  <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4">
                    <span className="text-xs text-slate-600">
                      Submitting saves all entered rows atomically with child-sensitive RBAC and audit trail.
                    </span>
                    <button
                      type="submit"
                      disabled={submittingBatch}
                      className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {submittingBatch ? 'Saving Matrix...' : 'Save Score Matrix'}
                    </button>
                  </div>
                )}
              </form>
            </section>
          )}
        </div>
      )}

      {/* SUBTAB 2: EXAM RESULTS & BROAD SHEET */}
      {subTab === 'results' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'broad_sheet', label: 'Broad Sheet' },
                  { id: 'per_student', label: 'Per Student' },
                  { id: 'per_subject', label: 'Per Subject' },
                  { id: 'per_exam', label: 'Per Exam' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setResultsMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    resultsMode === m.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              onClick={handleExportKnecCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export KNEC SBA / CBE CSV</span>
            </button>
          </div>

          {resultsMode === 'broad_sheet' && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Class &amp; Cohort Examination Broad Sheet
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Consolidated cross-subject mark sheet showing individual papers, total marks, mean percentage, and CBE attainment.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Learner</th>
                      <th className="py-2.5 px-4">Class</th>
                      {uniqueSubjects.map((sub) => (
                        <th key={sub.code} className="py-2.5 px-4 text-right font-mono">
                          {sub.code}
                        </th>
                      ))}
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4 text-right">Mean %</th>
                      <th className="py-2.5 px-4">Overall Grade &amp; CBE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {broadSheetRows.map((row) => (
                      <tr key={row.learner.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4">
                          <div className="font-medium text-sm text-slate-900">
                            {row.learner.firstName} {row.learner.lastName}
                          </div>
                          <div className="font-mono text-slate-500">
                            {row.learner.learnerNumber}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{row.learner.className}</td>
                        {uniqueSubjects.map((sub) => (
                          <td
                            key={sub.code}
                            className="py-3 px-4 text-right font-mono tabular-nums text-slate-800"
                          >
                            {row.scoresBySub[sub.code] !== null
                              ? row.scoresBySub[sub.code]
                              : '—'}
                          </td>
                        ))}
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {row.total}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {row.mean !== null ? `${row.mean}%` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono font-semibold text-emerald-700 mr-2">
                            {row.grade}
                          </span>
                          <span className="text-slate-600">{row.cbc}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {resultsMode === 'per_student' && (
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Individual Learner Academic Report Card
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Per-student CBE competency transcript scoped by child-sensitive access policy.
                  </p>
                </div>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white font-mono"
                >
                  {data.learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.firstName} {l.lastName} ({l.learnerNumber}) — {l.className}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Subject &amp; Paper</th>
                      <th className="py-2.5 px-4">Term</th>
                      <th className="py-2.5 px-4 text-right">Score</th>
                      <th className="py-2.5 px-4">Grade</th>
                      <th className="py-2.5 px-4">CBE Competency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {data.results
                      .filter((r) => r.learnerId === selectedStudentId)
                      .map((r) => {
                        const asm = data.assessments.find((a) => a.id === r.assessmentId);
                        return (
                          <tr key={r.id}>
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {asm?.subjectCode} · {asm?.subjectName} ({asm?.title})
                            </td>
                            <td className="py-3 px-4 text-slate-600">{asm?.termLabel}</td>
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {r.score} / {asm?.maxScore ?? 100}
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                              {r.grade}
                            </td>
                            <td className="py-3 px-4 text-slate-700">{r.cbcLevel}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {resultsMode === 'per_subject' && (
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Subject Performance Register
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Inspect learner outcomes filtered across a specific learning area.
                  </p>
                </div>
                <select
                  value={selectedSubjectCode}
                  onChange={(e) => setSelectedSubjectCode(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white font-mono"
                >
                  {uniqueSubjects.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Learner</th>
                      <th className="py-2.5 px-4">Assessment</th>
                      <th className="py-2.5 px-4 text-right">Score</th>
                      <th className="py-2.5 px-4">Grade</th>
                      <th className="py-2.5 px-4">CBE Level</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {data.results
                      .filter((r) => {
                        const asm = data.assessments.find((a) => a.id === r.assessmentId);
                        return asm?.subjectCode === selectedSubjectCode;
                      })
                      .map((r) => {
                        const asm = data.assessments.find((a) => a.id === r.assessmentId);
                        return (
                          <tr key={r.id}>
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {r.learnerName} ({r.learnerNumber})
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {asm?.className} · {asm?.title}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {r.score} / {asm?.maxScore ?? 100}
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                              {r.grade}
                            </td>
                            <td className="py-3 px-4 text-slate-700">{r.cbcLevel}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {resultsMode === 'per_exam' && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {activeAssessment
                      ? `${activeAssessment.title} (${activeAssessment.className})`
                      : 'Assessment Results Register'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeAssessment
                      ? `${activeAssessment.termLabel} · Rule Version ${activeAssessment.rulesVersion}`
                      : 'Showing assessment marks'}
                  </p>
                </div>
                <select
                  value={selectedAssessmentId}
                  onChange={(e) => handleSelectAssessment(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.assessments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} ({a.className})
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Learner</th>
                      <th className="py-2.5 px-4 text-right">Score</th>
                      <th className="py-2.5 px-4">Grade</th>
                      <th className="py-2.5 px-4">CBE Competency Level</th>
                      <th className="py-2.5 px-4">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredResults.map((res) => (
                      <tr key={res.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4">
                          <div className="font-medium text-sm text-slate-900">
                            {res.learnerName}
                          </div>
                          <div className="font-mono text-slate-500">{res.learnerNumber}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {res.score} / {activeAssessment?.maxScore ?? 100}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                          {res.grade}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{res.cbcLevel}</td>
                        <td className="py-3 px-4 text-slate-500">
                          <div>{res.recordedBy}</div>
                          <div className="font-mono text-[11px]">
                            {formatUtcTime(res.recordedAt)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUBTAB 3: PROGRESS & ACADEMIC TRANSITION */}
      {subTab === 'progress' && (
        <div className="space-y-6">
          {/* CBE Attainment Distribution */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs font-mono text-slate-500">EXCEEDING EXPECTATIONS (EE)</div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {cbcSummary.ee}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({cbcSummary.total > 0 ? Math.round((cbcSummary.ee / cbcSummary.total) * 100) : 0}%)
                </span>
              </div>
              <div className="text-xs text-slate-600 mt-1">Scores &ge; 75% across assessments</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs font-mono text-slate-500">MEETING EXPECTATIONS (ME)</div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-sky-700">
                {cbcSummary.me}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({cbcSummary.total > 0 ? Math.round((cbcSummary.me / cbcSummary.total) * 100) : 0}%)
                </span>
              </div>
              <div className="text-xs text-slate-600 mt-1">Scores 50% – 74% across assessments</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs font-mono text-slate-500">APPROACHING EXPECTATIONS (AE)</div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
                {cbcSummary.ae}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({cbcSummary.total > 0 ? Math.round((cbcSummary.ae / cbcSummary.total) * 100) : 0}%)
                </span>
              </div>
              <div className="text-xs text-slate-600 mt-1">Targeted remediation recommended</div>
            </div>
          </div>

          {/* Academic Transition Cohorts */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Academic Transition &amp; Supervised Cohort Promotion
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Preparers (Teachers/Admins) cannot self-approve cohort transitions; Principal/School Admin sign-off executes promotion with immutable audit trail.
                </p>
              </div>
              <ArrowRightLeft className="w-4 h-4 text-slate-400" />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Transition Path</th>
                    <th className="py-2.5 px-4">Academic Year</th>
                    <th className="py-2.5 px-4 text-right">Promoted / Cohort</th>
                    <th className="py-2.5 px-4">Prepared By</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Governance Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.academicTransitions.map((batch) => (
                    <tr key={batch.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {batch.fromClassName} &rarr; {batch.toClassName}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">{batch.academicYear}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {batch.promotedCount} / {batch.learnerCount} learners
                      </td>
                      <td className="py-3 px-4 text-slate-600">{batch.preparedBy}</td>
                      <td className="py-3 px-4 font-mono font-semibold">
                        <span
                          className={
                            batch.status === 'COMPLETED' ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          {batch.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {batch.status === 'PENDING_APPROVAL' ? (
                          <button
                            onClick={() => handleApproveTransition(batch.id)}
                            className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap"
                          >
                            Approve Cohort Promotion
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approved by {batch.approvedBy}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
