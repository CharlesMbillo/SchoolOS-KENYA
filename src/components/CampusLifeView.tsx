import { useEffect, useState } from 'react';
import {
  Award,
  BedDouble,
  BookMarked,
  ShieldAlert,
} from 'lucide-react';
import { ApiClientError, apiFetch } from '../api/client';
import type {
  AuthSession,
  BoardingAllocation,
  BookLoan,
  ClubSociety,
  DisciplineRecord,
  HostelDormitory,
  Learner,
  LibraryBook,
  StaffRecord,
} from '../types';

export type CampusLifeTab = 'library' | 'boarding' | 'discipline' | 'clubs';

interface CampusLifeViewProps {
  session: AuthSession;
  initialTab?: CampusLifeTab;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
  onOpenExeat?: () => void;
}

interface CampusLifeOverviewPayload {
  libraryBooks: LibraryBook[];
  bookLoans: BookLoan[];
  hostelDormitories: HostelDormitory[];
  boardingAllocations: BoardingAllocation[];
  disciplineRecords: DisciplineRecord[];
  clubSocieties: ClubSociety[];
  learners: Learner[];
  staff: StaffRecord[];
}

export function CampusLifeView({
  session,
  initialTab = 'library',
  onNotify,
  onOpenExeat,
}: CampusLifeViewProps) {
  const [tab, setTab] = useState<CampusLifeTab>(initialTab);
  const [data, setData] = useState<CampusLifeOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Library forms
  const [bookIsbn, setBookIsbn] = useState('978-9966-10-204-1');
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookCategory, setBookCategory] = useState('CBE Textbook');
  const [bookShelf, setBookShelf] = useState('C-04');
  const [bookCopies, setBookCopies] = useState('15');
  const [loanBookId, setLoanBookId] = useState('');
  const [loanLearnerId, setLoanLearnerId] = useState('');
  const [loanDueDate, setLoanDueDate] = useState('2026-12-24');

  // Boarding forms
  const [dormId, setDormId] = useState('');
  const [boardLearnerId, setBoardLearnerId] = useState('');
  const [bedNumber, setBedNumber] = useState('BED-14');

  // Discipline form
  const [discLearnerId, setDiscLearnerId] = useState('');
  const [discCategory, setDiscCategory] = useState<DisciplineRecord['category']>('CONDUCT');
  const [discSeverity, setDiscSeverity] = useState<DisciplineRecord['severity']>('LOW');
  const [discDesc, setDiscDesc] = useState('');
  const [discAction, setDiscAction] = useState('');
  const [discNotify, setDiscNotify] = useState(true);

  // Clubs form
  const [clubName, setClubName] = useState('');
  const [clubCategory, setClubCategory] = useState<ClubSociety['category']>('STEM');
  const [clubPatron, setClubPatron] = useState('');
  const [clubSchedule, setClubSchedule] = useState('Fridays · 15:30 EAT');
  const [enrollClubId, setEnrollClubId] = useState('');
  const [enrollLearnerId, setEnrollLearnerId] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function loadAll() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<CampusLifeOverviewPayload>('/api/v1/campus-life/overview');
      setData(res);
      if (res.libraryBooks.length > 0 && !loanBookId) setLoanBookId(res.libraryBooks[0].id);
      if (res.hostelDormitories.length > 0 && !dormId) setDormId(res.hostelDormitories[0].id);
      if (res.clubSocieties.length > 0 && !enrollClubId) setEnrollClubId(res.clubSocieties[0].id);
      if (res.learners.length > 0) {
        const firstId = res.learners[0].id;
        if (!loanLearnerId) setLoanLearnerId(firstId);
        if (!boardLearnerId) setBoardLearnerId(firstId);
        if (!discLearnerId) setDiscLearnerId(firstId);
        if (!enrollLearnerId) setEnrollLearnerId(firstId);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? `${err.apiError.code}: ${err.apiError.message}`
          : 'Unable to load Campus Life module.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [session.user.id, session.tenant.id]);

  async function handleAddBook(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<LibraryBook>('/api/v1/campus-life/library/books', {
        method: 'POST',
        body: JSON.stringify({
          isbn: bookIsbn,
          title: bookTitle,
          author: bookAuthor,
          category: bookCategory,
          shelfCode: bookShelf,
          totalCopies: Number(bookCopies),
        }),
      });
      setBookTitle('');
      setBookAuthor('');
      onNotify(`Catalogued "${created.title}" (${created.totalCopies} copies).`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Failed to add book.',
        'error'
      );
    }
  }

  async function handleIssueLoan(e: React.FormEvent) {
    e.preventDefault();
    try {
      const loan = await apiFetch<BookLoan>('/api/v1/campus-life/library/loans', {
        method: 'POST',
        body: JSON.stringify({
          bookId: loanBookId,
          learnerId: loanLearnerId,
          dueDate: loanDueDate,
        }),
      });
      onNotify(`Issued "${loan.bookTitle}" to ${loan.borrowerName}.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Loan blocked.',
        'error'
      );
    }
  }

  async function handleReturnLoan(loanId: string) {
    try {
      const updated = await apiFetch<BookLoan>(
        `/api/v1/campus-life/library/loans/${loanId}/return`,
        { method: 'POST' }
      );
      onNotify(`Returned "${updated.bookTitle}" cleanly.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Return failed.',
        'error'
      );
    }
  }

  async function handleAllocateBed(e: React.FormEvent) {
    e.preventDefault();
    try {
      const alloc = await apiFetch<BoardingAllocation>('/api/v1/campus-life/boarding/allocate', {
        method: 'POST',
        body: JSON.stringify({
          dormitoryId: dormId,
          learnerId: boardLearnerId,
          bedNumber,
        }),
      });
      onNotify(`Allocated ${alloc.bedNumber} (${alloc.dormitoryName}) to ${alloc.learnerName}.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Allocation blocked.',
        'error'
      );
    }
  }

  async function handleExeatStatus(
    allocationId: string,
    boardingStatus: BoardingAllocation['boardingStatus']
  ) {
    try {
      const updated = await apiFetch<BoardingAllocation>(
        `/api/v1/campus-life/boarding/${allocationId}/exeat`,
        {
          method: 'POST',
          body: JSON.stringify({
            boardingStatus,
            note:
              boardingStatus === 'ON_EXEAT'
                ? 'Guardian-verified weekend exeat pass'
                : boardingStatus === 'RESIDENT'
                  ? 'Returned to dormitory roll call'
                  : 'End-of-term hostel checkout',
            returnDate: boardingStatus === 'ON_EXEAT' ? '2026-12-21' : undefined,
          }),
        }
      );
      onNotify(`Updated ${updated.learnerName} to ${updated.boardingStatus}.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Exeat update failed.',
        'error'
      );
    }
  }

  async function handleCreateDiscipline(e: React.FormEvent) {
    e.preventDefault();
    try {
      const rec = await apiFetch<DisciplineRecord>('/api/v1/campus-life/discipline', {
        method: 'POST',
        body: JSON.stringify({
          learnerId: discLearnerId,
          category: discCategory,
          severity: discSeverity,
          description: discDesc,
          actionTaken: discAction,
          guardianNotified: discNotify,
        }),
      });
      setDiscDesc('');
      setDiscAction('');
      onNotify(`Logged pastoral/conduct case for ${rec.learnerName}.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Failed to log case.',
        'error'
      );
    }
  }

  async function handleUpdateDisciplineStatus(
    id: string,
    status: DisciplineRecord['status']
  ) {
    try {
      await apiFetch(`/api/v1/campus-life/discipline/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      onNotify(`Updated pastoral case status to ${status}.`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Update blocked.',
        'error'
      );
    }
  }

  async function handleCreateClub(e: React.FormEvent) {
    e.preventDefault();
    try {
      const club = await apiFetch<ClubSociety>('/api/v1/campus-life/clubs', {
        method: 'POST',
        body: JSON.stringify({
          name: clubName,
          category: clubCategory,
          patronName: clubPatron,
          meetingSchedule: clubSchedule,
        }),
      });
      setClubName('');
      onNotify(`Created co-curricular club "${club.name}".`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Failed to create club.',
        'error'
      );
    }
  }

  async function handleEnrollClub(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollClubId || !enrollLearnerId) return;
    try {
      const club = await apiFetch<ClubSociety>(
        `/api/v1/campus-life/clubs/${enrollClubId}/enroll`,
        {
          method: 'POST',
          body: JSON.stringify({ learnerId: enrollLearnerId }),
        }
      );
      onNotify(`Enrolled learner in "${club.name}" (${club.memberCount} members).`);
      await loadAll();
    } catch (err) {
      onNotify(
        err instanceof ApiClientError ? `${err.apiError.code}: ${err.apiError.message}` : 'Enrollment failed.',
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
        {errorMsg || 'Campus Life module unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'library', label: 'Library & Book Loans' },
              { id: 'boarding', label: 'Hostel & Exeat Passes' },
              { id: 'discipline', label: 'Pastoral & Discipline' },
              { id: 'clubs', label: 'Clubs & Co-Curricular' },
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
          Student welfare, library circulation, hostel occupancy &amp; co-curricular governance
        </div>
      </div>

      {/* TAB 1: LIBRARY */}
      {tab === 'library' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Library Catalogue &amp; Shelf Availability
                </h3>
                <BookMarked className="w-4 h-4 text-slate-400" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Title &amp; Author</th>
                      <th className="py-2.5 px-4">ISBN</th>
                      <th className="py-2.5 px-4">Shelf</th>
                      <th className="py-2.5 px-4 text-right">Available / Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {data.libraryBooks.map((bk) => (
                      <tr key={bk.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{bk.title}</div>
                          <div className="text-slate-500">
                            {bk.author} · {bk.category}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">{bk.isbn}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{bk.shelfCode}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {bk.availableCopies} / {bk.totalCopies}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Active Book Circulation &amp; Returns
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {data.bookLoans.map((ln) => (
                  <div key={ln.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{ln.bookTitle}</div>
                      <div className="text-slate-500 font-mono">
                        Borrower: {ln.borrowerName} · Issued {ln.issuedDate} · Due {ln.dueDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-mono font-semibold ${
                          ln.status === 'RETURNED'
                            ? 'text-emerald-700'
                            : ln.status === 'OVERDUE'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {ln.status}
                      </span>
                      {ln.status !== 'RETURNED' && (
                        <button
                          onClick={() => handleReturnLoan(ln.id)}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded hover:bg-slate-800 font-medium whitespace-nowrap"
                        >
                          Mark Returned
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Issue Book Loan</h3>
              <form onSubmit={handleIssueLoan} className="space-y-3">
                <select
                  value={loanBookId}
                  onChange={(e) => setLoanBookId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.libraryBooks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({b.availableCopies} left)
                    </option>
                  ))}
                </select>
                <select
                  value={loanLearnerId}
                  onChange={(e) => setLoanLearnerId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.learnerNumber} · {l.firstName} {l.lastName}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={loanDueDate}
                  onChange={(e) => setLoanDueDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  disabled={data.learners.length === 0 || !loanBookId}
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Issue Book
                </button>
              </form>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Catalogue New Title</h3>
              <form onSubmit={handleAddBook} className="space-y-2.5">
                <input
                  type="text"
                  required
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="Book title"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  required
                  value={bookAuthor}
                  onChange={(e) => setBookAuthor(e.target.value)}
                  placeholder="Author / Publisher"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={bookIsbn}
                    onChange={(e) => setBookIsbn(e.target.value)}
                    placeholder="ISBN"
                    className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                  <input
                    type="number"
                    min={1}
                    value={bookCopies}
                    onChange={(e) => setBookCopies(e.target.value)}
                    placeholder="Copies"
                    className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={bookCategory}
                    onChange={(e) => setBookCategory(e.target.value)}
                    placeholder="Category"
                    className="px-2.5 py-2 text-xs border border-slate-300 rounded-md"
                  />
                  <input
                    type="text"
                    value={bookShelf}
                    onChange={(e) => setBookShelf(e.target.value)}
                    placeholder="Shelf"
                    className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  Add to Catalogue
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: HOSTEL & BOARDING */}
      {tab === 'boarding' && (
        <div className="space-y-6">
          {onOpenExeat && (
            <section className="bg-slate-900 text-white rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="text-xs font-mono text-slate-400">
                  Student Welfare → Boarding Management → Exeat Management
                </div>
                <div className="text-sm font-semibold text-white">
                  Controlled Movement, Guardian Verification &amp; Gate Officer QR Console
                </div>
                <p className="text-xs text-slate-300">
                  Use the dedicated Exeat Management workflow for multi-stage approvals, SMS vs guardian confirmation tracking, SHA-256 QR gate check-out/check-in, and overdue monitoring.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenExeat}
                className="px-4 py-2 text-xs font-medium bg-white text-slate-900 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Open Exeat Management →
              </button>
            </section>
          )}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {data.hostelDormitories.map((d) => (
                <section key={d.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-slate-500">
                      {d.code} · {d.genderSection}
                    </span>
                    <BedDouble className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="text-base font-semibold text-slate-900">{d.name}</div>
                  <div className="text-xs text-slate-600">Matron/Patron: {d.matronOrPatron}</div>
                  <div className="text-xs font-mono font-semibold text-slate-900 tabular-nums pt-1">
                    Occupied: {d.occupiedBeds} / {d.bedCapacity} beds
                  </div>
                </section>
              ))}
            </div>

            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Boarder Bed Allocations &amp; Exeat Passes
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {data.boardingAllocations.map((alloc) => (
                  <div key={alloc.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {alloc.learnerName} ({alloc.learnerNumber})
                      </div>
                      <div className="text-slate-500 font-mono">
                        {alloc.dormitoryName} · {alloc.bedNumber} · {alloc.className}
                      </div>
                      {alloc.lastExeatNote && (
                        <div className="text-slate-600 mt-0.5">{alloc.lastExeatNote}</div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono font-semibold ${
                          alloc.boardingStatus === 'RESIDENT'
                            ? 'text-emerald-700'
                            : alloc.boardingStatus === 'ON_EXEAT'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {alloc.boardingStatus}
                      </span>
                      {alloc.boardingStatus === 'RESIDENT' && (
                        <button
                          onClick={() => handleExeatStatus(alloc.id, 'ON_EXEAT')}
                          className="px-2.5 py-1 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 whitespace-nowrap"
                        >
                          Issue Exeat
                        </button>
                      )}
                      {alloc.boardingStatus === 'ON_EXEAT' && (
                        <button
                          onClick={() => handleExeatStatus(alloc.id, 'RESIDENT')}
                          className="px-2.5 py-1 bg-slate-900 text-white rounded hover:bg-slate-800 whitespace-nowrap"
                        >
                          Check In
                        </button>
                      )}
                      {alloc.boardingStatus !== 'CHECKED_OUT' && (
                        <button
                          onClick={() => handleExeatStatus(alloc.id, 'CHECKED_OUT')}
                          className="px-2.5 py-1 border border-slate-300 text-slate-600 rounded hover:bg-slate-50 whitespace-nowrap"
                        >
                          Check Out
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Allocate Hostel Bed</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Prevents duplicate active bed assignments across dormitories.
              </p>
            </div>
            <form onSubmit={handleAllocateBed} className="space-y-3">
              <select
                value={dormId}
                onChange={(e) => setDormId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                {data.hostelDormitories.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.occupiedBeds}/{d.bedCapacity})
                  </option>
                ))}
              </select>
              <select
                value={boardLearnerId}
                onChange={(e) => setBoardLearnerId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                {data.learners.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.learnerNumber} · {l.firstName} {l.lastName}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={bedNumber}
                onChange={(e) => setBedNumber(e.target.value)}
                placeholder="Bed number (e.g. BED-14)"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
              />
              <button
                type="submit"
                disabled={data.learners.length === 0 || !dormId}
                className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                Assign Dormitory Bed
              </button>
            </form>
          </section>
          </div>
        </div>
      )}

      {/* TAB 3: DISCIPLINE & PASTORAL */}
      {tab === 'discipline' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Student Pastoral Care &amp; Discipline Log
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Audited human-entered conduct records with guidance &amp; counselling workflows.
                </p>
              </div>
              <ShieldAlert className="w-4 h-4 text-slate-400" />
            </div>
            <div className="divide-y divide-slate-100">
              {data.disciplineRecords.map((rec) => (
                <div key={rec.id} className="p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono text-slate-500">
                      {rec.incidentDate} · {rec.learnerNumber} ({rec.learnerName}) · {rec.category} ·{' '}
                      <span
                        className={
                          rec.severity === 'HIGH'
                            ? 'text-red-700 font-semibold'
                            : rec.severity === 'MODERATE'
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-700 font-semibold'
                        }
                      >
                        {rec.severity}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900">{rec.status}</span>
                  </div>
                  <div className="text-sm text-slate-900">{rec.description}</div>
                  <div className="text-slate-600">Action: {rec.actionTaken}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-slate-500">
                    <span className="font-mono">
                      Recorded by {rec.recordedBy} · Guardian notified:{' '}
                      {rec.guardianNotified ? 'YES' : 'NO'}
                    </span>
                    {rec.status !== 'RESOLVED' && (
                      <div className="flex items-center gap-2">
                        {rec.status === 'OPEN' && (
                          <button
                            onClick={() => handleUpdateDisciplineStatus(rec.id, 'COUNSELLING')}
                            className="px-2.5 py-1 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 whitespace-nowrap"
                          >
                            Move to Counselling
                          </button>
                        )}
                        <button
                          onClick={() => handleUpdateDisciplineStatus(rec.id, 'RESOLVED')}
                          className="px-2.5 py-1 bg-slate-900 text-white rounded hover:bg-slate-800 whitespace-nowrap"
                        >
                          Resolve Case
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900">Record Conduct / Pastoral Case</h3>
            <form onSubmit={handleCreateDiscipline} className="space-y-3">
              <select
                value={discLearnerId}
                onChange={(e) => setDiscLearnerId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                {data.learners.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.learnerNumber} · {l.firstName} {l.lastName}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={discCategory}
                  onChange={(e) => setDiscCategory(e.target.value as DisciplineRecord['category'])}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="CONDUCT">CONDUCT</option>
                  <option value="UNIFORM">UNIFORM</option>
                  <option value="ABSENTEEISM">ABSENTEEISM</option>
                  <option value="BULLYING">BULLYING</option>
                  <option value="ACADEMIC_HONESTY">ACADEMIC_HONESTY</option>
                </select>
                <select
                  value={discSeverity}
                  onChange={(e) => setDiscSeverity(e.target.value as DisciplineRecord['severity'])}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="LOW">LOW</option>
                  <option value="MODERATE">MODERATE</option>
                  <option value="HIGH">HIGH</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                value={discDesc}
                onChange={(e) => setDiscDesc(e.target.value)}
                placeholder="Factual observation..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <textarea
                rows={2}
                required
                value={discAction}
                onChange={(e) => setDiscAction(e.target.value)}
                placeholder="Guidance or restorative action taken..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={discNotify}
                  onChange={(e) => setDiscNotify(e.target.checked)}
                />
                Flag for guardian follow-up notice
              </label>
              <button
                type="submit"
                disabled={data.learners.length === 0}
                className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                Log Pastoral Record
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 4: CLUBS & SOCIETIES */}
      {tab === 'clubs' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 h-fit">
            {data.clubSocieties.map((c) => (
              <section key={c.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                  <span>{c.category}</span>
                  <Award className="w-4 h-4 text-slate-400" />
                </div>
                <div className="text-base font-semibold text-slate-900">{c.name}</div>
                <div className="text-xs text-slate-600">Patron: {c.patronName}</div>
                <div className="text-xs font-mono text-slate-500">{c.meetingSchedule}</div>
                <div className="text-xs font-mono font-semibold text-slate-900 pt-1 tabular-nums">
                  Active Members: {c.memberCount}
                </div>
              </section>
            ))}
          </div>

          <div className="space-y-6">
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Enrol Learner in Club</h3>
              <form onSubmit={handleEnrollClub} className="space-y-3">
                <select
                  value={enrollClubId}
                  onChange={(e) => setEnrollClubId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.clubSocieties.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.category})
                    </option>
                  ))}
                </select>
                <select
                  value={enrollLearnerId}
                  onChange={(e) => setEnrollLearnerId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {data.learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.learnerNumber} · {l.firstName} {l.lastName}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={data.learners.length === 0 || !enrollClubId}
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Add Learner to Club
                </button>
              </form>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Register New Club / Society</h3>
              <form onSubmit={handleCreateClub} className="space-y-3">
                <input
                  type="text"
                  required
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="Club name (e.g. Journalism & Debate)"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <select
                  value={clubCategory}
                  onChange={(e) => setClubCategory(e.target.value as ClubSociety['category'])}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="STEM">STEM</option>
                  <option value="SPORTS">SPORTS</option>
                  <option value="ARTS_CULTURE">ARTS_CULTURE</option>
                  <option value="LEADERSHIP">LEADERSHIP</option>
                </select>
                <input
                  type="text"
                  value={clubPatron}
                  onChange={(e) => setClubPatron(e.target.value)}
                  placeholder="Staff Patron Name"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  value={clubSchedule}
                  onChange={(e) => setClubSchedule(e.target.value)}
                  placeholder="Meeting Schedule"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  Create Club
                </button>
              </form>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
