// src/types/service-week.types.ts

// ─── Core Types ────────────────────────────────────────────────────────────

export type ServiceWeekStatus = 'draft' | 'submitted';

/** Who sat: a Judge or a Deputy Registrar */
export type OfficerKind = 'judge' | 'dr';

export const OFFICER_LABELS: Record<OfficerKind, string> = { judge: 'Judge', dr: 'DR' };

/** "Judge" or "DR"; older returns that did not say show "Judge / DR" */
export const officerLabel = (kind?: OfficerKind | null): string => (kind ? OFFICER_LABELS[kind] : 'Judge / DR');

/** "4–8 Jan 2027", "28 Jan – 2 Feb 2027" */
export const weekRange = (start: string, end: string): string => {
  const d = (s: string) => new Date(`${s.slice(0, 10)}T12:00:00`);
  const a = d(start), b = d(end);
  const dm = (x: Date) => x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return `${a.getDate()}–${dm(b)} ${b.getFullYear()}`;
  if (a.getFullYear() === b.getFullYear()) return `${dm(a)} – ${dm(b)} ${b.getFullYear()}`;
  return `${dm(a)} ${a.getFullYear()} – ${dm(b)} ${b.getFullYear()}`;
};

/** A service week as set by the Deputy Registrars: station, dates, and who sits */
export interface ServiceWeekSchedule {
  id: string;
  station_name: string;
  start_date: string;
  end_date: string;
  officers: { kind: OfficerKind; name: string }[];
}

export interface CaseReturn {
  serial_number: number;
  case_number: string;
  cause_listed_activity: string;
  outcome: string;
  /** The date that goes with the outcome (e.g. the next mention date, the judgement date) */
  outcome_date?: string;
  remarks?: string;
}

export interface ServiceWeekReport {
  id: string;
  station: string;
  division?: string;
  week_start: string;
  week_end: string;
  date: string;
  judge_name: string;
  schedule_id?: string | null;
  officer_kind?: OfficerKind | null;
  cases: CaseReturn[];
  status: ServiceWeekStatus;
  prepared_by: string;
  prepared_designation: string;
  prepared_signature?: string;
  prepared_date?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  submitted_at?: string;
}

export interface CreateServiceWeekPayload {
  station: string;
  division?: string;
  week_start: string;
  week_end: string;
  date: string;
  judge_name: string;
  schedule_id?: string | null;
  officer_kind?: OfficerKind | null;
  cases: CaseReturn[];
  prepared_by: string;
  prepared_designation: string;
  prepared_date?: string;
  saveAsDraft?: boolean;
}

export interface UpdateServiceWeekPayload {
  station?: string;
  division?: string;
  week_start?: string;
  week_end?: string;
  date?: string;
  judge_name?: string;
  schedule_id?: string | null;
  officer_kind?: OfficerKind | null;
  cases?: CaseReturn[];
  prepared_by?: string;
  prepared_designation?: string;
  prepared_date?: string;
  status?: ServiceWeekStatus;
}

export interface ServiceWeekFilters {
  station?: string;
  judge_name?: string;
  week_start?: string;
  week_end?: string;
  status?: ServiceWeekStatus;
  limit?: number;
  offset?: number;
}

// ─── Response Types ──────────────────────────────────────────────────────

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ─── Slice State ─────────────────────────────────────────────────────────

export interface ServiceWeekState {
  reports: ServiceWeekReport[];
  currentReport: ServiceWeekReport | null;
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  filters: ServiceWeekFilters;
}

// ─── Constants ────────────────────────────────────────────────────────────

export const SERVICE_WEEK_STATUS_LABELS: Record<ServiceWeekStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
};

export const SERVICE_WEEK_STATUS_COLORS: Record<ServiceWeekStatus, string> = {
  draft: 'bg-amber-100 text-amber-800',
  submitted: 'bg-emerald-100 text-emerald-800',
};

// ─── Form Types ────────────────────────────────────────────────────────────

export interface ServiceWeekFormValues {
  station: string;
  division: string;
  week_start: string;
  week_end: string;
  date: string;
  /** The service week chosen; station and dates come from it */
  schedule_id: string;
  officer_kind: OfficerKind | '';
  judge_name: string;
  cases: CaseReturnFormValues[];
  prepared_by: string;
  prepared_designation: string;
  prepared_date: string;
}

export interface CaseReturnFormValues {
  serial_number: number | '';
  case_number: string;
  cause_listed_activity: string;
  outcome: string;
  outcome_date: string;
  remarks: string;
}