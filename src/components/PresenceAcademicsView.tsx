import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  FileUp,
  Info,
  RefreshCw,
  ShieldAlert,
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
  ClearanceRecord,
  Learner,
  School,
  SchoolClass,
  SubjectAttendanceRecord,
  TermAttendanceDayRecord,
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

export type PresenceSubTab = 'attendance' | 'subjects' | 'learners' | 'clearance' | 'schools';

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
  termHeatmap?: TermAttendanceDayRecord[];
}

type CalendarMetric = 'absenteeism' | 'late' | 'disrupted';

interface CalendarDayCell {
  key: string;
  classId: string;
  className: string;
  classCode: string;
  sessionDate: string;
  dateObj: Date;
  termWeek: number;
  weekKey: string;
  weekday: string;
  monthLabel: string;
  registerStatus: 'SUBMITTED_LOCKED' | 'OPEN' | 'MISSING_REGISTER';
  presentCount: number;
  lateCount: number;
  authorisedAbsenceCount: number;
  earlyDepartureCount: number;
  recordedCount: number;
  ratePct: number | null;
  contextNote?: string;
}

const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const parseIsoUtcDate = d3.utcParse('%Y-%m-%d');
const formatUtcMonthShort = d3.utcFormat('%b');
const formatUtcDayTitle = d3.utcFormat('%a, %b %d');
const formatUtcWeekIndex = d3.utcFormat('%Y-%m-%d');

function computeCalendarMetricPct(
  metric: CalendarMetric,
  lateCount: number,
  authorisedAbsenceCount: number,
  earlyDepartureCount: number,
  recordedCount: number,
  isMissing: boolean
): number | null {
  if (isMissing || recordedCount <= 0) return null;
  if (metric === 'absenteeism') {
    return Number(
      (((authorisedAbsenceCount + earlyDepartureCount) / recordedCount) * 100).toFixed(1)
    );
  }
  if (metric === 'late') {
    return Number(((lateCount / recordedCount) * 100).toFixed(1));
  }
  return Number(
    (((authorisedAbsenceCount + earlyDepartureCount + lateCount) / recordedCount) * 100).toFixed(1)
  );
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

  // D3 Calendar Heatmap State
  const [heatmapClassFilter, setHeatmapClassFilter] = useState<string>('ALL');
  const [heatmapMetric, setHeatmapMetric] = useState<CalendarMetric>('absenteeism');
  const [hoveredCalCell, setHoveredCalCell] = useState<CalendarDayCell | null>(null);
  const [selectedCalCell, setSelectedCalCell] = useState<CalendarDayCell | null>(null);
  const [calendarWidth, setCalendarWidth] = useState<number>(880);
  const calendarWrapRef = useRef<HTMLDivElement | null>(null);
  const calendarSvgRef = useRef<SVGSVGElement | null>(null);
  const calendarLegendRef = useRef<SVGSVGElement | null>(null);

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

  // Bulk CSV Import & Student Exit Clearance
  const [clearances, setClearances] = useState<ClearanceRecord[]>([]);
  const [csvText, setCsvText] = useState(
    'firstName,lastName,gender,guardianName,evidenceRef\nImani,Ouma,FEMALE,Grace Ouma,CSV-ADM-2026-11'
  );
  const [bulkClassId, setBulkClassId] = useState('');
  const [clrLearnerId, setClrLearnerId] = useState('');
  const [clrExitType, setClrExitType] = useState<ClearanceRecord['exitType']>('TRANSFER');
  const [clrReason, setClrReason] = useState('Parent work relocation to Mombasa');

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
      if (!bulkClassId && learnersRes.classes.length > 0) {
        setBulkClassId(learnersRes.classes[0].id);
      }
      if (!clrLearnerId && learnersRes.items.length > 0) {
        setClrLearnerId(learnersRes.items[0].id);
      }
      if (!subClassId && learnersRes.classes.length > 0) {
        setSubClassId(learnersRes.classes[0].id);
      }

      try {
        const [att, clr] = await Promise.all([
          apiFetch<AttendanceOverviewPayload>('/api/v1/attendance/overview'),
          apiFetch<{ clearances: ClearanceRecord[] }>('/api/v1/learners/admissions-clearance').catch(
            () => ({ clearances: [] as ClearanceRecord[] })
          ),
        ]);
        setAttData(att);
        setClearances(clr.clearances);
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

  // Transform /api/v1/attendance/overview into calendar-style D3 dataset
  const calendarModel = useMemo(() => {
    if (!attData) {
      return {
        scopedClasses: [] as SchoolClass[],
        weekKeys: [] as string[],
        weekLabels: new Map<string, string>(),
        monthMarkers: [] as Array<{ weekKey: string; label: string }>,
        weekdays: [] as string[],
        cells: [] as CalendarDayCell[],
        classAverages: new Map<string, number | null>(),
        highestClassName: '—',
        highestClassAvg: null as number | null,
        peakDay: null as CalendarDayCell | null,
        missingRegisterCount: 0,
      };
    }

    const baseDays = new Map<string, TermAttendanceDayRecord>();
    for (const d of attData.termHeatmap ?? []) {
      baseDays.set(`${d.classId}::${d.sessionDate}`, { ...d });
    }

    const classById = new Map(attData.classes.map((c) => [c.id, c]));
    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const week1Origin = parseIsoUtcDate('2026-08-31')!;

    // Also merge live registers from /api/v1/attendance/overview directly so roll-call edits reflect immediately
    for (const reg of attData.registers) {
      const cls = classById.get(reg.classId);
      const latest = new Map<string, AttendanceCode>();
      for (const ev of reg.events) latest.set(ev.learnerId, ev.code);

      let present = 0;
      let late = 0;
      let authAbs = 0;
      let earlyDep = 0;
      for (const code of latest.values()) {
        if (code === 'PRESENT') present += 1;
        else if (code === 'LATE') late += 1;
        else if (code === 'AUTHORISED_ABSENCE') authAbs += 1;
        else if (code === 'EARLY_DEPARTURE') earlyDep += 1;
      }

      const recorded = present + late + authAbs + earlyDep;
      const dt = parseIsoUtcDate(reg.sessionDate) ?? new Date(`${reg.sessionDate}T00:00:00Z`);
      const termWeek = Math.max(1, d3.utcMonday.count(week1Origin, dt) + 1);
      const weekday = weekdayNames[dt.getUTCDay()];
      const isMissing = reg.status === 'MISSING_REGISTER' || recorded === 0;

      baseDays.set(`${reg.classId}::${reg.sessionDate}`, {
        tenantId: session.tenant.id,
        classId: reg.classId,
        className: reg.className,
        classCode: cls?.code ?? reg.className,
        sessionDate: reg.sessionDate,
        termWeek,
        weekday,
        registerStatus: reg.status,
        presentCount: present,
        lateCount: late,
        authorisedAbsenceCount: authAbs,
        earlyDepartureCount: earlyDep,
        recordedCount: recorded,
        cohortSize: cls?.learnerCount ?? recorded,
        absenteeismRatePct: isMissing
          ? null
          : Number((((authAbs + earlyDep) / recorded) * 100).toFixed(1)),
        contextNote:
          reg.status === 'MISSING_REGISTER'
            ? 'Unsubmitted register — excluded from absence rate (LPA-004)'
            : `Live ${reg.sessionCode.toLowerCase()} register (${reg.status.replace('_', ' ')})`,
      });
    }

    const allDays = Array.from(baseDays.values());
    const scopedClasses =
      heatmapClassFilter === 'ALL'
        ? attData.classes
        : attData.classes.filter((c) => c.id === heatmapClassFilter);
    const activeClassIds = new Set(scopedClasses.map((c) => c.id));

    const hasSaturday = allDays.some((d) => d.weekday === 'Sat');
    const weekdays = WEEKDAY_ORDER.filter((w) => w !== 'Sat' || hasSaturday);

    const cells: CalendarDayCell[] = [];
    const weekNumToDates = new Map<number, string[]>();

    for (const d of allDays) {
      const dateObj = parseIsoUtcDate(d.sessionDate) ?? new Date(`${d.sessionDate}T00:00:00Z`);
      const weekDates = weekNumToDates.get(d.termWeek) ?? [];
      weekDates.push(formatUtcWeekIndex(dateObj));
      weekNumToDates.set(d.termWeek, weekDates);

      if (!activeClassIds.has(d.classId)) continue;
      const isMissing = d.registerStatus === 'MISSING_REGISTER' || d.recordedCount === 0;
      const weekKey = `W${String(d.termWeek).padStart(2, '0')}`;

      cells.push({
        key: `${d.classId}::${d.sessionDate}`,
        classId: d.classId,
        className: d.className,
        classCode: d.classCode,
        sessionDate: d.sessionDate,
        dateObj,
        termWeek: d.termWeek,
        weekKey,
        weekday: d.weekday,
        monthLabel: formatUtcMonthShort(dateObj),
        registerStatus: d.registerStatus,
        presentCount: d.presentCount,
        lateCount: d.lateCount,
        authorisedAbsenceCount: d.authorisedAbsenceCount,
        earlyDepartureCount: d.earlyDepartureCount,
        recordedCount: d.recordedCount,
        ratePct: computeCalendarMetricPct(
          heatmapMetric,
          d.lateCount,
          d.authorisedAbsenceCount,
          d.earlyDepartureCount,
          d.recordedCount,
          isMissing
        ),
        contextNote: d.contextNote,
      });
    }

    const sortedWeekNums = Array.from(weekNumToDates.keys()).sort((a, b) => a - b);
    const weekKeys = sortedWeekNums.map((w) => `W${String(w).padStart(2, '0')}`);
    const weekLabels = new Map<string, string>();
    const monthMarkers: Array<{ weekKey: string; label: string }> = [];
    let lastSeenMonth = '';

    for (const w of sortedWeekNums) {
      const wkKey = `W${String(w).padStart(2, '0')}`;
      weekLabels.set(wkKey, `W${w}`);
      const firstDateStr = (weekNumToDates.get(w) ?? []).sort()[0];
      if (firstDateStr) {
        const dt = parseIsoUtcDate(firstDateStr);
        if (dt) {
          const monthText = formatUtcMonthShort(dt);
          if (monthText !== lastSeenMonth) {
            monthMarkers.push({ weekKey: wkKey, label: monthText });
            lastSeenMonth = monthText;
          }
        }
      }
    }

    // D3 rollup across classes to compute term-long class averages
    const byClassRollup = d3.rollup(
      cells,
      (grp) => {
        const recorded = d3.sum(grp, (c) => (c.ratePct === null ? 0 : c.recordedCount));
        const late = d3.sum(grp, (c) => (c.ratePct === null ? 0 : c.lateCount));
        const authAbs = d3.sum(grp, (c) => (c.ratePct === null ? 0 : c.authorisedAbsenceCount));
        const earlyDep = d3.sum(grp, (c) => (c.ratePct === null ? 0 : c.earlyDepartureCount));
        return computeCalendarMetricPct(
          heatmapMetric,
          late,
          authAbs,
          earlyDep,
          recorded,
          recorded === 0
        );
      },
      (c) => c.classId
    );

    let highestClassName = '—';
    let highestClassAvg: number | null = null;
    for (const cls of scopedClasses) {
      const avg = byClassRollup.get(cls.id) ?? null;
      if (avg !== null && (highestClassAvg === null || avg > highestClassAvg)) {
        highestClassAvg = avg;
        highestClassName = cls.name;
      }
    }

    let peakDay: CalendarDayCell | null = null;
    let missingRegisterCount = 0;
    for (const c of cells) {
      if (c.registerStatus === 'MISSING_REGISTER' || c.recordedCount === 0) {
        missingRegisterCount += 1;
      }
      if (c.ratePct !== null && (!peakDay || (peakDay.ratePct ?? -1) < c.ratePct)) {
        peakDay = c;
      }
    }

    return {
      scopedClasses,
      weekKeys,
      weekLabels,
      monthMarkers,
      weekdays,
      cells,
      classAverages: byClassRollup,
      highestClassName,
      highestClassAvg,
      peakDay,
      missingRegisterCount,
    };
  }, [attData, heatmapClassFilter, heatmapMetric, session.tenant.id]);

  // Measure calendar container width via ResizeObserver
  useEffect(() => {
    const el = calendarWrapRef.current;
    if (!el) return;
    const syncWidth = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) setCalendarWidth(next);
    };
    syncWidth();
    const ro = new ResizeObserver(syncWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [attData, subTab]);

  // Render D3 calendar-style heatmap SVG directly inside PresenceAcademicsView
  useEffect(() => {
    const svgEl = calendarSvgRef.current;
    if (
      !svgEl ||
      subTab !== 'attendance' ||
      calendarModel.scopedClasses.length === 0 ||
      calendarModel.weekKeys.length === 0
    ) {
      return;
    }

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const maxDomain = heatmapMetric === 'disrupted' ? 32 : heatmapMetric === 'late' ? 16 : 25;
    const isSingleClass = calendarModel.scopedClasses.length === 1;
    const margin = {
      top: 40,
      right: 72,
      bottom: 12,
      left: Math.min(172, Math.max(136, Math.floor(calendarWidth * 0.19))),
    };

    const minColStep = isSingleClass ? 46 : 36;
    const innerWidth = Math.max(
      calendarWidth - margin.left - margin.right,
      calendarModel.weekKeys.length * minColStep
    );
    const dayCellHeight = isSingleClass ? 28 : 19;
    const dayPadding = 3;
    const facetHeaderHeight = 20;
    const facetGap = 16;
    const facetBodyHeight =
      calendarModel.weekdays.length * (dayCellHeight + dayPadding) - dayPadding;
    const facetBlockHeight = facetHeaderHeight + facetBodyHeight;
    const innerHeight =
      calendarModel.scopedClasses.length * facetBlockHeight +
      Math.max(0, calendarModel.scopedClasses.length - 1) * facetGap;

    const totalWidth = innerWidth + margin.left + margin.right;
    const totalHeight = innerHeight + margin.top + margin.bottom;

    svg
      .attr('width', totalWidth)
      .attr('height', totalHeight)
      .attr('viewBox', `0 0 ${totalWidth} ${totalHeight}`)
      .style('display', 'block');

    // LPA-004 hatch pattern for unsubmitted / missing registers
    const defs = svg.append('defs');
    const pattern = defs
      .append('pattern')
      .attr('id', 'presence-calendar-missing-hatch')
      .attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 7)
      .attr('height', 7)
      .attr('patternTransform', 'rotate(45)');

    pattern.append('rect').attr('width', 7).attr('height', 7).attr('fill', '#f8fafc');
    pattern
      .append('line')
      .attr('x1', 0)
      .attr('y1', 0)
      .attr('x2', 0)
      .attr('y2', 7)
      .attr('stroke', '#cbd5e1')
      .attr('stroke-width', 2);

    const colorScale = d3
      .scaleSequential<string>()
      .domain([0, maxDomain])
      .interpolator(
        heatmapMetric === 'late'
          ? d3.interpolateRgbBasis(['#f8fafc', '#e0f2fe', '#38bdf8', '#0284c7', '#1e3a8a'])
          : d3.interpolateRgbBasis(['#f8fafc', '#fef3c7', '#f59e0b', '#dc2626', '#7f1d1d'])
      )
      .clamp(true);

    const xScale = d3
      .scaleBand<string>()
      .domain(calendarModel.weekKeys)
      .range([0, innerWidth])
      .padding(0.12);

    const root = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Month labels above week columns (calendar-style header)
    root
      .selectAll('text.cal-month-label')
      .data(calendarModel.monthMarkers)
      .enter()
      .append('text')
      .attr('class', 'cal-month-label')
      .attr('x', (m) => xScale(m.weekKey) ?? 0)
      .attr('y', -24)
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '11px')
      .style('font-weight', '700')
      .style('fill', '#0f172a')
      .text((m) => `${m.label} 2026`);

    // Term Week ticks via D3 axisTop
    const xAxis = d3
      .axisTop(xScale)
      .tickSize(0)
      .tickPadding(6)
      .tickFormat((wkKey) => calendarModel.weekLabels.get(wkKey) ?? wkKey);

    const xAxisG = root.append('g').call(xAxis);
    xAxisG.select('.domain').remove();
    xAxisG
      .selectAll('text')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '10px')
      .style('font-weight', '600')
      .style('fill', '#64748b');

    root
      .append('text')
      .attr('x', innerWidth + 14)
      .attr('y', -7)
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '10px')
      .style('font-weight', '600')
      .style('fill', '#64748b')
      .text('TERM AVG');

    const cellsByClass = d3.group(calendarModel.cells, (c) => c.classId);

    calendarModel.scopedClasses.forEach((cls, facetIndex) => {
      const topY = facetIndex * (facetBlockHeight + facetGap);
      const facetG = root.append('g').attr('transform', `translate(0,${topY})`);

      // Subtle divider between class calendars
      if (facetIndex > 0) {
        facetG
          .append('line')
          .attr('x1', -margin.left)
          .attr('x2', innerWidth + margin.right - 8)
          .attr('y1', -facetGap / 2)
          .attr('y2', -facetGap / 2)
          .attr('stroke', '#f1f5f9')
          .attr('stroke-width', 1);
      }

      // Class Facet Title + Code
      facetG
        .append('text')
        .attr('x', -margin.left)
        .attr('y', 12)
        .style('font-size', '12px')
        .style('font-weight', '700')
        .style('fill', '#0f172a')
        .text(cls.name);

      facetG
        .append('text')
        .attr('x', 0)
        .attr('y', 12)
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '10px')
        .style('fill', '#64748b')
        .text(`${cls.code} · Teacher: ${cls.assignedTeacherName}`);

      const yScale = d3
        .scaleBand<string>()
        .domain(calendarModel.weekdays)
        .range([facetHeaderHeight, facetHeaderHeight + facetBodyHeight])
        .padding(0.14);

      const yAxis = d3.axisLeft(yScale).tickSize(0).tickPadding(8);
      const yAxisG = facetG.append('g').call(yAxis);
      yAxisG.select('.domain').remove();
      yAxisG
        .selectAll('text')
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '10px')
        .style('fill', '#64748b');

      // Right-hand Class Term Avg KPI
      const clsAvg = calendarModel.classAverages.get(cls.id) ?? null;
      facetG
        .append('text')
        .attr('x', innerWidth + 14)
        .attr('y', facetHeaderHeight + facetBodyHeight / 2 + 4)
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '12px')
        .style('font-weight', '700')
        .style('fill', () => {
          if (clsAvg === null) return '#94a3b8';
          return clsAvg >= 12 ? '#b91c1c' : clsAvg >= 6 ? '#b45309' : '#0f172a';
        })
        .text(clsAvg === null ? '—' : `${clsAvg.toFixed(1)}%`);

      const classCells = cellsByClass.get(cls.id) ?? [];
      const bw = xScale.bandwidth();
      const bh = yScale.bandwidth();

      const cellGroups = facetG
        .selectAll<SVGGElement, CalendarDayCell>('g.cal-day-cell')
        .data(classCells, (d) => d.key)
        .enter()
        .append('g')
        .attr('class', 'cal-day-cell')
        .attr(
          'transform',
          (d) => `translate(${xScale(d.weekKey) ?? 0},${yScale(d.weekday) ?? 0})`
        )
        .style('cursor', 'pointer');

      cellGroups
        .append('rect')
        .attr('width', bw)
        .attr('height', bh)
        .attr('rx', 3)
        .attr('ry', 3)
        .attr('fill', (d) =>
          d.ratePct === null ? 'url(#presence-calendar-missing-hatch)' : colorScale(d.ratePct)
        )
        .attr('stroke', (d) => {
          if (selectedCalCell?.key === d.key) return '#0f172a';
          if (d.ratePct === null) return '#cbd5e1';
          return '#e2e8f0';
        })
        .attr('stroke-width', (d) => (selectedCalCell?.key === d.key ? 2 : 1))
        .attr('stroke-dasharray', (d) =>
          d.ratePct === null && selectedCalCell?.key !== d.key ? '3,2' : null
        );

      if (isSingleClass && bw >= 34 && bh >= 18) {
        cellGroups
          .append('text')
          .attr('x', bw / 2)
          .attr('y', bh / 2 + 3.5)
          .attr('text-anchor', 'middle')
          .style('pointer-events', 'none')
          .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
          .style('font-size', '10px')
          .style('font-weight', '600')
          .style('fill', (d) => {
            if (d.ratePct === null) return '#64748b';
            return d.ratePct >= maxDomain * 0.52 ? '#ffffff' : '#1e293b';
          })
          .text((d) => (d.ratePct === null ? 'UNREC' : `${Math.round(d.ratePct)}%`));
      }

      cellGroups
        .on('mouseenter', function (_event: MouseEvent, d) {
          d3.select(this)
            .select('rect')
            .attr('stroke', '#0f172a')
            .attr('stroke-width', 2)
            .attr('stroke-dasharray', null);
          setHoveredCalCell(d);
        })
        .on('mouseleave', function (_event: MouseEvent, d) {
          const isSel = selectedCalCell?.key === d.key;
          d3.select(this)
            .select('rect')
            .attr('stroke', isSel ? '#0f172a' : d.ratePct === null ? '#cbd5e1' : '#e2e8f0')
            .attr('stroke-width', isSel ? 2 : 1)
            .attr('stroke-dasharray', d.ratePct === null && !isSel ? '3,2' : null);
          setHoveredCalCell(null);
        })
        .on('click', (_event: MouseEvent, d) => {
          setSelectedCalCell((prev) => (prev?.key === d.key ? null : d));
        });
    });

    // Render D3 continuous gradient legend
    const legendEl = calendarLegendRef.current;
    if (legendEl) {
      const lSvg = d3.select(legendEl);
      lSvg.selectAll('*').remove();
      const lW = 220;
      const lH = 26;
      const barW = 186;
      const barH = 8;
      const padL = 14;
      lSvg.attr('width', lW).attr('height', lH).attr('viewBox', `0 0 ${lW} ${lH}`);

      const gradId = `presence-cal-legend-${heatmapMetric}`;
      const lDefs = lSvg.append('defs');
      const lGrad = lDefs
        .append('linearGradient')
        .attr('id', gradId)
        .attr('x1', '0%')
        .attr('x2', '100%')
        .attr('y1', '0%')
        .attr('y2', '0%');

      const stops =
        heatmapMetric === 'late'
          ? [
              { offset: '0%', color: '#f8fafc' },
              { offset: '25%', color: '#e0f2fe' },
              { offset: '55%', color: '#38bdf8' },
              { offset: '80%', color: '#0284c7' },
              { offset: '100%', color: '#1e3a8a' },
            ]
          : [
              { offset: '0%', color: '#f8fafc' },
              { offset: '25%', color: '#fef3c7' },
              { offset: '55%', color: '#f59e0b' },
              { offset: '80%', color: '#dc2626' },
              { offset: '100%', color: '#7f1d1d' },
            ];
      for (const s of stops) {
        lGrad.append('stop').attr('offset', s.offset).attr('stop-color', s.color);
      }

      lSvg
        .append('rect')
        .attr('x', padL)
        .attr('y', 2)
        .attr('width', barW)
        .attr('height', barH)
        .attr('rx', 2)
        .attr('fill', `url(#${gradId})`)
        .attr('stroke', '#cbd5e1')
        .attr('stroke-width', 0.8);

      const lScale = d3.scaleLinear().domain([0, maxDomain]).range([0, barW]);
      const lAxis = d3
        .axisBottom(lScale)
        .tickValues([
          0,
          Math.round(maxDomain * 0.25),
          Math.round(maxDomain * 0.5),
          Math.round(maxDomain * 0.75),
          maxDomain,
        ])
        .tickSize(3)
        .tickFormat((v) => (Number(v) === maxDomain ? `${v}%+` : `${v}%`));

      const lAxisG = lSvg
        .append('g')
        .attr('transform', `translate(${padL},${barH + 2})`)
        .call(lAxis);
      lAxisG.select('.domain').remove();
      lAxisG
        .selectAll('text')
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '9px')
        .style('fill', '#64748b');
    }
  }, [calendarModel, calendarWidth, heatmapMetric, selectedCalCell, subTab]);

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

  async function handleBulkImportCsv(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ importedCount: number }>('/api/v1/learners/bulk-import', {
        method: 'POST',
        body: JSON.stringify({
          csvText,
          defaultClassId: bulkClassId,
        }),
      });
      onNotify(`Bulk imported ${res.importedCount} learner record(s) cleanly.`);
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Bulk CSV import failed.';
      onNotify(msg, 'error');
    }
  }

  async function handleCreateClearance(e: React.FormEvent) {
    e.preventDefault();
    try {
      const rec = await apiFetch<ClearanceRecord>('/api/v1/learners/clearance', {
        method: 'POST',
        body: JSON.stringify({
          learnerId: clrLearnerId,
          exitType: clrExitType,
          reason: clrReason,
        }),
      });
      onNotify(`Initiated ${rec.exitType} clearance checklist for ${rec.learnerName}.`);
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Failed to create clearance.';
      onNotify(msg, 'error');
    }
  }

  async function handleClearanceSignoff(
    clearanceId: string,
    department: 'financeCleared' | 'libraryCleared' | 'boardingCleared' | 'storesCleared'
  ) {
    try {
      const rec = await apiFetch<ClearanceRecord>(
        `/api/v1/learners/clearance/${clearanceId}/signoff`,
        {
          method: 'POST',
          body: JSON.stringify({ department }),
        }
      );
      onNotify(
        rec.status === 'CLEARED'
          ? `Completed full exit clearance for ${rec.learnerName} (${rec.certificateRef}).`
          : `Signed off ${department.replace('Cleared', '')} clearance for ${rec.learnerName}.`
      );
      await loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Sign-off blocked.';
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
              { id: 'clearance', label: 'Bulk CSV & Exit Clearance' },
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

              {/* Calendar-Style Term Attendance & Absenteeism Heatmap (D3) */}
              {(attData.termHeatmap?.length ?? 0) > 0 && (
                <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <CalendarDays className="w-4 h-4 text-slate-500 shrink-0" />
                        <h3 className="text-sm font-semibold text-slate-900">
                          Academic Term Attendance Calendar Heatmap (
                          {schools[0]?.activeTerm?.termName || 'Term 3 — 2026'})
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        D3 calendar matrix (Weeks 1–13 × Mon–Fri school days) highlighting cross-class absenteeism spikes and recurring weekday patterns. Missing registers stay unrecorded (LPA-004).
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={heatmapClassFilter}
                        onChange={(e) => {
                          setHeatmapClassFilter(e.target.value);
                          setSelectedCalCell(null);
                          setHoveredCalCell(null);
                        }}
                        aria-label="Filter heatmap by class"
                        className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-800"
                      >
                        <option value="ALL">All Classes (Side-by-Side Calendar)</option>
                        {attData.classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                        {(
                          [
                            { id: 'absenteeism', label: 'Absenteeism' },
                            { id: 'late', label: 'Late Arrivals' },
                            { id: 'disrupted', label: 'All Disrupted' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setHeatmapMetric(opt.id);
                              setSelectedCalCell(null);
                            }}
                            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                              heatmapMetric === opt.id
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Term Pattern Summary Strip */}
                  <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/50 text-xs">
                    <div className="px-5 py-3">
                      <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wide">
                        Highest Term Average
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {calendarModel.highestClassName}
                        </span>
                        <span className="font-mono font-bold text-amber-700 tabular-nums">
                          {calendarModel.highestClassAvg !== null
                            ? `${calendarModel.highestClassAvg.toFixed(1)}%`
                            : '—'}
                        </span>
                      </div>
                    </div>
                    <div className="px-5 py-3">
                      <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wide">
                        Peak Day in View
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-slate-900 truncate">
                          {calendarModel.peakDay
                            ? `${calendarModel.peakDay.classCode} · ${formatUtcDayTitle(calendarModel.peakDay.dateObj)}`
                            : '—'}
                        </span>
                        <span className="font-mono font-bold text-red-700 tabular-nums shrink-0">
                          {calendarModel.peakDay?.ratePct !== null && calendarModel.peakDay
                            ? `${calendarModel.peakDay.ratePct.toFixed(1)}%`
                            : '—'}
                        </span>
                      </div>
                    </div>
                    <div className="px-5 py-3">
                      <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wide">
                        Missing Registers (LPA-004)
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-between gap-2">
                        <span className="text-slate-700">Never inferred as absence</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {calendarModel.missingRegisterCount} session(s)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* D3 Calendar Canvas */}
                  <div className="px-5 pt-4 pb-3">
                    <div ref={calendarWrapRef} className="w-full overflow-x-auto pb-1">
                      <svg
                        ref={calendarSvgRef}
                        role="img"
                        aria-label="D3 calendar-style term attendance heatmap across school classes"
                      />
                    </div>

                    {/* Live Hover / Inspection Readout Strip */}
                    {(() => {
                      const activeDay = hoveredCalCell ?? selectedCalCell;
                      return (
                        <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
                          {activeDay ? (
                            <>
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-900">
                                    {activeDay.className} ({activeDay.classCode})
                                  </span>
                                  <span className="font-mono text-slate-500">
                                    · {formatUtcDayTitle(activeDay.dateObj)} (Wk {activeDay.termWeek})
                                  </span>
                                  {activeDay.registerStatus === 'MISSING_REGISTER' && (
                                    <span className="inline-flex items-center gap-1 font-mono text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                                      <ShieldAlert className="w-3 h-3" />
                                      MISSING_REGISTER
                                    </span>
                                  )}
                                </div>
                                {activeDay.recordedCount > 0 ? (
                                  <div className="font-mono text-slate-600">
                                    Present: {activeDay.presentCount} · Auth. Absence:{' '}
                                    <span className="font-semibold text-red-700">
                                      {activeDay.authorisedAbsenceCount}
                                    </span>{' '}
                                    · Early Dep.: {activeDay.earlyDepartureCount} · Late:{' '}
                                    {activeDay.lateCount} · Recorded Cohort: {activeDay.recordedCount}
                                    {activeDay.contextNote ? ` · ${activeDay.contextNote}` : ''}
                                  </div>
                                ) : (
                                  <div className="text-amber-800">
                                    Register not submitted on {activeDay.sessionDate} — learners remain unrecorded per LPA-004.
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                  {activeDay.ratePct === null
                                    ? 'UNREC'
                                    : `${activeDay.ratePct.toFixed(1)}%`}
                                </div>
                                {selectedCalCell && !hoveredCalCell && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCalCell(null)}
                                    className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 text-slate-700 rounded hover:bg-white"
                                  >
                                    Clear Pin
                                  </button>
                                )}
                              </div>
                            </>
                          ) : (
                            <div className="flex items-center gap-2 text-slate-500">
                              <Info className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Hover or click any calendar day tile to inspect daily attendance counts, weekday patterns, and safeguard notes.
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* D3 Continuous Color Legend & LPA-004 Hatch Key */}
                    <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-600">
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-500">Scale:</span>
                          <svg ref={calendarLegendRef} aria-label="Calendar heatmap intensity legend" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true" className="shrink-0">
                            <defs>
                              <pattern
                                id="presence-cal-legend-hatch"
                                patternUnits="userSpaceOnUse"
                                width="6"
                                height="6"
                                patternTransform="rotate(45)"
                              >
                                <rect width="6" height="6" fill="#f8fafc" />
                                <line x1="0" y1="0" x2="0" y2="6" stroke="#cbd5e1" strokeWidth="2" />
                              </pattern>
                            </defs>
                            <rect
                              x="0.5"
                              y="0.5"
                              width="15"
                              height="11"
                              rx="2"
                              fill="url(#presence-cal-legend-hatch)"
                              stroke="#94a3b8"
                              strokeDasharray="2,2"
                            />
                          </svg>
                          <span>Missing Register / Unrecorded (LPA-004)</span>
                        </div>
                      </div>
                      <span className="font-mono text-slate-400">
                        Mon–Fri Term Schedule + Live Roll-Call Day
                      </span>
                    </div>
                  </div>
                </section>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {attData.classes.map((cls) => {
                  const reg =
                    attData.registers.find(
                      (r) => r.classId === cls.id && r.sessionDate === '2026-11-28'
                    ) ?? attData.registers.find((r) => r.classId === cls.id);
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

      {/* SUBTAB 4: BULK CSV ADMISSIONS & MULTI-DEPARTMENT EXIT CLEARANCE */}
      {subTab === 'clearance' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Multi-Department Student Exit &amp; Transfer Clearance
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Checks Fee balances, Library book loans, Hostel beds, and Stores before issuing a Leaving Certificate reference.
                  </p>
                </div>
                <CheckCircle2 className="w-4 h-4 text-slate-400" />
              </div>
              <div className="divide-y divide-slate-100">
                {clearances.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">No active exit or transfer clearances.</div>
                ) : (
                  clearances.map((rec) => (
                    <div key={rec.id} className="p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-semibold text-slate-900">
                            {rec.learnerName} ({rec.learnerNumber})
                          </span>{' '}
                          <span className="font-mono text-slate-500">
                            · {rec.className} · {rec.exitType}
                          </span>
                        </div>
                        <span
                          className={`font-mono font-semibold ${
                            rec.status === 'CLEARED' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {rec.status}
                          {rec.certificateRef ? ` · ${rec.certificateRef}` : ''}
                        </span>
                      </div>
                      <div className="text-slate-600">{rec.reason}</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {(
                          [
                            { key: 'financeCleared', label: 'Finance / Fees' },
                            { key: 'libraryCleared', label: 'Library Books' },
                            { key: 'boardingCleared', label: 'Hostel / Beds' },
                            { key: 'storesCleared', label: 'Uniform / Stores' },
                          ] as const
                        ).map((dept) => {
                          const cleared = rec[dept.key];
                          return (
                            <button
                              key={dept.key}
                              type="button"
                              disabled={cleared}
                              onClick={() => handleClearanceSignoff(rec.id, dept.key)}
                              className={`px-2.5 py-1.5 rounded border text-left font-mono transition-colors ${
                                cleared
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 cursor-default'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {dept.label}: {cleared ? 'CLEARED' : 'Sign Off'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Bulk CSV Admissions Import
                </h3>
                <FileUp className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-xs text-slate-500">
                Format: <span className="font-mono">firstName,lastName,MALE|FEMALE,guardianName,evidenceRef</span>
              </p>
              <form onSubmit={handleBulkImportCsv} className="space-y-3">
                <select
                  value={bulkClassId}
                  onChange={(e) => setBulkClassId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Target Class: {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                <textarea
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  Import CSV Learners
                </button>
              </form>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Initiate Student Exit Clearance
              </h3>
              <form onSubmit={handleCreateClearance} className="space-y-3">
                <select
                  value={clrLearnerId}
                  onChange={(e) => setClrLearnerId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.learnerNumber} · {l.firstName} {l.lastName}
                    </option>
                  ))}
                </select>
                <select
                  value={clrExitType}
                  onChange={(e) => setClrExitType(e.target.value as ClearanceRecord['exitType'])}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="TRANSFER">TRANSFER</option>
                  <option value="GRADUATION">GRADUATION</option>
                  <option value="WITHDRAWAL">WITHDRAWAL</option>
                </select>
                <textarea
                  rows={2}
                  required
                  value={clrReason}
                  onChange={(e) => setClrReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  disabled={learners.length === 0}
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Start Clearance Checklist
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* SUBTAB 5: SCHOOLS & CAMPUSES */}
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
