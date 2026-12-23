/** Bank details, PAN and Aadhaar: field list, checks and masking. Shared by client and server.
 *  The values themselves are stored encrypted (lib/secure.ts) and only ever sent to the browser masked,
 *  unless the employee or HR presses "Show full numbers" (audited). */

export type Ids = {
  pan: string; aadhaar: string;
  bankHolder: string; bankName: string; bankBranch: string; bankAcct: string; ifsc: string; acctType: string;
};
export const ID_KEYS = ['pan', 'aadhaar', 'bankHolder', 'bankName', 'bankBranch', 'bankAcct', 'ifsc', 'acctType'] as const;
export type IdKey = (typeof ID_KEYS)[number];

/** Numbers that are only shown masked. The rest (bank name, branch, IFSC…) are shown as they are. */
export const SECRET_KEYS: IdKey[] = ['pan', 'aadhaar', 'bankAcct'];
export const ACCT_TYPES = ['Savings', 'Current', 'Salary'];

export const ID_LABEL: Record<IdKey, string> = {
  pan: 'PAN', aadhaar: 'Aadhaar number',
  bankHolder: 'Account holder name', bankName: 'Bank name', bankBranch: 'Branch',
  bankAcct: 'Account number', ifsc: 'IFSC code', acctType: 'Account type',
};

export const emptyIds = (): Ids => ({ pan: '', aadhaar: '', bankHolder: '', bankName: '', bankBranch: '', bankAcct: '', ifsc: '', acctType: '' });

/* Verhoeff checksum: every real Aadhaar number passes it, so typos are caught. */
const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],
  [5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],
  [4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export function verhoeffOk(num: string) {
  let c = 0;
  const d = num.split('').reverse().map(Number);
  for (let i = 0; i < d.length; i++) c = VD[c][VP[i % 8][d[i]]];
  return c === 0;
}

/** Normalise what was typed: strip spaces, upper-case codes. */
export function normId(k: IdKey, v: unknown) {
  const s = String(v ?? '').trim();
  if (k === 'pan' || k === 'ifsc') return s.replace(/\s/g, '').toUpperCase().slice(0, 12);
  if (k === 'aadhaar' || k === 'bankAcct') return s.replace(/[\s-]/g, '').slice(0, 20);
  return s.replace(/\s+/g, ' ').slice(0, 80);
}

/** Returns an error message, or '' when the value is fine (empty is fine: every field is optional). */
export function checkId(k: IdKey, v: string): string {
  if (!v) return '';
  switch (k) {
    case 'pan': return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v) ? '' : 'PAN should be 10 characters, like ABCDE1234F.';
    case 'aadhaar':
      if (!/^\d{12}$/.test(v)) return 'Aadhaar number should be 12 digits.';
      return /^[2-9]/.test(v) && verhoeffOk(v) ? '' : 'That Aadhaar number isn’t valid. Check for a typo.';
    case 'bankAcct': return /^\d{9,18}$/.test(v) ? '' : 'Account number should be 9 to 18 digits.';
    case 'ifsc': return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v) ? '' : 'IFSC code should be 11 characters, like HDFC0001234.';
    case 'acctType': return ACCT_TYPES.includes(v) ? '' : 'Pick an account type.';
    case 'bankHolder': case 'bankName': case 'bankBranch':
      return v.length >= 2 ? '' : `${ID_LABEL[k]} is too short.`;
  }
}

/** Masked for display: only the last few characters show. */
export function maskId(k: IdKey, v: string) {
  if (!v) return '';
  if (k === 'aadhaar') return 'XXXX XXXX ' + v.slice(-4);
  if (k === 'pan') return 'XXXXXX' + v.slice(-4);
  if (k === 'bankAcct') return 'X'.repeat(Math.max(4, v.length - 4)) + v.slice(-4);
  return v;
}
export const maskIds = (x: Ids): Ids => Object.fromEntries(ID_KEYS.map((k) => [k, maskId(k, x[k])])) as Ids;

/** Which parts are filled in, for the records list. */
export function idsStatus(x: Ids | null) {
  const bank = !!(x && x.bankAcct && x.ifsc && x.bankHolder);
  return { bank, pan: !!x?.pan, aadhaar: !!x?.aadhaar };
}
