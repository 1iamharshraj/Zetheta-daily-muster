import { t } from '@/lib/db';

// Everything but the receipt itself, which is only sent by /api/receipts/[id].
export const claimCols = {
  id: t.reimbursements.id, personId: t.reimbursements.personId, spentOn: t.reimbursements.spentOn, amountPaise: t.reimbursements.amountPaise,
  category: t.reimbursements.category, note: t.reimbursements.note, status: t.reimbursements.status, hrNote: t.reimbursements.hrNote,
  decidedAt: t.reimbursements.decidedAt, paidAt: t.reimbursements.paidAt, createdAt: t.reimbursements.createdAt,
};
