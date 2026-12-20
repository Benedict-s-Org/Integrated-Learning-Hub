import type { LetterBlueprint } from '../letterBlueprints/types';

export const APPROACH_BEATS = 2;
export const STAGE1_TIMING_SCALE = 1.5;

export function strokeWidthUnit(): number {
    return 1 / 6;
}

/** Returns 1 → 0 while the ring shrinks, or null when the ring should be hidden. */
export function approachProgress(writingBeat: number, keyBeat: number, approachBeats: number = APPROACH_BEATS): number | null {
    const start = keyBeat - approachBeats;
    if (writingBeat <= start || writingBeat > keyBeat) return null;
    return (keyBeat - writingBeat) / approachBeats;
}

function dist(a: [number, number], b: [number, number]): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function pointAlong(points: [number, number][], fromIndex: number, toIndex: number, t: number): { x: number; y: number } {
    const clamped = Math.min(1, Math.max(0, t));
    let total = 0;
    const lengths: number[] = [];
    for (let i = fromIndex; i < toIndex; i++) {
        const length = dist(points[i], points[i + 1]);
        lengths.push(length);
        total += length;
    }
    if (total === 0) {
        return { x: points[fromIndex][0], y: points[fromIndex][1] };
    }

    let remain = clamped * total;
    for (let i = 0; i < lengths.length; i++) {
        const length = lengths[i];
        if (remain <= length || i === lengths.length - 1) {
            const local = length === 0 ? 0 : remain / length;
            const p0 = points[fromIndex + i];
            const p1 = points[fromIndex + i + 1];
            return {
                x: p0[0] + (p1[0] - p0[0]) * local,
                y: p0[1] + (p1[1] - p0[1]) * local,
            };
        }
        remain -= length;
    }

    const end = points[toIndex];
    return { x: end[0], y: end[1] };
}

/** writingBeat is relative to Go (count-in already subtracted). */
export function getGuideGridPosition(blueprint: LetterBlueprint, writingBeat: number): { x: number; y: number } {
    const stroke = blueprint.strokes[0];
    const keys = stroke.keyPoints;
    const points = stroke.points;
    const first = keys[0];
    const last = keys[keys.length - 1];

    if (writingBeat <= first.beat) {
        const p = points[first.pointIndex];
        return { x: p[0], y: p[1] };
    }
    if (writingBeat >= last.beat) {
        const p = points[last.pointIndex];
        return { x: p[0], y: p[1] };
    }

    for (let i = 0; i < keys.length - 1; i++) {
        const a = keys[i];
        const b = keys[i + 1];
        if (writingBeat >= a.beat && writingBeat <= b.beat) {
            const span = b.beat - a.beat;
            const t = span === 0 ? 1 : (writingBeat - a.beat) / span;
            return pointAlong(points, a.pointIndex, b.pointIndex, t);
        }
    }

    const p = points[last.pointIndex];
    return { x: p[0], y: p[1] };
}
