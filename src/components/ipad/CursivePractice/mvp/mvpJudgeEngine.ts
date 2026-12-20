import type { LetterBlueprint, LetterKeyPoint } from '../letterBlueprints/types';
import { STAGE1_TIMING_SCALE, strokeWidthUnit } from './guidePath';

export type MvpJudgeLabel = 'Awesome!' | 'Great!' | 'Nice' | 'Keep Going!';

export interface MvpJudgeResult {
    keyIndex: number;
    label: MvpJudgeLabel;
    timingDiff: number;
    distance: number;
    scoreGain: number;
}

const TIME_WINDOWS = {
    awesome: 0.15,
    great: 0.3,
    nice: 0.5,
};

const SCORE: Record<MvpJudgeLabel, number> = {
    'Awesome!': 300,
    'Great!': 200,
    Nice: 100,
    'Keep Going!': 0,
};

const RANK: Record<MvpJudgeLabel, number> = {
    'Awesome!': 3,
    'Great!': 2,
    Nice: 1,
    'Keep Going!': 0,
};

function gradeByTime(absDiff: number, scale: number): MvpJudgeLabel {
    if (absDiff <= TIME_WINDOWS.awesome * scale) return 'Awesome!';
    if (absDiff <= TIME_WINDOWS.great * scale) return 'Great!';
    if (absDiff <= TIME_WINDOWS.nice * scale) return 'Nice';
    return 'Keep Going!';
}

function gradeByDistance(distance: number): MvpJudgeLabel {
    const unit = strokeWidthUnit();
    if (distance <= unit) return 'Awesome!';
    if (distance <= unit * 2) return 'Great!';
    if (distance <= unit * 3) return 'Nice';
    return 'Keep Going!';
}

function worse(a: MvpJudgeLabel, b: MvpJudgeLabel): MvpJudgeLabel {
    return RANK[a] <= RANK[b] ? a : b;
}

export class MvpJudgeEngine {
    readonly keyPoints: LetterKeyPoint[];
    readonly points: [number, number][];
    judged: boolean[];
    score = 0;
    combo = 0;
    maxCombo = 0;
    results: MvpJudgeResult[] = [];
    private readonly timingScale: number;

    constructor(blueprint: LetterBlueprint, timingScale: number = STAGE1_TIMING_SCALE) {
        const stroke = blueprint.strokes[0];
        this.keyPoints = stroke.keyPoints;
        this.points = stroke.points;
        this.judged = stroke.keyPoints.map(() => false);
        this.timingScale = timingScale;
    }

    get nextKeyIndex(): number {
        return this.judged.findIndex((done) => !done);
    }

    considerHit(writingBeat: number, x: number, y: number): MvpJudgeResult | null {
        const keyIndex = this.nextKeyIndex;
        if (keyIndex < 0) return null;

        const key = this.keyPoints[keyIndex];
        const target = this.points[key.pointIndex];
        const distance = Math.hypot(x - target[0], y - target[1]);
        if (distance > strokeWidthUnit() * 3) return null;

        const timingDiff = writingBeat - key.beat;
        // Allow resting on the start point during count-in; do not consume the key yet.
        if (timingDiff < -(0.5 * this.timingScale)) return null;

        return this.commit(keyIndex, timingDiff, distance);
    }

    notePenLift(writingBeat: number): MvpJudgeResult | null {
        const keyIndex = this.nextKeyIndex;
        if (keyIndex < 0) return null;
        if (keyIndex === 0 && writingBeat < this.keyPoints[0].beat) return null;
        if (keyIndex === this.keyPoints.length - 1 && writingBeat >= this.keyPoints[keyIndex].beat) {
            return null;
        }
        return this.commit(keyIndex, writingBeat - this.keyPoints[keyIndex].beat, 99);
    }

    tick(writingBeat: number): MvpJudgeResult[] {
        const missed: MvpJudgeResult[] = [];
        const lateWindow = TIME_WINDOWS.nice * this.timingScale;
        for (let i = 0; i < this.keyPoints.length; i++) {
            if (this.judged[i]) continue;
            if (writingBeat > this.keyPoints[i].beat + lateWindow) {
                missed.push(this.commit(i, writingBeat - this.keyPoints[i].beat, 99));
            } else {
                break;
            }
        }
        return missed;
    }

    private commit(keyIndex: number, timingDiff: number, distance: number): MvpJudgeResult {
        const label = worse(gradeByTime(Math.abs(timingDiff), this.timingScale), gradeByDistance(distance));
        const scoreGain = SCORE[label];
        this.judged[keyIndex] = true;
        this.score += scoreGain;
        if (label === 'Keep Going!') {
            this.combo = 0;
        } else {
            this.combo += 1;
            this.maxCombo = Math.max(this.maxCombo, this.combo);
        }
        const result: MvpJudgeResult = { keyIndex, label, timingDiff, distance, scoreGain };
        this.results.push(result);
        return result;
    }
}
