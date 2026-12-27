import { describe, expect, it } from 'vitest';
import {
  extractPassageCropCategories,
  filterPassageCrops,
  formatPassageCropLabel,
  normalizePassageCropCoords,
  type PassageCropItem,
} from '@/lib/reading/inventorySource';

const sampleCrops: PassageCropItem[] = [
  {
    id: 'crop-1',
    question_text: 'Passage for Day 1',
    question_image_url: 'https://example.com/day1.png',
    category: 'P3',
    evidence_coords: { x: 0.1, y: 0.2, w: 0.5, h: 0.4, page: 3 },
    metadata: { day: '1', pdf_name: 'Unit 1 Reading.pdf', pdf_url: 'https://example.com/u1.pdf' },
  },
  {
    id: 'crop-2',
    question_text: 'Passage for Day 12',
    question_image_url: 'https://example.com/day12.png',
    category: 'P4',
    evidence_coords: { x: 0, y: 0, w: 1, h: 1, page: 7 },
    metadata: { day: 12, pdf_name: 'Animals Booklet.pdf' },
  },
  {
    id: 'crop-3',
    question_text: 'Draft Passage',
    question_image_url: 'https://example.com/draft.png',
    category: null,
    evidence_coords: null,
    metadata: {},
  },
];

describe('normalizePassageCropCoords', () => {
  it('preserves valid coordinates and page numbers', () => {
    expect(normalizePassageCropCoords(sampleCrops[0].evidence_coords)).toEqual({
      x: 0.1,
      y: 0.2,
      w: 0.5,
      h: 0.4,
      page: 3,
    });
  });

  it('falls back safely when coordinates are missing or invalid', () => {
    expect(normalizePassageCropCoords(null)).toEqual({ x: 0, y: 0, w: 1, h: 1, page: 1 });
    expect(normalizePassageCropCoords({ w: 0, h: -2, page: 0 })).toEqual({ x: 0, y: 0, w: 1, h: 1, page: 1 });
  });
});

describe('formatPassageCropLabel', () => {
  it('formats day, category, and page', () => {
    expect(formatPassageCropLabel(sampleCrops[0])).toBe('Day 1 · P3 · Page 3');
    expect(formatPassageCropLabel(sampleCrops[1])).toBe('Day 12 · P4 · Page 7');
  });

  it('falls back to question_text when day is missing', () => {
    expect(formatPassageCropLabel(sampleCrops[2])).toBe('Draft Passage · Page 1');
  });
});

describe('extractPassageCropCategories', () => {
  it('returns sorted unique non-empty categories', () => {
    expect(extractPassageCropCategories(sampleCrops)).toEqual(['P3', 'P4']);
  });
});

describe('filterPassageCrops', () => {
  it('filters by category including none/uncategorized', () => {
    expect(filterPassageCrops(sampleCrops, 'all', '')).toHaveLength(3);
    expect(filterPassageCrops(sampleCrops, 'P3', '').map((c) => c.id)).toEqual(['crop-1']);
    expect(filterPassageCrops(sampleCrops, 'none', '').map((c) => c.id)).toEqual(['crop-3']);
  });

  it('filters by day, pdf name, or category case-insensitively', () => {
    expect(filterPassageCrops(sampleCrops, 'all', 'day 12').map((c) => c.id)).toEqual(['crop-2']);
    expect(filterPassageCrops(sampleCrops, 'all', 'animals').map((c) => c.id)).toEqual(['crop-2']);
    expect(filterPassageCrops(sampleCrops, 'all', 'p3').map((c) => c.id)).toEqual(['crop-1']);
    expect(filterPassageCrops(sampleCrops, 'all', 'draft').map((c) => c.id)).toEqual(['crop-3']);
  });
});
