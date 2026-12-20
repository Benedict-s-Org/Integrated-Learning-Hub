import type { LetterBlueprint } from './types';

/**
 * Lowercase cursive `c` blueprint in four-line grid units.
 * Baseline y=0, midline y=1, top y=2, descender y=-1. x grows to the right.
 * Spec: 3 beats — 0 S, 1 T (leftmost), 2 T (bottom), 2.5 L (hook).
 * Font tracing can later replace the dashed path without changing these units.
 */
export const letterCLower: LetterBlueprint = {
    id: 'c_lower',
    char: 'c',
    family: 'round',
    width: 1.0,
    entry: { x: 0.0, y: 0.0 },
    exit: { x: 0.92, y: 0.38 },
    beats: 3,
    strokes: [
        {
            type: 'main',
            direction: 'counterclockwise',
            points: [
                [0.00, 0.02],
                [0.05, 0.14],
                [0.10, 0.26],
                [0.16, 0.38],
                [0.22, 0.50],
                [0.29, 0.62],
                [0.37, 0.74],
                [0.46, 0.84],
                [0.55, 0.92],
                [0.64, 0.98], // start: midline right side
                [0.58, 1.04],
                [0.50, 1.06],
                [0.41, 1.03],
                [0.33, 0.96],
                [0.26, 0.86],
                [0.20, 0.74],
                [0.16, 0.62],
                [0.15, 0.52], // left turn
                [0.16, 0.40],
                [0.19, 0.29],
                [0.24, 0.18],
                [0.31, 0.10],
                [0.40, 0.04],
                [0.48, 0.02], // bottom
                [0.58, 0.05],
                [0.67, 0.11],
                [0.75, 0.19],
                [0.83, 0.28],
                [0.92, 0.38], // link hook
            ],
            keyPoints: [
                { pointIndex: 9, beat: 0, kind: 'start' },
                { pointIndex: 17, beat: 1, kind: 'turn' },
                { pointIndex: 23, beat: 2, kind: 'turn' },
                { pointIndex: 28, beat: 2.5, kind: 'link' },
            ],
        },
    ],
};
