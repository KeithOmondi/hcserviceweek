// src/pages/ServiceWeekPage.tsx
//
// The list of service week returns: totals at the top, filters, then the returns grouped by report date, each day
// as a table. A row opens to show the full return.

import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  FiCheckCircle,
  FiChevronDown,
  FiChevronRight,
  FiDownload,
  FiEdit2,
  FiFileText,
  FiPlus,
  FiSearch,
  FiX,
} from 'react-icons/fi';
import axiosClient from '../api/api';
import {
  downloadFile,
  fetchReports,
  generatePDF,
  selectAllReports,
  selectError,
  selectIsLoading,
  selectIsSubmitting,
  selectPagination,
  setFilters,
  submitReport,
} from '../store/slice/serviceweekSlice';
import type { AppDispatch } from '../store/store';
import {
  SERVICE_WEEK_STATUS_COLORS,
  SERVICE_WEEK_STATUS_LABELS,
  officerLabel,
  weekRange,
  type OfficerKind,
  type ServiceWeekFilters,
  type ServiceWeekReport,
  type ServiceWeekStatus,
} from '../types/service-week.types';

const PAGE_SIZE = 20;

const STATUS_TABS: { value: ServiceWeekStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Drafts' },
  { value: 'submitted', label: 'Submitted' },
];

// ── Dates, by the Nairobi calendar ───────────────────────────────────────────
const nairobiDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(d);
/** "2026-12-21" for a plain date or a timestamp */
const dayKeyOf = (value?: string | null): string => {
  if (!value) return 'unknown';
  if (!value.includes('T')) return value.slice(0, 10);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 'unknown' : nairobiDay(d);
};
const longDay = (key: string) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDay = (value?: string | null) => {
  const key = dayKeyOf(value);
  return key === 'unknown' ? '—' : new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const dayBadge = (key: string): string | null => {
  const today = nairobiDay(new Date());
  const yesterday = nairobiDay(new Date(Date.now() - 86_400_000));
  return key === today ? 'Today' : key === yesterday ? 'Yesterday' : null;
};

/** Returns grouped by report date, newest day first */
const groupByDay = (reports: ServiceWeekReport[]): [string, ServiceWeekReport[]][] => {
  const groups = new Map<string, ServiceWeekReport[]>();
  for (const r of reports) {
    const key = dayKeyOf(r.date || r.created_at);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()].sort(([a], [b]) => (a === 'unknown' ? 1 : b === 'unknown' ? -1 : b.localeCompare(a)));
};

/** Waits until typing stops before searching */
function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// ── Pieces ───────────────────────────────────────────────────────────────────
/** "Judge" or "DR" beside the name; nothing for older returns that did not say */
const KindTag: React.FC<{ kind?: OfficerKind | null }> = ({ kind }) =>
  kind ? (
    <span className={`mr-1.5 inline-block rounded px-1.5 py-px align-middle text-[10px] font-bold uppercase tracking-wide ${kind === 'judge' ? 'bg-[#163328]/10 text-[#163328]' : 'bg-amber-100 text-amber-800'}`}>
      {officerLabel(kind)}
    </span>
  ) : null;

const StatusPill: React.FC<{ status: ServiceWeekStatus }> = ({ status }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${SERVICE_WEEK_STATUS_COLORS[status]}`}>
    {status === 'submitted' && <FiCheckCircle className="h-3 w-3" />}
    {SERVICE_WEEK_STATUS_LABELS[status]}
  </span>
);

const Stat: React.FC<{ label: string; value: number | null; tone?: string }> = ({ label, value, tone = 'text-stone-900' }) => (
  <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{label}</p>
    <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value === null ? '…' : value.toLocaleString('en-GB')}</p>
  </div>
);

const Fact: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) => (
  <div>
    <dt className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{label}</dt>
    <dd className="mt-0.5 text-sm font-medium text-stone-900">{value || <span className="text-stone-400">—</span>}</dd>
  </div>
);

/** "12 Jan 2027" */
const nextDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** The whole return, read only */
const ReportDetail: React.FC<{ report: ServiceWeekReport }> = ({ report }) => {
  const cases = report.cases ?? [];
  return (
    <div className="space-y-5 rounded-xl border border-stone-200 bg-white p-5">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
        <Fact label="Station" value={report.station} />
        <Fact label="Division" value={report.division} />
        <Fact label={officerLabel(report.officer_kind)} value={report.judge_name} />
        <Fact label="Report date" value={shortDay(report.date)} />
        {report.week_start && report.week_end && <Fact label="Service week" value={weekRange(report.week_start, report.week_end)} />}
      </dl>

      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#9C7A1E]">Cases ({cases.length})</p>
        {/* Phones: one card per case, so the outcome and its next date are never cut off */}
        <ol className="divide-y divide-stone-100 rounded-lg border border-stone-200 md:hidden">
          {cases.length === 0 && <li className="px-3 py-4 text-center text-sm text-stone-400">No cases recorded</li>}
          {cases.map((c, i) => (
            <li key={i} className="space-y-1.5 px-3 py-3 text-sm">
              <p className="flex items-baseline gap-2">
                <span className="tabular-nums text-stone-400">{c.serial_number}.</span>
                <span className="font-semibold text-stone-900">{c.case_number}</span>
              </p>
              <p className="text-stone-600">{c.cause_listed_activity}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="rounded bg-stone-100 px-2 py-0.5 text-xs font-semibold capitalize text-stone-800">{c.outcome || '—'}</span>
                {c.outcome_date && <span className="text-xs text-stone-600">Next date: <b className="text-stone-900">{nextDate(c.outcome_date)}</b></span>}
              </div>
              {c.remarks && <p className="text-stone-500">{c.remarks}</p>}
            </li>
          ))}
        </ol>
        <div className="hidden overflow-x-auto rounded-lg border border-stone-200 md:block">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              <tr>
                <th className="w-12 px-3 py-2">#</th>
                <th className="px-3 py-2">Case number</th>
                <th className="px-3 py-2">Cause-listed activity</th>
                <th className="px-3 py-2">Outcome</th>
                <th className="px-3 py-2">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {cases.length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-4 text-center text-stone-400">No cases recorded</td></tr>
              ) : (
                cases.map((c, i) => (
                  <tr key={i} className="odd:bg-white even:bg-stone-50/60">
                    <td className="px-3 py-2 tabular-nums text-stone-500">{c.serial_number}</td>
                    <td className="px-3 py-2 font-medium text-stone-900">{c.case_number}</td>
                    <td className="px-3 py-2 text-stone-700">{c.cause_listed_activity}</td>
                    <td className="px-3 py-2 text-stone-700"><span className="capitalize">{c.outcome}</span>{c.outcome_date && <span className="block text-xs text-stone-500">Next date: {nextDate(c.outcome_date)}</span>}</td>
                    <td className="px-3 py-2 text-stone-500">{c.remarks || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-stone-100 pt-4 md:grid-cols-4">
        <Fact label="Prepared by" value={report.prepared_by} />
        <Fact label="Designation" value={report.prepared_designation} />
        <Fact label="Prepared on" value={report.prepared_date ? shortDay(report.prepared_date) : null} />
        <Fact label="Submitted" value={report.submitted_at ? shortDay(report.submitted_at) : null} />
      </dl>
    </div>
  );
};

// ── Page ─────────────────────────────────────────────────────────────────────
const ServiceWeekPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const reports = useSelector(selectAllReports);
  const isLoading = useSelector(selectIsLoading);
  const isSubmitting = useSelector(selectIsSubmitting);
  const error = useSelector(selectError);
  const pagination = useSelector(selectPagination);

  const [status, setStatus] = useState<ServiceWeekStatus | 'all'>('all');
  const [station, setStation] = useState('');
  const [judge, setJudge] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [counts, setCounts] = useState<{ all: number; draft: number; submitted: number } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const stationQ = useDebounced(station.trim());
  const judgeQ = useDebounced(judge.trim());

  // The returns for the current filters and page
  useEffect(() => {
    const f: ServiceWeekFilters = { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE };
    if (status !== 'all') f.status = status;
    if (stationQ) f.station = stationQ;
    if (judgeQ) f.judge_name = judgeQ;
    dispatch(setFilters(f));
    dispatch(fetchReports(f));
  }, [dispatch, status, stationQ, judgeQ, page, reloadKey]);

  // Totals for the station and judge searches, whatever the status tab
  useEffect(() => {
    let live = true;
    const total = async (s?: ServiceWeekStatus) => {
      const { data } = await axiosClient.get('/service-week/reports', {
        params: { limit: 1, offset: 0, status: s, station: stationQ || undefined, judge_name: judgeQ || undefined },
      });
      return Number(data?.data?.total ?? 0);
    };
    Promise.all([total(), total('draft'), total('submitted')])
      .then(([all, draft, submitted]) => live && setCounts({ all, draft, submitted }))
      .catch(() => live && setCounts(null));
    return () => { live = false; };
  }, [stationQ, judgeQ, reloadKey]);

  const days = useMemo(() => groupByDay(reports), [reports]);
  const filtered = status !== 'all' || stationQ || judgeQ;

  const handleSubmit = async (r: ServiceWeekReport) => {
    if (!window.confirm(`Submit the return for ${r.station}${r.judge_name ? ` (${r.judge_name})` : ''}? It cannot be changed after it is submitted.`)) return;
    try {
      await dispatch(submitReport(r.id)).unwrap();
      toast.success('Return submitted');
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Could not submit the return');
    }
  };

  const handlePdf = async (r: ServiceWeekReport) => {
    const t = toast.loading('Preparing the PDF…');
    try {
      const blob = await dispatch(generatePDF(r.id)).unwrap();
      downloadFile(blob, `service-week-${r.station.replace(/[^\w-]+/g, '-')}-${dayKeyOf(r.date)}.pdf`);
      toast.success('PDF downloaded', { id: t });
    } catch {
      toast.error('Could not make the PDF', { id: t });
    }
  };

  const resetFilters = () => {
    setStatus('all');
    setStation('');
    setJudge('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Title */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#163328]">Reports</h2>
          <p className="text-sm text-stone-500">Daily service week case returns, newest first. Open a row to see the whole return.</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/staff/service-week/new')}
          className="hidden items-center gap-1.5 rounded-lg bg-[#163328] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0f241c] sm:inline-flex"
        >
          <FiPlus className="h-4 w-4" /> New return
        </button>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-3 gap-3">
        <Stat label={stationQ || judgeQ ? 'Returns found' : 'All returns'} value={counts?.all ?? null} />
        <Stat label="Submitted" value={counts?.submitted ?? null} tone="text-emerald-700" />
        <Stat label="Drafts" value={counts?.draft ?? null} tone="text-amber-700" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
        <div className="inline-flex rounded-lg bg-stone-100 p-1" role="tablist" aria-label="Status">
          {STATUS_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={status === t.value}
              onClick={() => { setStatus(t.value); setPage(1); }}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                status === t.value ? 'bg-white text-[#163328] shadow-sm' : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="relative min-w-[11rem] flex-1">
          <span className="sr-only">Search by station</span>
          <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            value={station}
            onChange={(e) => { setStation(e.target.value); setPage(1); }}
            placeholder="Search by station"
            className="w-full rounded-lg border border-stone-200 bg-stone-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-[#C48B28]"
          />
        </label>
        <label className="relative min-w-[11rem] flex-1">
          <span className="sr-only">Search by Judge or DR</span>
          <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            value={judge}
            onChange={(e) => { setJudge(e.target.value); setPage(1); }}
            placeholder="Search by Judge or DR"
            className="w-full rounded-lg border border-stone-200 bg-stone-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-[#C48B28]"
          />
        </label>
        {filtered && (
          <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 text-sm font-medium text-stone-500 hover:text-stone-800">
            <FiX className="h-4 w-4" /> Clear
          </button>
        )}
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {/* Returns by day */}
      {isLoading && reports.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white p-12 text-center text-sm text-stone-500">Loading returns…</div>
      ) : days.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <FiFileText className="mx-auto h-8 w-8 text-stone-300" />
          <p className="mt-2 font-semibold text-stone-700">{filtered ? 'No returns match these filters' : 'No returns yet'}</p>
          <p className="text-sm text-stone-500">{filtered ? 'Try another station or judge, or clear the filters.' : 'Start with "New return".'}</p>
        </div>
      ) : (
        <div className={`space-y-4 ${isLoading ? 'opacity-60' : ''}`}>
          {days.map(([key, list]) => {
            const cases = list.reduce((n, r) => n + (r.cases?.length ?? 0), 0);
            const submitted = list.filter((r) => r.status === 'submitted').length;
            const badge = dayBadge(key);
            return (
              <section key={key} className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
                <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-stone-100 bg-stone-50/80 px-4 py-2.5">
                  <h3 className="font-semibold text-stone-900">{key === 'unknown' ? 'No report date' : longDay(key)}</h3>
                  {badge && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{badge}</span>}
                  <span className="ml-auto text-xs text-stone-500">
                    {list.length} return{list.length === 1 ? '' : 's'} · {cases} case{cases === 1 ? '' : 's'} · {submitted} of {list.length} submitted
                  </span>
                </header>
                {/* Phones: one card per return */}
                <ul className="divide-y divide-stone-100 md:hidden">
                  {list.map((r) => {
                    const open = openId === r.id;
                    return (
                      <li key={r.id} className={open ? "bg-amber-50/40" : ""}>
                        <button type="button" onClick={() => setOpenId(open ? null : r.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-stone-900">{r.station}</p>
                            {r.division && <p className="text-xs text-stone-500">{r.division}</p>}
                            <p className="mt-1 text-sm text-stone-700">{r.judge_name ? <><KindTag kind={r.officer_kind} />{r.judge_name}</> : "No Judge or DR yet"}</p>
                            <p className="text-xs text-stone-500">Prepared by {r.prepared_by || "—"}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <StatusPill status={r.status} />
                            <span className="text-xs text-stone-500"><b className="text-stone-900">{r.cases?.length ?? 0}</b> case{(r.cases?.length ?? 0) === 1 ? "" : "s"}</span>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 px-4 pb-3">
                          {r.status === "draft" && (
                            <>
                              <button type="button" onClick={() => navigate(`/staff/service-week/${r.id}/edit`)} className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-700">
                                <FiEdit2 className="h-3.5 w-3.5" /> Edit
                              </button>
                              <button type="button" onClick={() => void handleSubmit(r)} disabled={isSubmitting} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 disabled:opacity-50">
                                <FiCheckCircle className="h-3.5 w-3.5" /> Submit
                              </button>
                            </>
                          )}
                          <button type="button" onClick={() => void handlePdf(r)} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#9C7A1E]">
                            <FiDownload className="h-3.5 w-3.5" /> PDF
                          </button>
                        </div>
                        {open && <div className="px-3 pb-3"><ReportDetail report={r} /></div>}
                      </li>
                    );
                  })}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                      <tr className="border-b border-stone-100">
                        <th className="w-8 px-2 py-2" />
                        <th className="px-3 py-2">Station</th>
                        <th className="px-3 py-2">Judge / DR</th>
                        <th className="px-3 py-2">Prepared by</th>
                        <th className="px-3 py-2 text-right">Cases</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((r) => {
                        const open = openId === r.id;
                        return (
                          <React.Fragment key={r.id}>
                            <tr
                              className={`cursor-pointer border-b border-stone-100 last:border-0 ${open ? 'bg-amber-50/50' : 'hover:bg-stone-50'}`}
                              onClick={() => setOpenId(open ? null : r.id)}
                            >
                              <td className="px-2 py-3 text-stone-400">
                                {open ? <FiChevronDown className="h-4 w-4" /> : <FiChevronRight className="h-4 w-4" />}
                              </td>
                              <td className="px-3 py-3">
                                <p className="font-semibold text-stone-900">{r.station}</p>
                                {r.division && <p className="text-xs text-stone-500">{r.division}</p>}
                              </td>
                              <td className="px-3 py-3 text-stone-800">{r.judge_name ? <><KindTag kind={r.officer_kind} />{r.judge_name}</> : <span className="text-stone-400">—</span>}</td>
                              <td className="px-3 py-3 text-stone-600">{r.prepared_by || <span className="text-stone-400">—</span>}</td>
                              <td className="px-3 py-3 text-right font-semibold tabular-nums text-stone-900">{r.cases?.length ?? 0}</td>
                              <td className="px-3 py-3"><StatusPill status={r.status} /></td>
                              <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end gap-1">
                                  {r.status === 'draft' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => navigate(`/staff/service-week/${r.id}/edit`)}
                                        title="Edit"
                                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                                      >
                                        <FiEdit2 className="h-3.5 w-3.5" /> Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleSubmit(r)}
                                        disabled={isSubmitting}
                                        title="Submit"
                                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                                      >
                                        <FiCheckCircle className="h-3.5 w-3.5" /> Submit
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handlePdf(r)}
                                    title="Download PDF"
                                    aria-label="Download PDF"
                                    className="rounded-md p-1.5 text-[#9C7A1E] hover:bg-[#C48B28]/10"
                                  >
                                    <FiDownload className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {open && (
                              <tr className="border-b border-stone-100 bg-stone-50">
                                <td colSpan={7} className="px-4 py-4">
                                  <ReportDetail report={r} />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Pages */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-sm text-stone-500">
            Page {pagination.page} of {pagination.totalPages} · {pagination.total} return{pagination.total === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={pagination.page <= 1}
              className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={pagination.page >= pagination.totalPages}
              className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ServiceWeekPage;
