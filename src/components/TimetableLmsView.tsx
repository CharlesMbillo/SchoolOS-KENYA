import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Clock,
  Megaphone,
  Plus,
} from 'lucide-react';
import { ApiClientError, apiFetch, formatUtcTime } from '../api/client';
import type {
  AuthSession,
  CalendarEvent,
  HomeworkAssignment,
  NoticeBoardPost,
  SchoolClass,
  StaffRecord,
  TimetableDay,
  TimetableSlot,
} from '../types';

export type TimetableLmsTab = 'timetable' | 'homework' | 'calendar';

interface TimetableLmsViewProps {
  session: AuthSession;
  initialTab?: TimetableLmsTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface AcademicsOpsOverviewPayload {
  classes: SchoolClass[];
  teachers: StaffRecord[];
  subjects: Array<{ code: string; name: string }>;
  timetableSlots: TimetableSlot[];
  homeworkAssignments: HomeworkAssignment[];
  calendarEvents: CalendarEvent[];
  noticeBoardPosts: NoticeBoardPost[];
}

const DAYS: TimetableDay[] = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
const PERIODS = [
  '08:00-08:40',
  '08:40-09:20',
  '09:20-10:00',
  '10:30-11:10',
  '11:10-11:50',
  '14:00-14:40',
];

export function TimetableLmsView({
  session,
  initialTab = 'timetable',
  onNotify,
}: TimetableLmsViewProps) {
  const [tab, setTab] = useState<TimetableLmsTab>(initialTab);
  const [data, setData] = useState<AcademicsOpsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Timetable filters & form
  const [selectedClassId, setSelectedClassId] = useState('');
  const [ttDay, setTtDay] = useState<TimetableDay>('MON');
  const [ttPeriod, setTtPeriod] = useState(PERIODS[2]);
  const [ttSubject, setTtSubject] = useState('MAT-08');
  const [ttTeacherId, setTtTeacherId] = useState('');
  const [ttRoom, setTtRoom] = useState('Block B · Room 4');

  // Homework form
  const [hwClassId, setHwClassId] = useState('');
  const [hwSubject, setHwSubject] = useState('MAT-08');
  const [hwTitle, setHwTitle] = useState('');
  const [hwInstructions, setHwInstructions] = useState('');
  const [hwDueDate, setHwDueDate] = useState('2026-12-18');
  const [hwResourceType, setHwResourceType] =
    useState<HomeworkAssignment['resourceType']>('HOMEWORK');

  // Calendar event form
  const [evTitle, setEvTitle] = useState('');
  const [evCategory, setEvCategory] = useState<CalendarEvent['category']>('ACADEMIC');
  const [evStartDate, setEvStartDate] = useState('2026-12-15');
  const [evEndDate, setEvEndDate] = useState('2026-12-15');
  const [evAudience, setEvAudience] = useState<CalendarEvent['audience']>('ALL_SCHOOL');
  const [evLocation, setEvLocation] = useState('Main Assembly Hall');
  const [evDesc, setEvDesc] = useState('');

  // Notice board form
  const [notTitle, setNotTitle] = useState('');
  const [notBody, setNotBody] = useState('');
  const [notAudience, setNotAudience] = useState<NoticeBoardPost['audience']>('ALL');
  const [notPriority, setNotPriority] = useState<NoticeBoardPost['priority']>('NORMAL');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function loadAll() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<AcademicsOpsOverviewPayload>('/api/v1/academics-ops/overview');
      setData(res);
      if (res.classes.length > 0) {
        if (!selectedClassId) setSelectedClassId(res.classes[0].id);
        if (!hwClassId) setHwClassId(res.classes[0].id);
      }
      if (res.teachers.length > 0 && !ttTeacherId) {
        setTtTeacherId(res.teachers[0].id);
      }
      if (res.subjects.length > 0 && !ttSubject) {
        setTtSubject(res.subjects[0].code);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Unable to load Timetable & Academic Operations.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [session.user.id, session.tenant.id]);

  async function handleCreateSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClassId || !ttTeacherId) return;
    try {
      const slot = await apiFetch<TimetableSlot>('/api/v1/academics-ops/timetable', {
        method: 'POST',
        body: JSON.stringify({
          classId: selectedClassId,
          dayOfWeek: ttDay,
          periodSlot: ttPeriod,
          subjectCode: ttSubject,
          teacherId: ttTeacherId,
          room: ttRoom,
        }),
      });
      onNotify(
        `Scheduled ${slot.subjectName} (${slot.dayOfWeek} ${slot.periodSlot}) for ${slot.className}.`
      );
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Could not schedule lesson slot.',
        'error'
      );
    }
  }

  async function handleCreateHomework(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<HomeworkAssignment>('/api/v1/academics-ops/homework', {
        method: 'POST',
        body: JSON.stringify({
          classId: hwClassId,
          subjectCode: hwSubject,
          title: hwTitle,
          instructions: hwInstructions,
          dueDate: hwDueDate,
          resourceType: hwResourceType,
        }),
      });
      setHwTitle('');
      setHwInstructions('');
      onNotify(`Published assignment "${created.title}" to ${created.className}.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to publish assignment.',
        'error'
      );
    }
  }

  async function handleCreateCalendarEvent(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<CalendarEvent>('/api/v1/academics-ops/calendar-events', {
        method: 'POST',
        body: JSON.stringify({
          title: evTitle,
          category: evCategory,
          startDate: evStartDate,
          endDate: evEndDate,
          audience: evAudience,
          location: evLocation,
          description: evDesc,
        }),
      });
      setEvTitle('');
      setEvDesc('');
      onNotify(`Added school calendar event "${created.title}".`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to create calendar event.',
        'error'
      );
    }
  }

  async function handleCreateNotice(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<NoticeBoardPost>('/api/v1/academics-ops/notices', {
        method: 'POST',
        body: JSON.stringify({
          title: notTitle,
          body: notBody,
          audience: notAudience,
          priority: notPriority,
        }),
      });
      setNotTitle('');
      setNotBody('');
      onNotify(`Posted notice "${created.title}" (${created.audience}).`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Failed to publish notice.',
        'error'
      );
    }
  }

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {errorMsg || 'Timetable & Academic Operations unavailable.'}
      </div>
    );
  }

  const classSlots = data.timetableSlots.filter((s) => s.classId === selectedClassId);

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'timetable', label: 'Master Timetable & Clashes' },
              { id: 'homework', label: 'Homework & LMS Notes' },
              { id: 'calendar', label: 'Academic Calendar & Notice Board' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500">
          Conflict-free scheduling, teacher assignments &amp; digital noticeboard
        </div>
      </div>

      {/* TAB 1: TIMETABLE */}
      {tab === 'timetable' && (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
          <section className="xl:col-span-3 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Weekly Class Lesson Matrix
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Automatic class-stream and teacher clash prevention enforced server-side.
                  </p>
                </div>
              </div>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                {data.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-3 w-28">Period</th>
                    {DAYS.map((day) => (
                      <th key={day} className="py-2.5 px-3 font-mono">
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {PERIODS.map((period) => (
                    <tr key={period} className="hover:bg-slate-50/40">
                      <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap align-top">
                        {period}
                      </td>
                      {DAYS.map((day) => {
                        const slot = classSlots.find(
                          (s) => s.dayOfWeek === day && s.periodSlot === period
                        );
                        return (
                          <td key={day} className="py-2.5 px-3 align-top min-w-[140px]">
                            {slot ? (
                              <div className="p-2 rounded border border-slate-200 bg-slate-50/70 space-y-0.5">
                                <div className="font-semibold text-slate-900">
                                  {slot.subjectName}
                                </div>
                                <div className="font-mono text-[11px] text-slate-600">
                                  {slot.subjectCode} · {slot.room}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {slot.teacherName}
                                </div>
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400 italic py-2">
                                Open
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Assign Lesson Slot
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Detects double-booked teachers and overlapping class periods (HTTP 409).
              </p>
            </div>
            <form onSubmit={handleCreateSlot} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Day
                  </label>
                  <select
                    value={ttDay}
                    onChange={(e) => setTtDay(e.target.value as TimetableDay)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Period
                  </label>
                  <select
                    value={ttPeriod}
                    onChange={(e) => setTtPeriod(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white"
                  >
                    {PERIODS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Learning Area / Subject
                </label>
                <select
                  value={ttSubject}
                  onChange={(e) => setTtSubject(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.subjects.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Assigned Teacher
                </label>
                <select
                  value={ttTeacherId}
                  onChange={(e) => setTtTeacherId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.designation})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Classroom / Lab
                </label>
                <input
                  type="text"
                  value={ttRoom}
                  onChange={(e) => setTtRoom(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule Lesson Slot</span>
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 2: HOMEWORK & LMS MATERIALS */}
      {tab === 'homework' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  CBC Homework, Projects &amp; Revision Materials
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Published assignments automatically sync to verified guardians in the Parent Portal.
                </p>
              </div>
              <BookOpen className="w-4 h-4 text-slate-400" />
            </div>
            <div className="divide-y divide-slate-100">
              {data.homeworkAssignments.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">
                  No homework or revision packs published yet.
                </div>
              ) : (
                data.homeworkAssignments.map((hw) => (
                  <div key={hw.id} className="p-5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono text-slate-500">
                        {hw.className} · {hw.subjectCode} ({hw.subjectName}) ·{' '}
                        {hw.resourceType.replace('_', ' ')}
                      </div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">
                        Due {hw.dueDate}
                      </div>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{hw.title}</div>
                    <div className="text-slate-600 leading-relaxed">{hw.instructions}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-slate-500 font-mono">
                      <span>Prepared by {hw.createdBy}</span>
                      <span>
                        Submissions: {hw.submissionCount} / {hw.cohortCount} learners
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Publish Homework or Study Resource
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Assigns work by class stream and learning area.
              </p>
            </div>
            <form onSubmit={handleCreateHomework} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={hwClassId}
                  onChange={(e) => setHwClassId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={hwSubject}
                  onChange={(e) => setHwSubject(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.subjects.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={hwResourceType}
                  onChange={(e) =>
                    setHwResourceType(e.target.value as HomeworkAssignment['resourceType'])
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="HOMEWORK">HOMEWORK</option>
                  <option value="REVISION_NOTES">REVISION_NOTES</option>
                  <option value="PRACTICAL_PROJECT">PRACTICAL_PROJECT</option>
                </select>
                <input
                  type="date"
                  value={hwDueDate}
                  onChange={(e) => setHwDueDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
              <input
                type="text"
                required
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                placeholder="Assignment title (e.g. Algebra Problem Set 4)"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <textarea
                rows={4}
                required
                value={hwInstructions}
                onChange={(e) => setHwInstructions(e.target.value)}
                placeholder="Instructions, KICD textbook page references, or practical steps..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <button
                type="submit"
                className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
              >
                Publish to Class &amp; Parent Portal
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 3: CALENDAR & NOTICE BOARD */}
      {tab === 'calendar' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Calendar Events */}
          <div className="space-y-6">
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Academic Term Calendar &amp; Events
                </h3>
                <CalendarDays className="w-4 h-4 text-slate-400" />
              </div>
              <div className="divide-y divide-slate-100">
                {data.calendarEvents.map((ev) => (
                  <div key={ev.id} className="p-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2 font-mono text-slate-500">
                      <span>
                        {ev.startDate}
                        {ev.endDate !== ev.startDate ? ` → ${ev.endDate}` : ''} · {ev.category}
                      </span>
                      <span>{ev.audience}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{ev.title}</div>
                    <div className="text-slate-600">{ev.description}</div>
                    <div className="text-slate-500 font-mono">Location: {ev.location}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Add Term Calendar Event</h3>
              <form onSubmit={handleCreateCalendarEvent} className="space-y-3">
                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Event title (e.g. Grade 8 Science Fair)"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={evCategory}
                    onChange={(e) => setEvCategory(e.target.value as CalendarEvent['category'])}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="ACADEMIC">ACADEMIC</option>
                    <option value="EXAMS">EXAMS</option>
                    <option value="CO_CURRICULAR">CO_CURRICULAR</option>
                    <option value="PARENTS_DAY">PARENTS_DAY</option>
                    <option value="TERM_DATE">TERM_DATE</option>
                  </select>
                  <select
                    value={evAudience}
                    onChange={(e) => setEvAudience(e.target.value as CalendarEvent['audience'])}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="ALL_SCHOOL">ALL_SCHOOL</option>
                    <option value="PARENTS">PARENTS</option>
                    <option value="STAFF">STAFF</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={evStartDate}
                    onChange={(e) => setEvStartDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                  <input
                    type="date"
                    value={evEndDate}
                    onChange={(e) => setEvEndDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <input
                  type="text"
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  placeholder="Campus venue"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <textarea
                  rows={2}
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  placeholder="Schedule details..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  Save Calendar Event
                </button>
              </form>
            </section>
          </div>

          {/* Institutional Notice Board */}
          <div className="space-y-6">
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Digital School Notice Board
                </h3>
                <Megaphone className="w-4 h-4 text-slate-400" />
              </div>
              <div className="divide-y divide-slate-100">
                {data.noticeBoardPosts.map((post) => (
                  <div key={post.id} className="p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2 font-mono">
                      <span
                        className={`font-semibold ${
                          post.priority === 'URGENT'
                            ? 'text-red-700'
                            : post.priority === 'IMPORTANT'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {post.priority} · Audience: {post.audience}
                      </span>
                      <span className="text-slate-400">{formatUtcTime(post.postedAt)}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{post.title}</div>
                    <div className="text-slate-600 leading-relaxed">{post.body}</div>
                    <div className="text-slate-500 font-mono">Posted by {post.postedBy}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Publish Official Notice</h3>
              <form onSubmit={handleCreateNotice} className="space-y-3">
                <input
                  type="text"
                  required
                  value={notTitle}
                  onChange={(e) => setNotTitle(e.target.value)}
                  placeholder="Circular headline"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={notAudience}
                    onChange={(e) => setNotAudience(e.target.value as NoticeBoardPost['audience'])}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="ALL">ALL</option>
                    <option value="PARENTS">PARENTS</option>
                    <option value="STAFF">STAFF</option>
                  </select>
                  <select
                    value={notPriority}
                    onChange={(e) => setNotPriority(e.target.value as NoticeBoardPost['priority'])}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="NORMAL">NORMAL</option>
                    <option value="IMPORTANT">IMPORTANT</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  required
                  value={notBody}
                  onChange={(e) => setNotBody(e.target.value)}
                  placeholder="Official circular details for guardians or staff..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  Publish Notice
                </button>
              </form>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
