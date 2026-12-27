import { createSetPathLength, type CreateSetStroke } from './strokePath';

export interface TargetWordResult {
    ok: boolean;
    word: string;
    error: string | null;
}

const ENGLISH_WORD = /^[A-Za-z]+$/;

export function validateTargetWord(raw: string): TargetWordResult {
    if (raw.length === 0) {
        return { ok: false, word: '', error: 'Enter an English word.' };
    }
    if (!ENGLISH_WORD.test(raw)) {
        return { ok: false, word: raw, error: 'Use English letters only.' };
    }
    return { ok: true, word: raw, error: null };
}

export function canDrawCreateSetPath(result: TargetWordResult): boolean {
    return result.ok;
}

export function canStartCreateSetPlayback(
    result: TargetWordResult,
    strokes: CreateSetStroke[],
): boolean {
    if (!result.ok) return false;
    return createSetPathLength(strokes) > 0;
}
