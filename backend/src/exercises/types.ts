export const REPORT_REASONS = [
  'WRONG_ANSWER',
  'BROKEN_FORMAT',
  'MISSING_MEDIA',
  'BAD_EXPLANATION',
  'OTHER',
] as const;

export type ReasonType = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;

export type ReportStatusType = (typeof REPORT_STATUSES)[number];

export const REPORT_RESOLVE_STATUSES = ['RESOLVED', 'DISMISSED'] as const;

export type ReportResolveStatusType = (typeof REPORT_RESOLVE_STATUSES)[number];
