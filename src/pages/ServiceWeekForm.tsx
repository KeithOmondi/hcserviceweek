// src/pages/ServiceWeekForm.tsx

import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import {
  createReport,
  updateReport,
  fetchReportById,
  selectIsSubmitting,
  selectCurrentReport,
  selectError,
  clearCurrentReport,
} from '../store/slice/serviceweekSlice';
import type {
  CaseReturnFormValues,
  ServiceWeekFormValues,
  ServiceWeekReport,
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
  remarks: '',
};

// ─── Empty form with default values ────────────────────────────────────────
const emptyForm: ServiceWeekFormValues = {
  station: '',
  division: '',
  week_start: getDateDaysAgo(7),  // ← 7 days ago as default
  week_end: getTodayDate(),        // ← today as default
  date: getTodayDate(),            // ← today as default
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
    judge_name: report.judge_name,
    cases: (report.cases.length ? report.cases : [{ ...initialCase, serial_number: 1, remarks: '' }]).map((c, i) => ({
      serial_number: Number(c.serial_number) || i + 1,
      case_number: c.case_number,
      cause_listed_activity: c.cause_listed_activity,
      outcome: c.outcome,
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
  // Which rows have "Other" chosen, so their text box shows (one entry per case row, in the same order)
  const [isOtherSelected, setIsOtherSelected] = useState<boolean[]>(() => initialValues.cases.map((c) => isOtherOutcome(c.outcome)));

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
    if (blank(formData.station)) errors.push('Station is required');

    // A draft only needs the station. Everything else is checked when the report is submitted.
    if (!asDraft) {
      if (blank(formData.judge_name)) errors.push('Judge Name is required');
      if (blank(formData.date)) errors.push('Report Date is required');
      if (blank(formData.prepared_by)) errors.push('Prepared By Name is required');
      if (blank(formData.prepared_designation)) errors.push('Designation is required');
      if (formData.cases.length === 0) errors.push('Please add at least one case');
      formData.cases.forEach((c, i) => {
        const gaps = [blank(c.case_number) && 'case number', blank(c.cause_listed_activity) && 'activity', blank(c.outcome) && 'outcome'].filter(Boolean);
        if (gaps.length) errors.push(`Case #${i + 1} is missing: ${gaps.join(', ')}`);
      });
    }

    if (errors.length > 0) {
      alert(`Please fix the following:\n\n${errors.slice(0, 12).join('\n')}${errors.length > 12 ? '\n…and more' : ''}`);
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
      cases: rows.map((c, i) => ({
        serial_number: Number(c.serial_number) || i + 1,
        case_number: c.case_number,
        cause_listed_activity: c.cause_listed_activity,
        outcome: c.outcome,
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
      alert(asDraft ? '✅ Draft saved' : '✅ Report submitted');
      navigate('/staff/service-week');
    } catch (err) {
      alert(`❌ ${typeof err === 'string' ? err : 'Failed to save the report'}`);
    }
  };

  // Pressing Enter in a box saves a draft: nothing is ever submitted by accident
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void save(true);
  };

  return (
    <form id="serviceWeekForm" onSubmit={handleSubmit} noValidate className="max-w-5xl mx-auto space-y-6">
      <div className="bg-white border border-stone-200 rounded-xl shadow-sm p-6">
        <h2 className="text-lg font-bold text-[#1E4620] mb-4">
          {isEdit ? 'Edit Service Week Report' : 'DAILY SERVICE WEEK RETURN FORM'}
        </h2>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm mb-4">
            {error}
          </div>
        )}

        {/* Report Details */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Station *</label>
            <input
              type="text"
              value={formData.station}
              onChange={(e) => updateField('station', e.target.value)}
              required
              className="w-full border border-stone-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Division</label>
            <input
              type="text"
              value={formData.division}
              onChange={(e) => updateField('division', e.target.value)}
              className="w-full border border-stone-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Judge Name *</label>
            <input
              type="text"
              value={formData.judge_name}
              onChange={(e) => updateField('judge_name', e.target.value)}
              required
              className="w-full border border-stone-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Dates - Only Report Date remains */}
        <div className="grid grid-cols-1 md:grid-cols-1 gap-4 mb-6">
          <div className="max-w-xs">
            <label className="block text-xs font-semibold text-stone-700 mb-1">Report Date *</label>
            <input
              type="date"
              value={formData.date}
              onChange={(e) => updateField('date', e.target.value)}
              required
              className="w-full border border-stone-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Cases Table */}
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#9C7A1E] mt-4 mb-2">
          Cases ({formData.cases.length})
        </h3>
        <div className="overflow-x-auto border border-stone-200 rounded-lg">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-2 py-2 text-left text-xs font-semibold text-gray-600">#</th>
                <th className="px-2 py-2 text-left text-xs font-semibold text-gray-600">Case Number</th>
                <th className="px-2 py-2 text-left text-xs font-semibold text-gray-600">Activity</th>
                <th className="px-2 py-2 text-left text-xs font-semibold text-gray-600">Outcome</th>
                <th className="px-2 py-2 text-left text-xs font-semibold text-gray-600">Remarks</th>
                <th className="px-2 py-2 text-center text-xs font-semibold text-gray-600">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {formData.cases.map((caseItem, index) => (
                <React.Fragment key={index}>
                  <tr>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        value={caseItem.serial_number}
                        onChange={(e) => updateCase(index, 'serial_number', Number(e.target.value))}
                        className="w-full border border-stone-300 rounded px-1 py-1 text-sm"
                        min="1"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={caseItem.case_number}
                        onChange={(e) => updateCase(index, 'case_number', e.target.value)}
                        className="w-full border border-stone-300 rounded px-2 py-1 text-sm"
                        placeholder="e.g. HCCRA/E082/2024"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={caseItem.cause_listed_activity}
                        onChange={(e) => updateCase(index, 'cause_listed_activity', e.target.value)}
                        className="w-full border border-stone-300 rounded px-2 py-1 text-sm"
                        placeholder="e.g. Mention"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={isOtherSelected[index] ? 'other' : caseItem.outcome}
                        onChange={(e) => handleOutcomeChange(index, e.target.value)}
                        className="w-full border border-stone-300 rounded px-2 py-1 text-sm bg-white"
                      >
                        <option value="">Select outcome...</option>
                        {OUTCOME_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={caseItem.remarks}
                        onChange={(e) => updateCase(index, 'remarks', e.target.value)}
                        className="w-full border border-stone-300 rounded px-2 py-1 text-sm"
                        placeholder="Optional remarks"
                      />
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeCase(index)}
                        className="text-red-600 hover:text-red-800 text-xs font-medium"
                        disabled={formData.cases.length <= 1}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                  {/* ─── "Other" input row ───────────────────────────────────── */}
                  {isOtherSelected[index] && (
                    <tr className="bg-amber-50/50">
                      <td colSpan={2} className="px-2 py-1.5 text-right">
                        <span className="text-xs font-medium text-amber-700">Other Outcome:</span>
                      </td>
                      <td colSpan={3} className="px-2 py-1.5">
                        <input
                          type="text"
                          value={caseItem.outcome}
                          onChange={(e) => handleOtherInputChange(index, e.target.value)}
                          placeholder="Please specify the outcome..."
                          className="w-full border border-amber-300 rounded px-2 py-1 text-sm bg-white focus:ring-2 focus:ring-amber-500 focus:border-transparent outline-none"
                          autoFocus
                        />
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <span className="text-xs text-amber-600">✏️</span>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          onClick={addCase}
          className="mt-2 text-xs font-semibold text-[#1E4620] border border-[#1E4620] rounded-md px-3 py-1.5 hover:bg-stone-50"
        >
          + Add Case
        </button>

        {/* Signatures - Only Prepared By remains */}
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#9C7A1E] mt-6 mb-2">Prepared By</h3>
        <div className="grid grid-cols-1 md:grid-cols-1 gap-4">
          <div className="p-3 border border-stone-200 rounded-lg max-w-md">
            <h4 className="text-sm font-semibold text-stone-700 mb-2">Court Assistant</h4>
            <div className="space-y-2">
              <input
                type="text"
                placeholder="Name"
                value={formData.prepared_by}
                onChange={(e) => updateField('prepared_by', e.target.value)}
                className="w-full border border-stone-300 rounded-md px-2 py-1.5 text-sm"
              />
              <input
                type="text"
                placeholder="Designation"
                value={formData.prepared_designation}
                onChange={(e) => updateField('prepared_designation', e.target.value)}
                className="w-full border border-stone-300 rounded-md px-2 py-1.5 text-sm"
              />
              <input
                type="date"
                value={formData.prepared_date}
                onChange={(e) => updateField('prepared_date', e.target.value)}
                className="w-full border border-stone-300 rounded-md px-2 py-1.5 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Submit Buttons */}
        <div className="flex flex-wrap items-center gap-3 mt-6 pt-4 border-t border-stone-200">
          <button
            type="button"
            onClick={() => void save(false)}
            disabled={isSubmitting}
            className="bg-[#1E4620] text-white text-sm font-semibold rounded-md px-4 py-2 hover:bg-[#132A1D] disabled:opacity-50"
          >
            {isSubmitting ? 'Submitting...' : isEdit ? 'Update & Submit' : 'Submit'}
          </button>

          <button
            type="button"
            onClick={() => void save(true)}
            disabled={isSubmitting}
            className="bg-stone-600 text-white text-sm font-semibold rounded-md px-4 py-2 hover:bg-stone-700 disabled:opacity-50"
          >
            {isSubmitting ? 'Saving...' : 'Save as Draft'}
          </button>

          <button
            type="button"
            onClick={() => navigate('/staff/service-week')}
            className="text-sm text-gray-600 hover:text-gray-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
};

export default ServiceWeekForm;