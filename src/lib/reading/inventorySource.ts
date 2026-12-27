export interface PassageCropCoords {
  x: number;
  y: number;
  w: number;
  h: number;
  page: number;
}

export interface PassageCropMetadata {
  day?: string | number | null;
  pdf_url?: string | null;
  pdf_name?: string | null;
}

export interface PassageCropItem {
  id: string;
  question_text?: string | null;
  question_image_url: string;
  evidence_coords?: Partial<PassageCropCoords> | null;
  category?: string | null;
  metadata?: PassageCropMetadata | null;
  created_at?: string | null;
}

/**
 * Normalize evidence coordinates from a passage-crop row so downstream
 * Reading Creator logic always receives a valid rectangle and page number.
 */
export function normalizePassageCropCoords(
  coords?: Partial<PassageCropCoords> | null,
): PassageCropCoords {
  const page = typeof coords?.page === 'number' && Number.isFinite(coords.page) && coords.page >= 1
    ? Math.round(coords.page)
    : 1;
  return {
    x: typeof coords?.x === 'number' && Number.isFinite(coords.x) ? coords.x : 0,
    y: typeof coords?.y === 'number' && Number.isFinite(coords.y) ? coords.y : 0,
    w: typeof coords?.w === 'number' && Number.isFinite(coords.w) && coords.w > 0 ? coords.w : 1,
    h: typeof coords?.h === 'number' && Number.isFinite(coords.h) && coords.h > 0 ? coords.h : 1,
    page,
  };
}

/**
 * Build a concise human-readable label for a selected Passage Crop.
 */
export function formatPassageCropLabel(crop: PassageCropItem): string {
  const day = crop.metadata?.day;
  const dayLabel = day !== null && day !== undefined && String(day).trim() !== ''
    ? `Day ${String(day).trim()}`
    : crop.question_text?.trim() || 'Passage Crop';
  const category = crop.category?.trim();
  const page = normalizePassageCropCoords(crop.evidence_coords).page;
  const parts = [dayLabel];
  if (category) parts.push(category);
  parts.push(`Page ${page}`);
  return parts.join(' · ');
}

/**
 * Extract sorted unique category names from passage-crop records.
 */
export function extractPassageCropCategories(crops: PassageCropItem[]): string[] {
  return Array.from(
    new Set(
      crops
        .map((c) => c.category?.trim())
        .filter((cat): cat is string => Boolean(cat)),
    ),
  ).sort((a, b) => a.localeCompare(b));
}

/**
 * Filter passage crops by category ('all' | 'none' | exact category) and free-text query.
 */
export function filterPassageCrops(
  crops: PassageCropItem[],
  category: string,
  query: string,
): PassageCropItem[] {
  const normalizedQuery = query.trim().toLowerCase();

  return crops.filter((crop) => {
    const cropCat = crop.category?.trim() || '';
    if (category === 'none' && cropCat !== '') return false;
    if (category !== 'all' && category !== 'none' && cropCat !== category) return false;

    if (!normalizedQuery) return true;

    const dayVal = crop.metadata?.day !== null && crop.metadata?.day !== undefined
      ? String(crop.metadata.day).toLowerCase()
      : '';
    const pdfName = (crop.metadata?.pdf_name || '').toLowerCase();
    const title = (crop.question_text || '').toLowerCase();
    const catLower = cropCat.toLowerCase();

    return (
      pdfName.includes(normalizedQuery) ||
      title.includes(normalizedQuery) ||
      catLower.includes(normalizedQuery) ||
      (dayVal !== '' && (dayVal.includes(normalizedQuery) || `day ${dayVal}`.includes(normalizedQuery)))
    );
  });
}
