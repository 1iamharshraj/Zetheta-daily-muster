import { describe, it, expect } from 'vitest';
import { activeFestival, asFestivalSetting } from '../lib/festival';
import { birthdayIn, isBirthday, nextBirthday } from '../lib/birthday';
import { cleanHolidays, fixedHolidays, fromHoliday, toHoliday } from '../lib/holidays';

describe('festival look', () => {
  it('auto: Christmas from 15 Dec to 1 Jan, wrapping the new year', () => {
    expect(activeFestival('auto', '2026-12-14')).toBeNull();
    expect(activeFestival('auto', '2026-12-15')?.id).toBe('christmas');
    expect(activeFestival('auto', '2026-12-25')?.id).toBe('christmas');
    expect(activeFestival('auto', '2027-01-01')?.id).toBe('christmas');
    expect(activeFestival('auto', '2027-01-02')).toBeNull();
    expect(activeFestival(undefined, '2026-12-24')?.id).toBe('christmas');
  });
  it('off and forced', () => {
    expect(activeFestival('off', '2026-12-25')).toBeNull();
    expect(activeFestival('christmas', '2026-07-01')?.id).toBe('christmas');
    expect(asFestivalSetting('diwali-nope')).toBe('auto');
  });
});

describe('birthdays', () => {
  it('matches day and month only', () => {
    expect(isBirthday('1998-12-23', '2026-12-23')).toBe(true);
    expect(isBirthday('1998-12-24', '2026-12-23')).toBe(false);
    expect(isBirthday('', '2026-12-23')).toBe(false);
    expect(isBirthday(null, '2026-12-23')).toBe(false);
  });
  it('29 Feb is celebrated on 28 Feb outside leap years', () => {
    expect(birthdayIn('2000-02-29', 2027)).toBe('2027-02-28');
    expect(birthdayIn('2000-02-29', 2028)).toBe('2028-02-29');
    expect(isBirthday('2000-02-29', '2027-02-28')).toBe(true);
  });
  it('next birthday rolls into next year', () => {
    expect(nextBirthday('1990-01-05', '2026-12-23')).toBe('2027-01-05');
    expect(nextBirthday('1990-12-23', '2026-12-23')).toBe('2026-12-23');
    expect(nextBirthday('1990-12-30', '2026-12-23')).toBe('2026-12-30');
  });
});

describe('holidays', () => {
  it('round-trips the stored form', () => {
    expect(toHoliday('2026-12-25 Christmas')).toEqual({ date: '2026-12-25', name: 'Christmas' });
    expect(toHoliday('2026-12-25')).toEqual({ date: '2026-12-25', name: 'Holiday' });
    expect(fromHoliday({ date: '2027-01-26', name: ' Republic Day ' })).toBe('2027-01-26 Republic Day');
  });
  it('cleans, sorts and dedupes by date', () => {
    const r = cleanHolidays([{ date: '2027-08-15', name: 'Independence Day' }, { date: '2027-01-26', name: 'Republic  Day' }, { date: '', name: '' }, { date: '2027-01-26', name: 'Republic Day' }]);
    expect(r.out).toEqual([{ date: '2027-01-26', name: 'Republic Day' }, { date: '2027-08-15', name: 'Independence Day' }]);
  });
  it('refuses bad rows', () => {
    expect(cleanHolidays([{ date: '2027-02-30', name: 'Nope' }]).error).toMatch(/real date/);
    expect(cleanHolidays([{ date: '2027-03-01', name: '' }]).error).toMatch(/needs a name/);
  });
  it('fixed national holidays', () => {
    expect(fixedHolidays(2027).map((h) => h.date)).toEqual(['2027-01-26', '2027-05-01', '2027-08-15', '2027-10-02', '2027-12-25']);
  });
});
