import type { Event, Issue } from './api';

const gray = 'bg-gray-500/20 text-ink-muted border-gray-500/40';

export const eventCategories: Record<
  NonNullable<Event['category']>,
  { badge: string; dot: string; border: string; accent: string }
> = {
  meeting: { badge: 'bg-blue-500/20 text-blue-ink border-blue-500/40', dot: 'bg-blue-400', border: 'border-l-blue-500', accent: 'text-blue-ink' },
  workshop: { badge: 'bg-emerald-500/20 text-emerald-ink border-emerald-500/40', dot: 'bg-emerald-400', border: 'border-l-emerald-500', accent: 'text-emerald-ink' },
  social: { badge: 'bg-violet-500/20 text-violet-ink border-violet-500/40', dot: 'bg-violet-400', border: 'border-l-violet-500', accent: 'text-violet-ink' },
  deadline: { badge: 'bg-red-500/20 text-red-ink border-red-500/40', dot: 'bg-red-400', border: 'border-l-red-500', accent: 'text-red-ink' },
};

export const noEventCategory = { badge: '', dot: 'bg-gray-400', border: 'border-l-gray-600', accent: 'text-ink-muted' };

export const issueStatuses: Record<Issue['status'], { badge: string; dot: string; accent: string; bar: string }> = {
  open: { badge: 'bg-blue-500/20 text-blue-ink border-blue-500/40', dot: 'bg-blue-400', accent: 'text-blue-ink', bar: 'bg-blue-500' },
  'in-progress': { badge: 'bg-amber-500/20 text-amber-ink border-amber-500/40', dot: 'bg-amber-400', accent: 'text-amber-ink', bar: 'bg-amber-500' },
  resolved: { badge: 'bg-emerald-500/20 text-emerald-ink border-emerald-500/40', dot: 'bg-emerald-400', accent: 'text-emerald-ink', bar: 'bg-emerald-500' },
  closed: { badge: gray, dot: 'bg-gray-500', accent: 'text-ink-muted', bar: 'bg-gray-600' },
};

export const issuePriorities: Record<NonNullable<Issue['priority']>, string> = {
  low: gray,
  medium: 'bg-yellow-500/20 text-yellow-ink border-yellow-500/40',
  high: 'bg-orange-500/20 text-orange-ink border-orange-500/40',
  critical: 'bg-red-500/20 text-red-ink border-red-500/40',
};

export const issueCategories: Record<NonNullable<Issue['category']>, { label: string; badge: string }> = {
  'it-problem': { label: 'IT Problem', badge: 'bg-cyan-500/20 text-cyan-ink border-cyan-500/40' },
  'app-problem': { label: 'App Problem', badge: 'bg-violet-500/20 text-violet-ink border-violet-500/40' },
  'feature-request': { label: 'Feature Request', badge: 'bg-indigo-500/20 text-indigo-ink border-indigo-500/40' },
  'doc-request': { label: 'Doc Request', badge: 'bg-teal-500/20 text-teal-ink border-teal-500/40' },
  other: { label: 'Other', badge: gray },
};

export const resolutionTypes: Record<NonNullable<Issue['resolutionType']>, { label: string; badge: string }> = {
  fixed: { label: 'Fixed', badge: 'bg-emerald-500/20 text-emerald-ink border-emerald-500/40' },
  'wont-fix': { label: "Won't Fix", badge: gray },
  duplicate: { label: 'Duplicate', badge: 'bg-violet-500/20 text-violet-ink border-violet-500/40' },
  workaround: { label: 'Workaround', badge: 'bg-amber-500/20 text-amber-ink border-amber-500/40' },
  'by-design': { label: 'By Design', badge: 'bg-blue-500/20 text-blue-ink border-blue-500/40' },
};
