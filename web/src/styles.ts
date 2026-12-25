import type { Event, Issue } from './api';

const gray = 'bg-gray-500/20 text-gray-400 border-gray-600/40';

export const eventCategories: Record<
  NonNullable<Event['category']>,
  { badge: string; dot: string; border: string; accent: string; glow: string }
> = {
  meeting: { badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40', dot: 'bg-blue-400', border: 'border-l-blue-500', accent: 'text-blue-400', glow: 'shadow-blue-950/60' },
  workshop: { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-400', border: 'border-l-emerald-500', accent: 'text-emerald-400', glow: 'shadow-emerald-950/60' },
  social: { badge: 'bg-violet-500/20 text-violet-300 border-violet-500/40', dot: 'bg-violet-400', border: 'border-l-violet-500', accent: 'text-violet-400', glow: 'shadow-violet-950/60' },
  deadline: { badge: 'bg-red-500/20 text-red-300 border-red-500/40', dot: 'bg-red-400', border: 'border-l-red-500', accent: 'text-red-400', glow: 'shadow-red-950/60' },
};

export const noEventCategory = { badge: '', dot: 'bg-gray-400', border: 'border-l-gray-600', accent: 'text-gray-400', glow: 'shadow-gray-950/60' };

export const issueStatuses: Record<Issue['status'], { badge: string; dot: string; accent: string; bar: string }> = {
  open: { badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40', dot: 'bg-blue-400', accent: 'text-blue-400', bar: 'bg-blue-500' },
  'in-progress': { badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', dot: 'bg-amber-400', accent: 'text-amber-400', bar: 'bg-amber-500' },
  resolved: { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-400', accent: 'text-emerald-400', bar: 'bg-emerald-500' },
  closed: { badge: gray, dot: 'bg-gray-500', accent: 'text-gray-400', bar: 'bg-gray-600' },
};

export const issuePriorities: Record<NonNullable<Issue['priority']>, string> = {
  low: gray,
  medium: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
  high: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  critical: 'bg-red-500/20 text-red-300 border-red-500/40',
};

export const issueCategories: Record<NonNullable<Issue['category']>, { label: string; badge: string }> = {
  'it-problem': { label: 'IT Problem', badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
  'app-problem': { label: 'App Problem', badge: 'bg-violet-500/20 text-violet-300 border-violet-500/40' },
  'feature-request': { label: 'Feature Request', badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' },
  'doc-request': { label: 'Doc Request', badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40' },
  other: { label: 'Other', badge: gray },
};

export const resolutionTypes: Record<NonNullable<Issue['resolutionType']>, { label: string; badge: string }> = {
  fixed: { label: 'Fixed', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  'wont-fix': { label: "Won't Fix", badge: gray },
  duplicate: { label: 'Duplicate', badge: 'bg-violet-500/20 text-violet-300 border-violet-500/40' },
  workaround: { label: 'Workaround', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  'by-design': { label: 'By Design', badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40' },
};
