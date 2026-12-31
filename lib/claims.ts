/** Reimbursement claims: shared between the page, the actions and the receipt route. */

export const CLAIM_CATEGORIES = ['Travel', 'Food (work)', 'Internet / phone', 'Office supplies', 'Software / subscription', 'Courier', 'Other'] as const;

/** Largest receipt we keep, as a data URL (photos are shrunk in the browser first; PDFs are sent as they are). */
export const RECEIPT_MAX = 2_800_000;
export const RECEIPT_RE = /^data:(image\/jpeg|application\/pdf);base64,[A-Za-z0-9+/=]+$/;

/** ₹ with Indian digit grouping; paise only when there are any. */
export const rupees = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });

export const CLAIM_STATUS: Record<string, { l: string; c: string }> = {
  pending: { l: 'Waiting for HR', c: 'warn' },
  approved: { l: 'Approved', c: 'ok' },
  paid: { l: 'Paid', c: 'ok' },
  rejected: { l: 'Not approved', c: 'bad' },
  cancelled: { l: 'Withdrawn', c: 'mute' },
};
