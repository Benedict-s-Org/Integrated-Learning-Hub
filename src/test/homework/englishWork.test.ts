import { describe, expect, it } from 'vitest';
import {
  groupWorkByDate,
  groupWorkByItem,
  groupWorksByClass,
  groupWorksByItemName,
  listEnglishWork,
  nextEnglishCheck,
  sortWorksNewestFirst,
  workScopeHeader,
} from '@/lib/homework/englishWork';

describe('listEnglishWork', () => {
  it('keeps English items and their pages, and drops other subjects', () => {
    const cells = listEnglishWork([
      {
        date: '2026-10-29',
        className: '3A',
        assignments: {
          英文: [{ name: 'WS1', detail: 'p.12-15' }, 'Pen'],
          數學: ['A簿'],
          English: [{ name: 'Dict', detail: 'Unit 2' }],
        },
      },
    ]);
    expect(cells).toEqual([
      { date: '2026-10-29', className: '3A', subject: '英文', name: 'WS1', detail: 'p.12-15' },
      { date: '2026-10-29', className: '3A', subject: '英文', name: 'Pen', detail: '' },
      { date: '2026-10-29', className: '3A', subject: 'English', name: 'Dict', detail: 'Unit 2' },
    ]);
  });
});

describe('grouping', () => {
  const cells = listEnglishWork([
    { date: '2026-10-02', className: '3A', assignments: { 英文: [{ name: 'WS1', detail: 'p.2' }] } },
    { date: '2026-10-01', className: '3A', assignments: { 英文: [{ name: 'WS1', detail: 'p.1' }, { name: 'WS1', detail: 'p.2' }] } },
  ]);

  it('sorts dates earliest first', () => {
    expect(groupWorkByDate(cells, 'asc').map((group) => group.date)).toEqual(['2026-10-01', '2026-10-02']);
  });

  it('groups the same item and page range across dates', () => {
    const groups = groupWorkByItem(cells);
    const ws1page2 = groups.find((group) => group.detail === 'p.2');
    expect(ws1page2?.works.map((work) => work.date)).toEqual(['2026-10-01', '2026-10-02']);
  });

  it('puts newest assigned work first for the spreadsheet columns', () => {
    expect(sortWorksNewestFirst(cells).map((work) => `${work.date}:${work.detail}`)).toEqual([
      '2026-10-02:p.2',
      '2026-10-01:p.1',
      '2026-10-01:p.2',
    ]);
  });

  it('keeps one tracker sheet per class with newest columns first', () => {
    const mixed = listEnglishWork([
      { date: '2026-10-02', className: '3B', assignments: { 英文: [{ name: 'WS2', detail: 'p.9' }] } },
      { date: '2026-10-03', className: '3A', assignments: { 英文: [{ name: 'WS1', detail: 'p.3' }] } },
      { date: '2026-10-01', className: '3A', assignments: { 英文: [{ name: 'WS1', detail: 'p.1' }] } },
    ]);
    const sheets = groupWorksByClass(mixed);
    expect(sheets.map((sheet) => sheet.className)).toEqual(['3A', '3B']);
    expect(sheets[0].works.map((work) => work.date)).toEqual(['2026-10-03', '2026-10-01']);
  });

  it('builds the date-group header from item name and page range', () => {
    expect(workScopeHeader({ name: 'WS1', detail: 'p.12-15' })).toBe('WS1 · p.12-15');
    expect(workScopeHeader({ name: 'Dict', detail: '' })).toBe('Dict');
    expect(workScopeHeader({ name: 'Pen', detail: 'p.3' }, { omitName: true })).toBe('p.3');
  });

  it('makes one tab per homework item name with newest assignments first', () => {
    const named = listEnglishWork([
      { date: '2026-10-03', className: '3A', assignments: { 英文: [{ name: 'Pen', detail: 'p.4' }, { name: 'GE(A)', detail: 'U2' }] } },
      { date: '2026-10-01', className: '3A', assignments: { 英文: [{ name: 'FA Corr', detail: '' }, { name: 'Pen', detail: 'p.1' }] } },
    ]);
    const tabs = groupWorksByItemName(named);
    expect(tabs.map((tab) => tab.name)).toEqual(['FA Corr', 'GE(A)', 'Pen']);
    expect(tabs.find((tab) => tab.name === 'Pen')?.works.map((work) => work.detail)).toEqual(['p.4', 'p.1']);
  });
});

describe('nextEnglishCheck', () => {
  const empty = { handedIn: false, correction: false, complete: false };

  it('checks handed in when correction or complete is turned on', () => {
    expect(nextEnglishCheck(empty, 'correction', true)).toEqual({
      handedIn: true,
      correction: true,
      complete: false,
    });
    expect(nextEnglishCheck(empty, 'complete', true).handedIn).toBe(true);
  });

  it('clears correction and complete when handed in is turned off', () => {
    expect(nextEnglishCheck({
      handedIn: true,
      correction: true,
      complete: true,
    }, 'handedIn', false)).toEqual(empty);
  });
});
