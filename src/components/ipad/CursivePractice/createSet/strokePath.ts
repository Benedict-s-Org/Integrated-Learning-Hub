import { CREATE_SET_BPM_DEFAULT } from './bpm';

export interface CreateSetPoint {
    x: number;
    y: number;
}

export type CreateSetStroke = CreateSetPoint[];

function distance(a: CreateSetPoint, b: CreateSetPoint): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function strokeLength(stroke: CreateSetStroke): number {
    let total = 0;
    for (let i = 1; i < stroke.length; i++) {
        total += distance(stroke[i - 1], stroke[i]);
    }
    return total;
}

export function createSetPathLength(strokes: CreateSetStroke[]): number {
    return strokes.reduce((sum, stroke) => sum + strokeLength(stroke), 0);
}

/** At 66 BPM the orb covers 1 grid unit per beat; other BPM values scale that rate. */
export function createSetGridUnitsPerBeat(bpm: number): number {
    return bpm / CREATE_SET_BPM_DEFAULT;
}

export function createSetPlaybackBeats(strokes: CreateSetStroke[], bpm: number): number {
    const unitsPerBeat = createSetGridUnitsPerBeat(bpm);
    if (unitsPerBeat <= 0) return 0;
    return createSetPathLength(strokes) / unitsPerBeat;
}

function firstPoint(strokes: CreateSetStroke[]): CreateSetPoint | null {
    for (const stroke of strokes) {
        if (stroke.length > 0) return stroke[0];
    }
    return null;
}

function lastPoint(strokes: CreateSetStroke[]): CreateSetPoint | null {
    for (let i = strokes.length - 1; i >= 0; i--) {
        const stroke = strokes[i];
        if (stroke.length > 0) return stroke[stroke.length - 1];
    }
    return null;
}

function pointAtDistance(strokes: CreateSetStroke[], distanceAlong: number): CreateSetPoint {
    const start = firstPoint(strokes);
    if (!start) return { x: 0, y: 0 };

    let remain = Math.max(0, distanceAlong);
    const drawable = strokes.filter((stroke) => stroke.length >= 2);

    for (let s = 0; s < drawable.length; s++) {
        const stroke = drawable[s];
        const length = strokeLength(stroke);
        const isLast = s === drawable.length - 1;

        if (remain < length || (isLast && remain <= length)) {
            for (let i = 1; i < stroke.length; i++) {
                const from = stroke[i - 1];
                const to = stroke[i];
                const segment = distance(from, to);
                if (remain <= segment || i === stroke.length - 1) {
                    const t = segment === 0 ? 0 : Math.min(1, remain / segment);
                    return {
                        x: from.x + (to.x - from.x) * t,
                        y: from.y + (to.y - from.y) * t,
                    };
                }
                remain -= segment;
            }
        }

        remain -= length;
    }

    return lastPoint(strokes) ?? start;
}

/**
 * writingBeat is relative to Go. Count-in and negative beats stay at the path start.
 * Pen lifts do not reset travel; later strokes continue in drawing order.
 */
export function pointAlongCreateSetPath(
    strokes: CreateSetStroke[],
    writingBeat: number,
    bpm: number,
): CreateSetPoint {
    const start = firstPoint(strokes) ?? { x: 0, y: 0 };
    if (writingBeat <= 0) return { ...start };

    const distanceAlong = writingBeat * createSetGridUnitsPerBeat(bpm);
    return pointAtDistance(strokes, distanceAlong);
}
