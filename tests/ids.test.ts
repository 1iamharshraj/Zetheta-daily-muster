import { describe, it, expect } from 'vitest';
import { checkId, maskId, maskIds, normId, verhoeffOk, idsStatus, emptyIds } from '../lib/ids';

/** Append a Verhoeff check digit, to make valid test Aadhaar numbers. */
function withCheck(base: string) {
  for (let d = 0; d <= 9; d++) if (verhoeffOk(base + d)) return base + d;
  throw new Error('no check digit');
}

describe('bank and ID details', () => {
  it('Verhoeff: known values', () => {
    expect(verhoeffOk('2363')).toBe(true);
    expect(verhoeffOk('2364')).toBe(false);
  });
  it('Aadhaar: 12 digits, not starting 0/1, checksum must pass', () => {
    const good = withCheck('23456789012');
    expect(checkId('aadhaar', good)).toBe('');
    const bad = good.slice(0, 11) + ((+good[11] + 1) % 10);
    expect(checkId('aadhaar', bad)).toMatch(/typo/);
    expect(checkId('aadhaar', '12345')).toMatch(/12 digits/);
    expect(checkId('aadhaar', withCheck('13456789012'))).toMatch(/isn’t valid/);
    expect(normId('aadhaar', '2345 6789 0123')).toBe('234567890123');
  });
  it('PAN, IFSC, account number formats', () => {
    expect(checkId('pan', normId('pan', ' abcde1234f '))).toBe('');
    expect(checkId('pan', 'ABCD1234F')).toMatch(/10 characters/);
    expect(checkId('ifsc', normId('ifsc', 'hdfc0001234'))).toBe('');
    expect(checkId('ifsc', 'HDFC1001234')).toMatch(/11 characters/);
    expect(checkId('bankAcct', '12345678')).toMatch(/9 to 18/);
    expect(checkId('bankAcct', '50100123456789')).toBe('');
    expect(checkId('acctType', 'Savings')).toBe('');
    expect(checkId('acctType', 'Gold')).toMatch(/Pick/);
  });
  it('empty is always allowed', () => {
    for (const k of ['pan', 'aadhaar', 'bankAcct', 'ifsc', 'bankHolder'] as const) expect(checkId(k, '')).toBe('');
  });
  it('masks show only the last 4', () => {
    expect(maskId('aadhaar', '234567890123')).toBe('XXXX XXXX 0123');
    expect(maskId('pan', 'ABCDE1234F')).toBe('XXXXXX234F');
    expect(maskId('bankAcct', '50100123456789')).toBe('XXXXXXXXXX6789');
    expect(maskId('ifsc', 'HDFC0001234')).toBe('HDFC0001234');
    const m = maskIds({ ...emptyIds(), pan: 'ABCDE1234F' });
    expect(m.pan).not.toContain('ABCDE');
    expect(m.aadhaar).toBe('');
  });
  it('status for the records list', () => {
    expect(idsStatus(null)).toEqual({ bank: false, pan: false, aadhaar: false });
    expect(idsStatus({ ...emptyIds(), bankAcct: '123456789', ifsc: 'HDFC0001234', bankHolder: 'A B', pan: 'ABCDE1234F' })).toEqual({ bank: true, pan: true, aadhaar: false });
  });
});
