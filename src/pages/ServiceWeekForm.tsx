// src/pages/ServiceWeekForm.tsx

import React, { useState, useEffect } from 'react';
import api from '../api/api';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { FiArrowLeft, FiPlus, FiSave, FiSend, FiTrash2 } from 'react-icons/fi';
import {
  createReport,
  updateReport,
  fetchReportById,
  selectIsSubmitting,
  selectCurrentReport,
  selectError,
  clearCurrentReport,
} from '../store/slice/serviceweekSlice';
import { OFFICER_LABELS, weekRange } from '../types/service-week.types';
import type {
  CaseReturnFormValues,
  OfficerKind,
  ServiceWeekFormValues,
  ServiceWeekReport,
  ServiceWeekSchedule,
} from '../types/service-week.types';
import type { AppDispatch } from '../store/store';
//import type { SerializedError } from '@reduxjs/toolkit';

// ─── Outcome options ──────────────────────────────────────────────────────────
const OUTCOME_OPTIONS = [
  { value: 'judgement', label: 'Judgement' },
  { value: 'mention', label: 'Mention' },
  { value: 'withdrawal', label: 'Withdrawal' },
  { value: 'settled', label: 'Settled' },
  { value: 'ruling', label: 'Ruling' },
  { value: 'taxation', label: 'Taxation' },
  { value: 'struckout', label: 'Struck Out' },
  { value: 'other', label: 'Other' },
] as const;

export type OutcomeValue = typeof OUTCOME_OPTIONS[number]['value'];

/** What to write in Remarks, by outcome: what happened in court, in a few words */
const REMARK_HINTS: Record<string, string> = {
  judgement: 'e.g. Judgement delivered; suit dismissed with costs',
  mention: 'e.g. Mention date set; parties to file submissions',
  withdrawal: 'e.g. Suit withdrawn by the plaintiff; no orders as to costs',
  settled: 'e.g. Matter settled; consent recorded and adopted',
  ruling: 'e.g. Ruling delivered; application allowed',
  taxation: 'e.g. Bill of costs taxed and allowed',
  struckout: 'e.g. Suit struck out for want of prosecution',
};
const remarkHint = (outcome: string, other: boolean): string =>
  (!other && REMARK_HINTS[outcome]) || (outcome || other ? 'Say what happened in court' : 'e.g. Judgement delivered');

/** An outcome typed under "Other" is any text that is not one of the listed choices. */
const isOtherOutcome = (value: string): boolean =>
  value !== '' && !OUTCOME_OPTIONS.some((o) => o.value === value && o.value !== 'other');

// ─── Dates, by the Nairobi calendar ─────────────────────────────────────────
const nairobiDay = (date: Date): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(date);

const getTodayDate = (): string => nairobiDay(new Date());

const getDateDaysAgo = (days: number): string => nairobiDay(new Date(Date.now() - days * 86_400_000));

/** A date box only understands "2026-11-25", not a full timestamp. */
const dayOnly = (value: string | null | undefined, fallback: string): string => (value ? value.slice(0, 10) : fallback);

const initialCase: CaseReturnFormValues = {
  serial_number: 1,
  case_number: '',
  cause_listed_activity: '',
  outcome: '',
  outcome_date: '',
  remarks: '',
};

// ─── Empty form with default values ────────────────────────────────────────
const emptyForm: ServiceWeekFormValues = {
  station: '',
  division: '',
  week_start: getDateDaysAgo(7),  // ← 7 days ago as default
  week_end: getTodayDate(),        // ← today as default
  date: getTodayDate(),            // ← today as default
  schedule_id: '',
  officer_kind: '',
  judge_name: '',
  cases: [{ ...initialCase }],
  prepared_by: '',
  prepared_designation: '',
  prepared_date: getTodayDate(),   // ← today as default
};

// ─── Pure mapping function ──────────────────────────────────────────────────
function mapReportToFormValues(report: ServiceWeekReport): ServiceWeekFormValues {
  return {
    station: report.station,
    division: report.division || '',
    week_start: dayOnly(report.week_start, getDateDaysAgo(7)),
    week_end: dayOnly(report.week_end, getTodayDate()),
    date: dayOnly(report.date, getTodayDate()),
    schedule_id: report.schedule_id ?? '',
    officer_kind: report.officer_kind ?? '',
    judge_name: report.judge_name,
    cases: (report.cases.length ? report.cases : [{ ...initialCase, serial_number: 1, remarks: '' }]).map((c, i) => ({
      serial_number: Number(c.serial_number) || i + 1,
      case_number: c.case_number,
      cause_listed_activity: c.cause_listed_activity,
      outcome: c.outcome,
      outcome_date: dayOnly(c.outcome_date, ''),
      remarks: c.remarks || '',
    })),
    prepared_by: report.prepared_by,
    prepared_designation: report.prepared_designation,
    prepared_date: dayOnly(report.prepared_date, getTodayDate()),
  };
}

/**
 * Outer component: owns the fetch-on-mount effect (a legitimate effect —
 * synchronizing with an external system, the API/Redux store) and decides
 * whether to show a loading state or the actual form.
 */
const ServiceWeekForm: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id;

  const currentReport = useSelector(selectCurrentReport);
  const error = useSelector(selectError);

  useEffect(() => {
    if (isEdit && id) {
      dispatch(fetchReportById(id));
    }
    return () => {
      dispatch(clearCurrentReport());
    };
  }, [dispatch, id, isEdit]);

  // Still loading the report we're supposed to edit — don't mount the form yet.
  if (isEdit && !currentReport) {
    return (
      <div className="max-w-5xl mx-auto p-6 text-sm text-stone-500">
        {error ? (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">{error}</div>
        ) : (
          'Loading report…'
        )}
      </div>
    );
  }

  // key={id ?? 'new'} forces a fresh mount (and fresh lazy-initial-state)
  // whenever we switch between editing different reports or start a new one.
  return (
    <ServiceWeekFormInner
      key={id ?? 'new'}
      isEdit={isEdit}
      initialValues={isEdit && currentReport ? mapReportToFormValues(currentReport) : emptyForm}
    />
  );
};

/**
 * Inner component: pure form. Initial state is derived once via a lazy
 * initializer — no effect, no setState-after-mount, no cascading render.
 */
const ServiceWeekFormInner: React.FC<{
  isEdit: boolean;
  initialValues: ServiceWeekFormValues;
}> = ({ isEdit, initialValues }) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const isSubmitting = useSelector(selectIsSubmitting);
  const error = useSelector(selectError);

  const [formData, setFormData] = useState<ServiceWeekFormValues>(() => initialValues);
  const [problems, setProblems] = useState<string[]>([]);
  // Which rows have "Other" chosen, so their text box shows (one entry per case row, in the same order)
  const [isOtherSelected, setIsOtherSelected] = useState<boolean[]>(() => initialValues.cases.map((c) => isOtherOutcome(c.outcome)));

  // The service weeks set by the Deputy Registrars; the court assistant chooses from them
  const [weeks, setWeeks] = useState<ServiceWeekSchedule[] | null>(null);
  const [weeksError, setWeeksError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { data } = await api.get('/service-week/weeks');
        if (live) setWeeks(data.data ?? []);
      } catch {
        if (live) { setWeeks([]); setWeeksError('Could not load the service weeks. Check your connection and reload the page.'); }
      }
    })();
    return () => { live = false; };
  }, []);

  const week = weeks?.find((w) => w.id === formData.schedule_id) ?? null;
  const kindsInWeek = (w: ServiceWeekSchedule | null) => (['judge', 'dr'] as OfficerKind[]).filter((k) => w?.officers.some((o) => o.kind === k));
  const namesFor = (w: ServiceWeekSchedule | null, k: OfficerKind | '') => (w && k ? w.officers.filter((o) => o.kind === k).map((o) => o.name) : []);

  /** Choosing the week fills in the station and dates; a Judge or DR not sitting that week is cleared */
  const chooseWeek = (weekId: string) => {
    const w = weeks?.find((x) => x.id === weekId) ?? null;
    setFormData((prev) => {
      if (!w) return { ...prev, schedule_id: '' };
      const kinds = kindsInWeek(w);
      const kind: OfficerKind | '' = kinds.length === 1 ? kinds[0] : kinds.includes(prev.officer_kind as OfficerKind) ? prev.officer_kind : '';
      const names = namesFor(w, kind);
      const name = names.includes(prev.judge_name) ? prev.judge_name : names.length === 1 ? names[0] : '';
      const today = getTodayDate();
      const inWeek = (d: string) => d >= w.start_date && d <= w.end_date;
      const date = inWeek(prev.date) ? prev.date : inWeek(today) ? today : w.start_date;
      return { ...prev, schedule_id: w.id, station: w.station_name, week_start: w.start_date, week_end: w.end_date, officer_kind: kind, judge_name: name, date };
    });
  };

  const chooseKind = (kind: OfficerKind) => {
    setFormData((prev) => {
      const names = namesFor(week, kind);
      return { ...prev, officer_kind: kind, judge_name: names.includes(prev.judge_name) ? prev.judge_name : names.length === 1 ? names[0] : '' };
    });
  };

  const updateField = <K extends keyof ServiceWeekFormValues>(
    field: K,
    value: ServiceWeekFormValues[K]
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const updateCase = (index: number, field: keyof CaseReturnFormValues, value: string | number) => {
    const updatedCases = [...formData.cases];
    updatedCases[index] = { ...updatedCases[index], [field]: value };
    setFormData((prev) => ({ ...prev, cases: updatedCases }));
  };

  const handleOutcomeChange = (index: number, value: string) => {
    // Update the outcome value
    updateCase(index, 'outcome', value);
    
    setIsOtherSelected((prev) => formData.cases.map((_, i) => (i === index ? value === 'other' : Boolean(prev[i]))));

    // "Other" starts empty, ready for the person to type their own wording
    if (value === 'other') updateCase(index, 'outcome', '');
    // No outcome, no date
    if (value === '') updateCase(index, 'outcome_date', '');
  };

  const handleOtherInputChange = (index: number, value: string) => {
    // Store the custom text in the outcome field
    updateCase(index, 'outcome', value);
  };

  const addCase = () => {
    setFormData((prev) => ({
      ...prev,
      cases: [...prev.cases, { ...initialCase, serial_number: prev.cases.length + 1 }],
    }));
    // New row doesn't have "other" selected
  };

  const removeCase = (index: number) => {
    if (formData.cases.length <= 1) return;
    const updated = formData.cases.filter((_, i) => i !== index);
    const renumbered = updated.map((c, i) => ({ ...c, serial_number: i + 1 }));
    setFormData((prev) => ({ ...prev, cases: renumbered }));
    
    setIsOtherSelected((prev) => formData.cases.map((_, i) => Boolean(prev[i])).filter((_, i) => i !== index));
  };

  // The choice (draft or submit) is passed straight in. It used to be kept in state, which had not changed yet
  // when "Save as Draft" sent the form, so a draft could go in as submitted.
  const save = async (asDraft: boolean) => {
    if (isSubmitting) return;

    const blank = (v: unknown) => !String(v ?? '').trim();
    const errors: string[] = [];
    if (blank(formData.schedule_id)) errors.push('Choose the service week');

    // A draft only needs the service week. Everything else is checked when the report is submitted.
    if (!asDraft) {
      if (blank(formData.officer_kind)) errors.push('Choose whether it is a Judge or a DR');
      else if (blank(formData.judge_name)) errors.push(`Choose the ${OFFICER_LABELS[formData.officer_kind as OfficerKind]}`);
      if (blank(formData.date)) errors.push('Report Date is required');
      else if (week && (formData.date < week.start_date || formData.date > week.end_date)) errors.push(`The report date must be within the service week (${weekRange(week.start_date, week.end_date)})`);
      if (blank(formData.prepared_by)) errors.push('Prepared By Name is required');
      if (blank(formData.prepared_designation)) errors.push('Designation is required');
      if (formData.cases.length === 0) errors.push('Please add at least one case');
      formData.cases.forEach((c, i) => {
        const gaps = [blank(c.case_number) && 'case number', blank(c.cause_listed_activity) && 'activity', blank(c.outcome) && 'outcome',
          !blank(c.outcome) && blank(c.outcome_date) && 'next date', blank(c.remarks) && 'remarks'].filter(Boolean);
        if (gaps.length) errors.push(`Case #${i + 1} is missing: ${gaps.join(', ')}`);
        else if (formData.week_start && c.outcome_date < formData.week_start) errors.push(`Case #${i + 1}: the next date is before the service week`);
      });
    }

    setProblems([]);
    if (errors.length > 0) {
      setProblems(errors);
      toast.error(errors.length === 1 ? errors[0] : `${errors.length} things to fix before submitting`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!asDraft && !window.confirm('Submit this report? It cannot be edited after submission.')) return;

    // Rows nobody has typed anything into are left out
    const rows = formData.cases.filter((c) => !blank(c.case_number) || !blank(c.cause_listed_activity) || !blank(c.outcome) || !blank(c.remarks));

    const payload = {
      station: formData.station.trim(),
      division: formData.division ?? '',
      week_start: formData.week_start || getDateDaysAgo(7),
      week_end: formData.week_end || getTodayDate(),
      date: formData.date || getTodayDate(),
      judge_name: formData.judge_name,
      schedule_id: formData.schedule_id || null,
      officer_kind: formData.officer_kind || null,
      cases: rows.map((c, i) => ({
        serial_number: Number(c.serial_number) || i + 1,
        case_number: c.case_number,
        cause_listed_activity: c.cause_listed_activity,
        outcome: c.outcome,
        outcome_date: c.outcome && c.outcome_date ? c.outcome_date : undefined,
        remarks: c.remarks || undefined,
      })),
      prepared_by: formData.prepared_by,
      prepared_designation: formData.prepared_designation,
      prepared_date: formData.prepared_date || undefined,
    };

    try {
      if (isEdit && id) {
        await dispatch(updateReport({ id, data: { ...payload, status: asDraft ? 'draft' : 'submitted' } })).unwrap();
      } else {
        await dispatch(createReport({ ...payload, saveAsDraft: asDraft })).unwrap();
      }
      toast.success(asDraft ? 'Draft saved' : 'Return submitted');
      navigate('/staff/service-week');
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Could not save the return');
    }
  };

  // Pressing Enter in a box saves a draft: nothing is ever submitted by accident
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void save(true);
  };

  const label = 'mb-1 block text-xs font-semibold text-stone-700';
  const input =
    'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-[#C48B28]';
  const cell =
    'w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-[#C48B28]';
  const filledCases = formData.cases.filter((c) => c.case_number.trim()).length;
  // The date box shows as soon as an outcome is chosen (or "Other" is picked)
  const hasOutcome = (i: number) => !!formData.cases[i]?.outcome || !!isOtherSelected[i];
  const anyOutcome = formData.cases.some((_, i) => hasOutcome(i));

  return (
    <form id="serviceWeekForm" onSubmit={handleSubmit} noValidate className="mx-auto max-w-5xl space-y-5 pb-24">
      {/* Title */}
      <div>
        <Link to="/staff/service-week" className="inline-flex items-center gap-1 text-sm font-medium text-stone-500 hover:text-stone-800">
          <FiArrowLeft className="h-4 w-4" /> Reports
        </Link>
        <h2 className="mt-1 font-serif text-2xl font-bold text-[#163328]">
          {isEdit ? 'Edit draft return' : 'New service week return'}
        </h2>
        <p className="text-sm text-stone-500">
          Save a draft at any time. Submit when the day's cases are complete: a submitted return cannot be changed.
        </p>
      </div>

      {(problems.length > 0 || error) && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
          {error && <p className="font-medium">{error}</p>}
          {problems.length > 0 && (
            <>
              <p className="font-semibold">Before submitting, please fix:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {problems.slice(0, 12).map((p) => <li key={p}>{p}</li>)}
                {problems.length > 12 && <li>…and {problems.length - 12} more</li>}
              </ul>
            </>
          )}
        </div>
      )}

      {/* Service week, court and who sat */}
      <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-[11px] font-bold uppercase tracking-wide text-[#9C7A1E]">Service week and court</h3>
        {weeks !== null && weeks.length === 0 && !weeksError && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            No service week is open right now. The Deputy Registrar's office sets each service week: ask them to add yours.
          </p>
        )}
        {weeksError && <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{weeksError}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="sw-week">Service week *</label>
            <select id="sw-week" value={formData.schedule_id} onChange={(e) => chooseWeek(e.target.value)} className={input} disabled={weeks === null}>
              <option value="">{weeks === null ? 'Loading…' : 'Choose the station and week…'}</option>
              {(weeks ?? []).map((w) => (
                <option key={w.id} value={w.id}>{w.station_name} · {weekRange(w.start_date, w.end_date)}</option>
              ))}
              {formData.schedule_id && weeks && !week && (
                <option value={formData.schedule_id}>{formData.station} · {weekRange(formData.week_start, formData.week_end)} (closed)</option>
              )}
            </select>
            {!formData.schedule_id && formData.station && (
              <p className="mt-1 text-xs text-amber-700">This draft was started for "{formData.station}". Choose its service week.</p>
            )}
          </div>
          <div>
            <label className={label} htmlFor="sw-division">Division</label>
            <input id="sw-division" value={formData.division} onChange={(e) => updateField('division', e.target.value)} className={input} placeholder="e.g. Criminal" />
          </div>
          <div>
            <label className={label} htmlFor="sw-date">Report date *</label>
            <input id="sw-date" type="date" value={formData.date} min={week?.start_date} max={week?.end_date}
              onChange={(e) => updateField('date', e.target.value)} className={input} />
          </div>
          <div>
            <span className={label} id="sw-kind-label">Sitting *</span>
            <div role="radiogroup" aria-labelledby="sw-kind-label" className="grid grid-cols-2 rounded-lg border border-stone-300 bg-stone-50 p-0.5">
              {(['judge', 'dr'] as OfficerKind[]).map((k) => {
                const on = formData.officer_kind === k;
                const offered = !week || kindsInWeek(week).includes(k);
                return (
                  <button key={k} type="button" role="radio" aria-checked={on} onClick={() => chooseKind(k)} disabled={!week || !offered}
                    title={week && !offered ? `No ${OFFICER_LABELS[k]} is set for this service week` : undefined}
                    className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'bg-[#163328] text-white shadow-sm' : 'text-stone-600 hover:bg-white'}`}>
                    {OFFICER_LABELS[k]}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className={label} htmlFor="sw-judge">{formData.officer_kind ? OFFICER_LABELS[formData.officer_kind] : 'Judge or DR'} *</label>
            <select id="sw-judge" value={formData.judge_name} onChange={(e) => updateField('judge_name', e.target.value)} className={input}
              disabled={!week || !formData.officer_kind}>
              <option value="">{!week ? 'Choose the service week first' : !formData.officer_kind ? 'Choose Judge or DR first' : `Choose the ${OFFICER_LABELS[formData.officer_kind]}…`}</option>
              {namesFor(week, formData.officer_kind).map((n) => <option key={n} value={n}>{n}</option>)}
              {formData.judge_name && week && formData.officer_kind && !namesFor(week, formData.officer_kind).includes(formData.judge_name) && (
                <option value={formData.judge_name}>{formData.judge_name} (not set for this week)</option>
              )}
            </select>
          </div>
        </div>
      </section>

      {/* Cases */}
      <section className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
          <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#9C7A1E]">
            Cases <span className="ml-1 font-semibold text-stone-400">{filledCases} of {formData.cases.length} filled in</span>
          </h3>
          <p className="hidden text-xs text-stone-500 sm:block">Remarks: say what happened, e.g. "Judgement delivered; suit dismissed with costs".</p>
        </div>
        {/* Phones: each case as a card */}
        <ol className="divide-y divide-stone-100 md:hidden">
          {formData.cases.map((caseItem, index) => (
            <li key={index} className="space-y-2 px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-stone-500">Case {index + 1}</span>
                <button
                  type="button"
                  onClick={() => removeCase(index)}
                  disabled={formData.cases.length <= 1}
                  aria-label={`Remove case ${index + 1}`}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 disabled:opacity-30"
                >
                  <FiTrash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              <input value={caseItem.case_number} onChange={(e) => updateCase(index, 'case_number', e.target.value)} className={cell} placeholder="Case number, e.g. HCCRA/E082/2024" aria-label={`Case ${index + 1}: case number`} />
              <input value={caseItem.cause_listed_activity} onChange={(e) => updateCase(index, 'cause_listed_activity', e.target.value)} className={cell} placeholder="Cause-listed activity, e.g. Hearing" aria-label={`Case ${index + 1}: cause-listed activity`} />
              <select value={isOtherSelected[index] ? 'other' : caseItem.outcome} onChange={(e) => handleOutcomeChange(index, e.target.value)} className={cell} aria-label={`Case ${index + 1}: outcome`}>
                <option value="">Outcome…</option>
                {OUTCOME_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
              {isOtherSelected[index] && (
                <input value={caseItem.outcome} onChange={(e) => handleOtherInputChange(index, e.target.value)} placeholder="Type the outcome" className={`${cell} border-amber-300 bg-amber-50`} aria-label={`Case ${index + 1}: other outcome`} />
              )}
              {hasOutcome(index) && (
                <label className="flex items-center gap-2 text-xs font-semibold text-stone-600">
                  <span className="w-24 shrink-0">Next date *</span>
                  <input type="date" value={caseItem.outcome_date} min={formData.week_start || undefined}
                    onChange={(e) => updateCase(index, 'outcome_date', e.target.value)} className={cell} aria-label={`Case ${index + 1}: next date`} />
                </label>
              )}
              <input value={caseItem.remarks} onChange={(e) => updateCase(index, 'remarks', e.target.value)} className={cell} placeholder={`Remarks *: ${remarkHint(caseItem.outcome, !!isOtherSelected[index])}`} aria-label={`Case ${index + 1}: remarks`} />
            </li>
          ))}
        </ol>
        <div className="hidden overflow-x-auto md:block">
          <table className={`w-full text-sm ${anyOutcome ? 'min-w-[880px]' : 'min-w-[720px]'}`}>
            <thead className="bg-stone-50 text-left text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              <tr>
                <th className="w-12 px-3 py-2">#</th>
                <th className="px-2 py-2">Case number</th>
                <th className="px-2 py-2">Cause-listed activity</th>
                <th className="w-48 px-2 py-2">Outcome</th>
                {anyOutcome && <th className="w-40 px-2 py-2">Next date *</th>}
                <th className="px-2 py-2">Remarks *</th>
                <th className="w-12 px-2 py-2"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {formData.cases.map((caseItem, index) => (
                <tr key={index} className="align-top">
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-stone-400">{index + 1}</td>
                  <td className="px-2 py-2">
                    <input
                      value={caseItem.case_number}
                      onChange={(e) => updateCase(index, 'case_number', e.target.value)}
                      className={cell}
                      placeholder="e.g. HCCRA/E082/2024"
                      aria-label={`Case ${index + 1}: case number`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={caseItem.cause_listed_activity}
                      onChange={(e) => updateCase(index, 'cause_listed_activity', e.target.value)}
                      className={cell}
                      placeholder="e.g. Hearing"
                      aria-label={`Case ${index + 1}: cause-listed activity`}
                    />
                  </td>
                  <td className="space-y-1.5 px-2 py-2">
                    <select
                      value={isOtherSelected[index] ? 'other' : caseItem.outcome}
                      onChange={(e) => handleOutcomeChange(index, e.target.value)}
                      className={cell}
                      aria-label={`Case ${index + 1}: outcome`}
                    >
                      <option value="">Choose…</option>
                      {OUTCOME_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                    {isOtherSelected[index] && (
                      <input
                        value={caseItem.outcome}
                        onChange={(e) => handleOtherInputChange(index, e.target.value)}
                        placeholder="Type the outcome"
                        className={`${cell} border-amber-300 bg-amber-50`}
                        aria-label={`Case ${index + 1}: other outcome`}
                        autoFocus
                      />
                    )}
                  </td>
                  {anyOutcome && (
                    <td className="px-2 py-2">
                      {hasOutcome(index) ? (
                        <input
                          type="date"
                          value={caseItem.outcome_date}
                          min={formData.week_start || undefined}
                          onChange={(e) => updateCase(index, 'outcome_date', e.target.value)}
                          className={`${cell} ${caseItem.outcome_date ? '' : 'border-amber-300 bg-amber-50'}`}
                          aria-label={`Case ${index + 1}: next date`}
                        />
                      ) : (
                        <span className="block px-2 py-1.5 text-stone-300">—</span>
                      )}
                    </td>
                  )}
                  <td className="px-2 py-2">
                    <input
                      value={caseItem.remarks}
                      onChange={(e) => updateCase(index, 'remarks', e.target.value)}
                      className={cell}
                      placeholder="What happened in court"
                      aria-label={`Case ${index + 1}: remarks`}
                    />
                    {!caseItem.remarks.trim() && (
                      <p className="mt-1 text-[11px] leading-snug text-stone-400">{remarkHint(caseItem.outcome, !!isOtherSelected[index])}</p>
                    )}
                  </td>
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeCase(index)}
                      disabled={formData.cases.length <= 1}
                      title="Remove this case"
                      aria-label={`Remove case ${index + 1}`}
                      className="rounded-md p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <FiTrash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-stone-100 px-5 py-3">
          <button
            type="button"
            onClick={addCase}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#163328] px-3 py-1.5 text-sm font-semibold text-[#163328] hover:bg-[#163328] hover:text-white"
          >
            <FiPlus className="h-4 w-4" /> Add case
          </button>
        </div>
      </section>

      {/* Prepared by */}
      <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-[11px] font-bold uppercase tracking-wide text-[#9C7A1E]">Prepared by (court assistant)</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className={label} htmlFor="sw-by">Name *</label>
            <input id="sw-by" value={formData.prepared_by} onChange={(e) => updateField('prepared_by', e.target.value)} className={input} />
          </div>
          <div>
            <label className={label} htmlFor="sw-designation">Designation *</label>
            <input id="sw-designation" value={formData.prepared_designation} onChange={(e) => updateField('prepared_designation', e.target.value)} className={input} placeholder="e.g. Court Assistant" />
          </div>
          <div>
            <label className={label} htmlFor="sw-prepared">Date</label>
            <input id="sw-prepared" type="date" value={formData.prepared_date} onChange={(e) => updateField('prepared_date', e.target.value)} className={input} />
          </div>
        </div>
      </section>

      {/* Actions, always in view */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-2 px-4 py-3 sm:px-6">
          <button type="button" onClick={() => navigate('/staff/service-week')} className="mr-auto text-sm font-medium text-stone-500 hover:text-stone-800">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void save(true)}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            <FiSave className="h-4 w-4" /> {isSubmitting ? 'Saving…' : 'Save draft'}
          </button>
          <button
            type="button"
            onClick={() => void save(false)}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#163328] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0f241c] disabled:opacity-50"
          >
            <FiSend className="h-4 w-4" /> {isSubmitting ? 'Submitting…' : 'Submit return'}
          </button>
        </div>
      </div>
    </form>
  );
};

export default ServiceWeekForm;