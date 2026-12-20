export type LetterFamily = 'round' | 'hill' | 'hook' | 'loop' | 'special';

export type KeyPointKind = 'start' | 'turn' | 'peak' | 'link' | 'end';

export type StrokeDirection = 'counterclockwise' | 'clockwise' | 'ltr' | 'rtl';

export interface LetterKeyPoint {
    pointIndex: number;
    beat: number;
    kind: KeyPointKind;
}

export interface LetterStroke {
    type: 'main' | 'dot' | 'cross';
    points: [number, number][];
    keyPoints: LetterKeyPoint[];
    direction: StrokeDirection;
}

export interface LetterBlueprint {
    id: string;
    char: string;
    family: LetterFamily;
    width: number;
    entry: { x: number; y: number };
    exit: { x: number; y: number };
    beats: number;
    strokes: LetterStroke[];
}
