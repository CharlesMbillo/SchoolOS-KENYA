import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  CloudOff,
  RefreshCw,
  ShieldCheck,
  Users,
  Wifi,
} from 'lucide-react';
import { ApiClientError, apiFetch, formatUtcTime } from '../api/client';
import type {
  Assessment,
  AttendanceCode,
  AttendanceException,
  AttendanceRegister,
  AuthSession,
  Learner,
  School,
  SchoolClass,
  SubjectAttendanceRecord,
} from '../types';

interface QueuedAttendanceMark {
  clientRefId: string;
  registerId: string;
  learnerId: string;
  learnerName: string;
  className: string;
  code: AttendanceCode;
  queuedAt: string;
}

export type PresenceSubTab = 'attendance' | 'subjects' | 'learners' | 'schools';

interface PresenceAcademicsProps {
  session: AuthSession;
  initialTab?: PresenceSubTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface AttendanceOverviewPayload {
  classes: SchoolClass[];
  registers: AttendanceRegister[];
  exceptions: AttendanceException[];
  learners: Learner[];
  subjectAttendance: SubjectAttendanceRecord[];
  assessments: Assessment[];
}

const DEFAULT_SUBJECTS = [
  { code: 'MAT-08', name: 'Mathematics' },
  { code: 'ENG-08', name: 'English & Literature' },
  { code: 'SCI-07', name: 'Integrated Science' },
  { code: 'KIS-08', name: 'Kiswahili' },
];

export function PresenceAcademicsView({
  session,
  initialTab = 'attendance',
  onNotify,
}: PresenceAcademicsProps) {
  const [subTab, setSubTab] = useState<PresenceSubTab>(initialTab);
  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);
  const [attData, setAttData] = useState<AttendanceOverviewPayload | null>(null);
  const [schools, setSchools] = useState<School[]>([]);
  const [learners, setLearners] = useState<Learner[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Exception resolution note
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  // Offline-First Register Simulation & Sync Queue (SAMIS / v1.1 Differentiator)
  const queueStorageKey = `schoolos_offline_att_${session.tenant.id}_${session.user.id}`;
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<QueuedAttendanceMark[]>([]);
  const [syncingQueue, setSyncingQueue] = useState(false);

  // Subject Attendance State
  const [subClassId, setSubClassId] = useState('');
  const [subSubjectCode, setSubSubjectCode] = useState('MAT-08');
  const [subDate, setSubDate] = useState('2026-11-28');
  const [subMarks, setSubMarks] = useState<Record<string, AttendanceCode>>({});
  const [savingSubjectRollCall, setSavingSubjectRollCall] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(queueStorageKey);
      if (raw) {
        setOfflineQueue(JSON.parse(raw) as QueuedAttendanceMark[]);
      } else {
        setOfflineQueue([]);
      }
    } catch {
      setOfflineQueue([]);
    }
  }, [queueStorageKey]);

  function persistQueue(next: QueuedAttendanceMark[]) {
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(queueStorageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }

  // New learner form
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<'FEMALE' | 'MALE'>('FEMALE');
  const [newClassId, setNewClassId] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('AUTH-EVD-2026-NEW');

  // New school form
  const [schoolCode, setSchoolCode] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [schoolCounty, setSchoolCounty] = useState('Kiambu County');

  async function loadAll() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [schoolsRes, learnersRes] = await Promise.all([
        apiFetch<{ items: School[] }>('/api/v1/schools'),
        apiFetch<{ items: Learner[]; classes: SchoolClass[] }>('/api/v1/learners').catch(
          (err) => {
            if (err instanceof ApiClientError && err.status === 403) {
              return { items: [], classes: [], restrictedError: err.apiError };
            }
            throw err;
          }
        ),
      ]);
      setSchools(schoolsRes.items);

      if ('restrictedError' in learnersRes && learnersRes.restrictedError) {
        setErrorMsg(
          `${learnersRes.restrictedError.code}: ${learnersRes.restrictedError.message} (TEST-025 — learner data access denied & audited for ${session.user.roleLabel}).`
        );
        setLoading(false);
        return;
      }

      setLearners(learnersRes.items);
      setClasses(learnersRes.classes);
      if (!newClassId && learnersRes.classes.length > 0) {
        setNewClassId(learnersRes.classes[0].id);
      }
      if (!subClassId && learnersRes.classes.length > 0) {
        setSubClassId(learnersRes.classes[0].id);
      }

      try {
        const att = await apiFetch<AttendanceOverviewPayload>('/api/v1/attendance/overview');
        setAttData(att);
        if (!subClassId && att.classes.length > 0) {
          setSubClassId(att.classes[0].id);
        }
      } catch {
        setAttData(null);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.apiError.code}: ${err.apiError.message}`);
      } else {
        setErrorMsg('Failed to load learner presence & academic workspace.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [session.user.id, session.tenant.id]);

  // Available subjects derived from tenant assessments + Kenyan curriculum defaults
  const subjectCatalog = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of DEFAULT_SUBJECTS) map.set(s.code, s.name);
    for (const a of attData?.assessments ?? []) {
      map.set(a.subjectCode, a.subjectName);
    }
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [attData]);

  // Seed subject attendance draft states from stored records
  useEffect(() => {
    if (!attData || !subClassId) return;
    const clsLearners = attData.learners.filter(
      (l) => l.classId === subClassId && l.enrolmentStatus === 'ACTIVE'
    );
    const next: Record<string, AttendanceCode> = {};
    for (const lrn of clsLearners) {
      const existing = attData.subjectAttendance.find(
        (s) =>
          s.classId === subClassId &&
          s.subjectCode === subSubjectCode &&
          s.sessionDate === subDate &&
          s.learnerId === lrn.id
      );
      next[lrn.id] = existing ? existing.status : 'PRESENT';
    }
    setSubMarks(next);
  }, [attData, subClassId, subSubjectCode, subDate]);

  const subjectReportRows = useMemo(() => {
    if (!attData) return [];
    const grouped = new Map<
      string,
      {
        key: string;
        category: 'Subject Lesson' | 'Daily Register';
        className: string;
        subjectLabel: string;
        date: string;
        total: number;
        present: number;
        late: number;
        authAbsence: number;
        earlyDeparture: number;
      }
    >();

    for (const r of attData.registers) {
      if (r.events.length === 0) continue;
      const key = `reg:${r.id}`;
      const row = {
        key,
        category: 'Daily Register' as const,
        className: r.className,
        subjectLabel: `${r.sessionCode} Roll Call`,
        date: r.sessionDate,
        total: r.events.length,
        present: r.events.filter((e) => e.code === 'PRESENT').length,
        late: r.events.filter((e) => e.code === 'LATE').length,
        authAbsence: r.events.filter((e) => e.code === 'AUTHORISED_ABSENCE').length,
        earlyDeparture: r.events.filter((e) => e.code === 'EARLY_DEPARTURE').length,
      };
      grouped.set(key, row);
    }

    for (const s of attData.subjectAttendance) {
      const key = `sub:${s.classId}:${s.subjectCode}:${s.sessionDate}`;
      const row = grouped.get(key) ?? {
        key,
        category: 'Subject Lesson' as const,
        className: s.className,
        subjectLabel: `${s.subjectCode} · ${s.subjectName}`,
        date: s.sessionDate,
        total: 0,
        present: 0,
        late: 0,
        authAbsence: 0,
        earlyDeparture: 0,
      };
      row.total += 1;
      if (s.status === 'PRESENT') row.present += 1;
      else if (s.status === 'LATE') row.late += 1;
      else if (s.status === 'AUTHORISED_ABSENCE') row.authAbsence += 1;
      else if (s.status === 'EARLY_DEPARTURE') row.earlyDeparture += 1;
      grouped.set(key, row);
    }

    return Array.from(grouped.values());
  }, [attData]);

  async function handleOpenRegister(classId: string) {
    try {
      await apiFetch('/api/v1/attendance/registers', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          sessionDate: '2026-11-28',
          sessionCode: 'MORNING',
        }),
      });
      onNotify('Class register opened for supervised attendance entry.');
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Register denied.';
      onNotify(msg, 'error');
    }
  }

  async function handleMarkLearner(
    registerId: string,
    learnerId: string,
    code: AttendanceCode,
    learnerName?: string,
    className?: string
  ) {
    if (offlineMode) {
      const queuedItem: QueuedAttendanceMark = {
        clientRefId: `OFF-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        registerId,
        learnerId,
        learnerName: learnerName || learnerId,
        className: className || 'Class Register',
        code,
        queuedAt: new Date().toISOString(),
      };
      const filtered = offlineQueue.filter(
        (q) => !(q.registerId === registerId && q.learnerId === learnerId)
      );
      persistQueue([queuedItem, ...filtered]);
      onNotify(
        `Queued ${code} offline for ${queuedItem.learnerName} (${queuedItem.clientRefId}). Ready to sync when online.`
      );
      return;
    }

    try {
      await apiFetch(`/api/v1/attendance/registers/${registerId}/events`, {
        method: 'POST',
        body: JSON.stringify({
          learnerId,
          code,
          note: `Recorded by ${session.user.fullName}`,
        }),
      });
      onNotify(`Recorded ${code} event.`);
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Entry failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleSyncOfflineQueue() {
    if (offlineQueue.length === 0) return;
    setSyncingQueue(true);
    let syncedCount = 0;
    const remaining: QueuedAttendanceMark[] = [];
    try {
      for (const item of [...offlineQueue].reverse()) {
        try {
          await apiFetch(`/api/v1/attendance/registers/${item.registerId}/events`, {
            method: 'POST',
            body: JSON.stringify({
              learnerId: item.learnerId,
              code: item.code,
              note: `Synced offline mark (${item.clientRefId} captured ${item.queuedAt}) by ${session.user.fullName}`,
            }),
          });
          syncedCount += 1;
        } catch {
          remaining.push(item);
        }
      }
      persistQueue(remaining);
      setOfflineMode(false);
      onNotify(
        remaining.length === 0
          ? `Synced ${syncedCount} offline attendance event(s) cleanly with client timestamps.`
          : `Synced ${syncedCount} event(s); ${remaining.length} failed RBAC/validation check.`
      );
      await loadAll();
    } finally {
      setSyncingQueue(false);
    }
  }

  async function handleSaveSubjectRollCall(e: React.FormEvent) {
    e.preventDefault();
    if (!attData || !subClassId) return;
    const clsLearners = attData.learners.filter(
      (l) => l.classId === subClassId && l.enrolmentStatus === 'ACTIVE'
    );
    if (clsLearners.length === 0) {
      onNotify('No active learners scoped in this class for subject roll call.', 'error');
      return;
    }
    const subjectMeta = subjectCatalog.find((s) => s.code === subSubjectCode);
    setSavingSubjectRollCall(true);
    try {
      const entries = clsLearners.map((l) => ({
        learnerId: l.id,
        status: subMarks[l.id] || ('PRESENT' as AttendanceCode),
      }));
      const res = await apiFetch<{ items: SubjectAttendanceRecord[] }>(
        '/api/v1/attendance/subject-events',
        {
          method: 'POST',
          body: JSON.stringify({
            classId: subClassId,
            subjectCode: subSubjectCode,
            subjectName: subjectMeta?.name || subSubjectCode,
            sessionDate: subDate,
            entries,
          }),
        }
      );
      onNotify(
        `Saved ${subjectMeta?.name || subSubjectCode} lesson roll call for ${res.items.length} learner(s).`
      );
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to record subject attendance.';
      onNotify(msg, 'error');
    } finally {
      setSavingSubjectRollCall(false);
    }
  }

  async function handleSubmitRegister(registerId: string) {
    try {
      await apiFetch(`/api/v1/attendance/registers/${registerId}/submit`, {
        method: 'POST',
      });
      onNotify('Register submitted and locked. Further edits create audited amendment requests.');
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Submit failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleResolveException(excId: string) {
    const note = resolutionNotes[excId] || 'Verified with class teacher & guardian evidence.';
    try {
      await apiFetch(`/api/v1/attendance/exceptions/${excId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolutionNote: note }),
      });
      onNotify('Attendance discrepancy resolved by human reviewer.');
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Resolution denied.';
      onNotify(msg, 'error');
    }
  }

  async function handleCreateLearner(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<Learner>('/api/v1/learners', {
        method: 'POST',
        body: JSON.stringify({
          firstName,
          lastName,
          gender,
          classId: newClassId,
          guardianName,
          guardianRelation: 'Parent / Guardian',
          evidenceRef,
        }),
      });
      setFirstName('');
      setLastName('');
      setGuardianName('');
      onNotify(`Enrolled synthetic learner ${created.learnerNumber}.`);
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Enrolment failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleCreateSchool(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<School>('/api/v1/schools', {
        method: 'POST',
        body: JSON.stringify({
          schoolCode,
          name: schoolName,
          level: 'Junior & Senior School',
          county: schoolCounty,
        }),
      });
      setSchoolCode('');
      setSchoolName('');
      onNotify(`Created school ${created.name} (${created.schoolCode}).`);
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Create school failed.';
      onNotify(msg, 'error');
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 space-y-2">
        <div className="text-sm font-semibold text-red-800">
          Child-Sensitive Data Access Denied
        </div>
        <div className="text-xs font-mono text-red-700">{errorMsg}</div>
        <div className="text-xs text-slate-600">
          Per SEC-001, LPA-010, and OPS-010, support/service-desk accounts cannot browse learner records without formal time-bound elevation. Switch to Principal or Teacher to inspect registers.
        </div>
      </div>
    );
  }

  const subjectClassLearners =
    attData?.learners.filter(
      (l) => l.classId === subClassId && l.enrolmentStatus === 'ACTIVE'
    ) ?? [];

  return (
    <div className="space-y-6">
      {/* Safeguarding Charter Notice (LPA-004, LPA-008, DEC-010) */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">
              Child-Safe Presence &amp; Safeguarding Policy:
            </span>{' '}
            Missing register data is never inferred as learner absence (LPA-004). Continuous child GPS, biometrics, facial recognition, and automated accusations are prohibited (DEC-010).
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          {(
            [
              { id: 'attendance', label: 'Registers & Discrepancies' },
              { id: 'subjects', label: 'Subject Attendance & Reports' },
              { id: 'learners', label: 'Learners & Guardians' },
              { id: 'schools', label: 'Schools & Campuses' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setSubTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: SUPERVISED ATTENDANCE & EXCEPTIONS */}
      {subTab === 'attendance' && (
        <div className="space-y-6">
          {!attData ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
              Attendance registers are scoped to Teachers, Principals, School Admins, and DPO Reviewers.
            </div>
          ) : (
            <>
              {/* Offline-First Attendance Queue Toolbar */}
              <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 text-xs">
                  {offlineMode ? (
                    <CloudOff className="w-4 h-4 text-amber-700 shrink-0" />
                  ) : (
                    <Wifi className="w-4 h-4 text-emerald-700 shrink-0" />
                  )}
                  <div>
                    <span className="font-semibold text-slate-900">
                      Offline-First Roll Call Mode:{' '}
                      <span className={offlineMode ? 'text-amber-700' : 'text-emerald-700'}>
                        {offlineMode ? 'OFFLINE QUEUEING ACTIVE' : 'ONLINE'}
                      </span>
                    </span>
                    <div className="text-slate-500 mt-0.5">
                      {offlineQueue.length > 0
                        ? `${offlineQueue.length} mark(s) queued locally with client timestamps — ready to replay with audit trail.`
                        : 'Simulate low-connectivity classrooms: queue attendance marks offline and replay cleanly when signal returns.'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={() => setOfflineMode((v) => !v)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      offlineMode
                        ? 'border-amber-600 bg-amber-50 text-amber-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {offlineMode ? 'Switch Back Online' : 'Simulate Offline Mode'}
                  </button>
                  {offlineQueue.length > 0 && (
                    <button
                      onClick={handleSyncOfflineQueue}
                      disabled={syncingQueue}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>
                        {syncingQueue
                          ? 'Syncing...'
                          : `Sync Queued (${offlineQueue.length})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {attData.classes.map((cls) => {
                  const reg = attData.registers.find((r) => r.classId === cls.id);
                  const classLearners = attData.learners.filter(
                    (l) => l.classId === cls.id && l.enrolmentStatus === 'ACTIVE'
                  );

                  return (
                    <section
                      key={cls.id}
                      className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                        <div>
                          <div className="text-xs font-mono text-slate-500">
                            {cls.code} · Assigned Teacher: {cls.assignedTeacherName}
                          </div>
                          <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                            {cls.name} — Morning Register
                          </h3>
                        </div>
                        <div className="text-xs font-mono font-semibold">
                          {!reg || reg.status === 'MISSING_REGISTER' ? (
                            <span className="text-amber-700">
                              MISSING_REGISTER (Not Absence)
                            </span>
                          ) : reg.status === 'SUBMITTED_LOCKED' ? (
                            <span className="text-emerald-700">SUBMITTED_LOCKED</span>
                          ) : (
                            <span className="text-sky-700">OPEN FOR ENTRY</span>
                          )}
                        </div>
                      </div>

                      {(!reg || reg.status === 'MISSING_REGISTER') && (
                        <div className="space-y-3">
                          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded p-3">
                            Register has not been submitted yet for 2026-11-28. Learners in {cls.name} remain unrecorded rather than marked absent (TEST-015).
                          </div>
                          <button
                            onClick={() => handleOpenRegister(cls.id)}
                            className="px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                          >
                            Open Class Register
                          </button>
                        </div>
                      )}

                      {reg && reg.status !== 'MISSING_REGISTER' && (
                        <div className="space-y-3">
                          {classLearners.length === 0 ? (
                            <div className="text-xs text-slate-500">
                              Your teacher account is not assigned to view learners in {cls.name}.
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-100">
                              {classLearners.map((lrn) => {
                                const latestEvent = [...reg.events]
                                  .reverse()
                                  .find((e) => e.learnerId === lrn.id);
                                const queuedEvent = offlineQueue.find(
                                  (q) => q.registerId === reg.id && q.learnerId === lrn.id
                                );
                                return (
                                  <div
                                    key={lrn.id}
                                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <div>
                                      <div className="text-sm font-medium text-slate-900">
                                        {lrn.firstName} {lrn.lastName}
                                      </div>
                                      <div className="text-xs font-mono text-slate-500">
                                        {lrn.learnerNumber} ·{' '}
                                        {queuedEvent ? (
                                          <span className="text-amber-700 font-semibold">
                                            QUEUED OFFLINE: {queuedEvent.code} ({queuedEvent.clientRefId})
                                          </span>
                                        ) : latestEvent ? (
                                          `${latestEvent.code} (rev ${latestEvent.revision})`
                                        ) : (
                                          'UNRECORDED'
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                      {(
                                        [
                                          'PRESENT',
                                          'LATE',
                                          'AUTHORISED_ABSENCE',
                                          'EARLY_DEPARTURE',
                                        ] as const
                                      ).map((code) => (
                                        <button
                                          key={code}
                                          onClick={() =>
                                            handleMarkLearner(
                                              reg.id,
                                              lrn.id,
                                              code,
                                              `${lrn.firstName} ${lrn.lastName}`,
                                              cls.name
                                            )
                                          }
                                          className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors ${
                                            (queuedEvent?.code ?? latestEvent?.code) === code
                                              ? 'bg-slate-900 text-white border-slate-900'
                                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                          }`}
                                        >
                                          {code === 'AUTHORISED_ABSENCE'
                                            ? 'AUTH_ABS'
                                            : code === 'EARLY_DEPARTURE'
                                              ? 'EARLY_DEP'
                                              : code}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {reg.status === 'OPEN' && (
                            <button
                              onClick={() => handleSubmitRegister(reg.id)}
                              className="w-full py-2 px-4 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
                            >
                              Submit &amp; Lock Supervised Register
                            </button>
                          )}
                          {reg.status === 'SUBMITTED_LOCKED' && (
                            <div className="text-xs text-slate-500">
                              Locked by {reg.submittedBy} at {formatUtcTime(reg.submittedAt)}. Clicking an attendance code appends a revision &amp; creates an amendment exception (TEST-016).
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>

              {/* Attendance Discrepancies & Human Review */}
              <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Attendance Discrepancy &amp; Amendment Queue (LPA-005 / LPA-009)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Every missing register or locked-register amendment requires explicit human review with reason and actor trail.
                    </p>
                  </div>
                  <ClipboardCheck className="w-4 h-4 text-slate-400" />
                </div>
                <div className="divide-y divide-slate-100">
                  {attData.exceptions.length === 0 ? (
                    <div className="p-6 text-sm text-slate-500">No open exceptions.</div>
                  ) : (
                    attData.exceptions.map((exc) => (
                      <div key={exc.id} className="p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500">
                          <span>
                            {exc.className} · {exc.learnerNumber} ({exc.learnerName}) ·{' '}
                            {exc.exceptionType}
                          </span>
                          <span
                            className={
                              exc.status === 'RESOLVED'
                                ? 'text-emerald-700 font-semibold'
                                : 'text-amber-700 font-semibold'
                            }
                          >
                            {exc.status}
                          </span>
                        </div>
                        <div className="text-sm text-slate-800">{exc.reason}</div>
                        <div className="text-xs text-slate-500">
                          Owner: {exc.ownerName} · Evidence: {exc.evidenceRef}
                        </div>
                        {exc.status !== 'RESOLVED' ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={resolutionNotes[exc.id] ?? ''}
                              onChange={(e) =>
                                setResolutionNotes((prev) => ({
                                  ...prev,
                                  [exc.id]: e.target.value,
                                }))
                              }
                              placeholder="Enter human review outcome & evidence..."
                              className="flex-1 min-w-[220px] px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                            />
                            <button
                              onClick={() => handleResolveException(exc.id)}
                              className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                            >
                              Record Human Resolution
                            </button>
                          </div>
                        ) : (
                          <div className="text-xs text-emerald-700">
                            Resolved by {exc.resolvedBy}: {exc.resolutionNote}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* SUBTAB 2: SUBJECT ATTENDANCE & ATTENDANCE REPORTS */}
      {subTab === 'subjects' && (
        <div className="space-y-6">
          {!attData ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
              Subject attendance is scoped to Teachers, Principals, School Admins, and DPO Reviewers.
            </div>
          ) : (
            <>
              {/* Lesson Roll Call Recorder */}
              <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Lesson-Level Subject Attendance Roll Call
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Record per-subject lesson attendance for assigned streams; missing lessons never trigger automated punitive penalties.
                    </p>
                  </div>
                  <BookOpen className="w-4 h-4 text-slate-400" />
                </div>

                <form onSubmit={handleSaveSubjectRollCall}>
                  <div className="px-5 py-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50/40">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Class / Stream
                      </label>
                      <select
                        value={subClassId}
                        onChange={(e) => setSubClassId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        {attData.classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Learning Area / Subject
                      </label>
                      <select
                        value={subSubjectCode}
                        onChange={(e) => setSubSubjectCode(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        {subjectCatalog.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.code} · {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Lesson Date
                      </label>
                      <input
                        type="date"
                        value={subDate}
                        onChange={(e) => setSubDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {subjectClassLearners.length === 0 ? (
                      <div className="p-6 text-xs text-slate-500">
                        Your persona is not assigned to record learners in the selected class.
                      </div>
                    ) : (
                      subjectClassLearners.map((lrn) => {
                        const selectedStatus = subMarks[lrn.id] || 'PRESENT';
                        return (
                          <div
                            key={lrn.id}
                            className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <div className="text-sm font-medium text-slate-900">
                                {lrn.firstName} {lrn.lastName}
                              </div>
                              <div className="text-xs font-mono text-slate-500">
                                {lrn.learnerNumber} · {lrn.className}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  'PRESENT',
                                  'LATE',
                                  'AUTHORISED_ABSENCE',
                                  'EARLY_DEPARTURE',
                                ] as const
                              ).map((code) => (
                                <button
                                  type="button"
                                  key={code}
                                  onClick={() =>
                                    setSubMarks((prev) => ({
                                      ...prev,
                                      [lrn.id]: code,
                                    }))
                                  }
                                  className={`px-2.5 py-1 text-[11px] font-mono rounded border transition-colors ${
                                    selectedStatus === code
                                      ? 'bg-slate-900 text-white border-slate-900'
                                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  {code === 'AUTHORISED_ABSENCE'
                                    ? 'AUTH_ABS'
                                    : code === 'EARLY_DEPARTURE'
                                      ? 'EARLY_DEP'
                                      : code}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {subjectClassLearners.length > 0 && (
                    <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4">
                      <span className="text-xs text-slate-600">
                        Persists batch lesson roll call with strict teacher class assignment validation and audit logging.
                      </span>
                      <button
                        type="submit"
                        disabled={savingSubjectRollCall}
                        className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {savingSubjectRollCall ? 'Saving...' : 'Save Subject Roll Call'}
                      </button>
                    </div>
                  )}
                </form>
              </section>

              {/* Cross-Class & Subject Attendance Summary Report */}
              <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Class &amp; Subject Attendance Summary Report
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live aggregation across daily morning registers and subject lesson roll calls ({attData.subjectAttendance.length} subject entries recorded).
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Type</th>
                        <th className="py-2.5 px-4">Class</th>
                        <th className="py-2.5 px-4">Subject / Session</th>
                        <th className="py-2.5 px-4 text-right">Recorded</th>
                        <th className="py-2.5 px-4 text-right">Present</th>
                        <th className="py-2.5 px-4 text-right">Late</th>
                        <th className="py-2.5 px-4 text-right">Auth. Absence</th>
                        <th className="py-2.5 px-4 text-right">Presence Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {subjectReportRows.map((row) => {
                        const rate =
                          row.total > 0
                            ? Math.round(((row.present + row.late) / row.total) * 100)
                            : 0;
                        return (
                          <tr key={row.key} className="hover:bg-slate-50/60">
                            <td className="py-2.5 px-4 font-mono text-slate-600">{row.date}</td>
                            <td className="py-2.5 px-4 font-mono text-slate-500">{row.category}</td>
                            <td className="py-2.5 px-4 font-medium text-slate-900">{row.className}</td>
                            <td className="py-2.5 px-4 text-slate-700">{row.subjectLabel}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.total}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                              {row.present}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                              {row.late}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {row.authAbsence}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {rate}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* SUBTAB 3: LEARNER & GUARDIAN DIRECTORY */}
      {subTab === 'learners' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Tenant-Scoped Learner &amp; Verified Guardian Directory
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Synthetic learner records with explicit enrolment state separate from attendance.
                </p>
              </div>
              <Users className="w-4 h-4 text-slate-400" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Learner</th>
                    <th className="py-2.5 px-4">Class</th>
                    <th className="py-2.5 px-4">Enrolment</th>
                    <th className="py-2.5 px-4">Verified Guardian &amp; Authority</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {learners.map((lrn) => (
                    <tr key={lrn.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-sm text-slate-900">
                          {lrn.firstName} {lrn.lastName}
                        </div>
                        <div className="font-mono text-slate-500">
                          {lrn.learnerNumber} · {lrn.gender}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{lrn.className}</td>
                      <td className="py-3 px-4 font-mono font-semibold">
                        <span
                          className={
                            lrn.enrolmentStatus === 'ACTIVE'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {lrn.enrolmentStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {lrn.guardians.map((g) => (
                          <div key={g.guardianId}>
                            <span className="font-medium text-slate-800">{g.fullName}</span> ({g.relationship}) · {g.authorityStatus} ·{' '}
                            <span className="font-mono">{g.evidenceRef}</span>
                          </div>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Enrol Synthetic Learner (LRN-001)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Requires school/admin role and guardian authority evidence reference.
              </p>
            </div>
            <form onSubmit={handleCreateLearner} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newClassId}
                  onChange={(e) => setNewClassId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'FEMALE' | 'MALE')}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="Verified guardian full name"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <input
                type="text"
                required
                value={evidenceRef}
                onChange={(e) => setEvidenceRef(e.target.value)}
                placeholder="Authority evidence ref"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
              <button
                type="submit"
                className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
              >
                Create Enrolment
              </button>
            </form>
          </section>
        </div>
      )}

      {/* SUBTAB 4: SCHOOLS & CAMPUSES */}
      {subTab === 'schools' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            {schools.map((sch) => (
              <div key={sch.id} className="p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {sch.schoolCode} · {sch.county} · {sch.activeTerm.termName}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                      {sch.name}
                    </h3>
                  </div>
                  <Building2 className="w-4 h-4 text-slate-400" />
                </div>
                <div className="text-xs text-slate-600">{sch.level}</div>
                <div className="text-xs text-slate-500 pt-1">
                  Campuses:{' '}
                  {sch.campuses.map((c) => `${c.name} (${c.code})`).join(' · ')}
                </div>
              </div>
            ))}
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Add School in Tenant (ADM-001)
            </h3>
            <form onSubmit={handleCreateSchool} className="space-y-3">
              <input
                type="text"
                required
                value={schoolCode}
                onChange={(e) => setSchoolCode(e.target.value)}
                placeholder="School Code (e.g. ARA-KBU-02)"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="School Name"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <input
                type="text"
                required
                value={schoolCounty}
                onChange={(e) => setSchoolCounty(e.target.value)}
                placeholder="County"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <button
                type="submit"
                className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
              >
                Create School Profile
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
