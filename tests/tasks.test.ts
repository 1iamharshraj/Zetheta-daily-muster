import { describe, it, expect } from 'vitest';
import { cleanExtra, remindAtMin, reminderText, safeLink, slotLabel } from '../lib/tasks';

describe('assigned task details', () => {
  it('links: http(s) only, scheme added when missing', () => {
    expect(safeLink('meet.google.com/abc')).toBe('https://meet.google.com/abc');
    expect(safeLink('https://zoom.us/j/1')).toBe('https://zoom.us/j/1');
    expect(safeLink('javascript:alert(1)')).toBeNull();
    expect(safeLink('data:text/html,x')).toBeNull();
    expect(safeLink('')).toBe('');
  });
  it('times: end after start, end needs start, meeting needs start', () => {
    expect(cleanExtra({ from: '11:00', to: '10:30' }).error).toMatch(/after/);
    expect(cleanExtra({ to: '10:30' }).error).toMatch(/start time/);
    expect(cleanExtra({ meeting: true }).error).toMatch(/needs a start/);
    expect(cleanExtra({ from: '25:00' }).error).toBeTruthy();
    expect(cleanExtra({}).extra).toEqual({});
  });
  it('reminder defaults to 10 min, only with a start time', () => {
    expect(cleanExtra({ from: '11:00' }).extra).toEqual({ from: '11:00', remind: 10 });
    expect(cleanExtra({ note: 'x', remind: 30 }).extra).toEqual({ note: 'x' });
    expect(cleanExtra({ from: '11:00', remind: 7 }).extra!.remind).toBe(10);
    expect(remindAtMin({ from: '11:00', remind: 15 })).toBe(645);
    expect(remindAtMin({ from: '11:00', remind: -1 })).toBeNull();
    expect(remindAtMin({ from: '00:05', remind: 30 })).toBe(0);
  });
  it('labels and reminder text', () => {
    expect(slotLabel({ from: '14:00', to: '14:30' })).toBe('2:00 PM – 2:30 PM');
    const r = reminderText({ text: 'Sync', from: '14:00', remind: 10, meeting: true, link: 'https://meet.google.com/x' });
    expect(r.title).toBe('Meeting in 10 min: Sync');
    expect(r.body).toContain('meet.google.com');
    expect(reminderText({ text: 'Deck', from: '09:00', remind: 0 }).title).toBe('Starting now: Deck');
    expect(reminderText({ text: 'Deck', from: '09:00', remind: 60 }).title).toBe('Starting in 1 hour: Deck');
  });
  it('date range: end on/after start, max 3 months, not with a time', () => {
    expect(cleanExtra({ until: '2026-12-26' }, '2026-12-23').extra).toEqual({ until: '2026-12-26' });
    expect(cleanExtra({ until: '2026-12-23' }, '2026-12-23').extra).toEqual({});
    expect(cleanExtra({ until: '2026-12-20' }, '2026-12-23').error).toMatch(/on or after/);
    expect(cleanExtra({ until: '2027-06-01' }, '2026-12-23').error).toMatch(/3 months/);
    expect(cleanExtra({ until: '2026-12-26', from: '10:00' }, '2026-12-23').error).toMatch(/one day/);
  });
});

import { asPriority, sortTasks } from '../lib/tasks';
describe('task priority', () => {
  const t = (id: string, priority?: 'high' | 'medium' | 'low', status = 'todo') => ({ id, priority, status });
  it('High, then Medium (or none), then Low; ties keep the added order; done last', () => {
    const l = [t('a', 'low'), t('b'), t('c', 'high'), t('d', 'high', 'done'), t('e', 'medium'), t('f', 'high')];
    expect(sortTasks(l).map((x) => x.id)).toEqual(['c', 'f', 'b', 'e', 'a', 'd']);
  });
  it('"Order added" leaves the list alone', () => {
    const l = [t('a', 'low'), t('b', 'high')];
    expect(sortTasks(l, 'added').map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('unknown values count as Medium', () => {
    expect(asPriority('urgent')).toBe('medium');
    expect(asPriority('high')).toBe('high');
  });
});
