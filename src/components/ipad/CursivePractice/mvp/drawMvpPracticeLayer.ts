import type { LetterBlueprint } from '../letterBlueprints/types';
import { gridToCanvas, type GridLayout } from './cursiveGridLayout';
import { approachProgress, getGuideGridPosition } from './guidePath';
import type { MvpJudgeResult } from './mvpJudgeEngine';

export interface PracticeInkPoint {
    x: number;
    y: number;
}

export function drawMvpPracticeLayer(
    ctx: CanvasRenderingContext2D,
    layout: GridLayout,
    blueprint: LetterBlueprint,
    writingBeat: number,
    ink: PracticeInkPoint[],
    lastJudgement: MvpJudgeResult | null,
): void {
    const stroke = blueprint.strokes[0];

    if (ink.length > 1) {
        ctx.beginPath();
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = Math.max(8, layout.unitPx * 0.14);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const first = gridToCanvas(ink[0].x, ink[0].y, layout);
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < ink.length; i++) {
            const p = gridToCanvas(ink[i].x, ink[i].y, layout);
            ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
    }

    for (const key of stroke.keyPoints) {
        const progress = approachProgress(writingBeat, key.beat);
        if (progress === null) continue;
        const [gx, gy] = stroke.points[key.pointIndex];
        const p = gridToCanvas(gx, gy, layout);
        const minR = Math.max(10, layout.unitPx * 0.12);
        const radius = minR + progress * layout.unitPx * 0.45;
        ctx.beginPath();
        ctx.strokeStyle = key.kind === 'start' ? '#2563eb' : '#0ea5e9';
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.35 + (1 - progress) * 0.65;
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    const guide = getGuideGridPosition(blueprint, writingBeat);
    const orb = gridToCanvas(guide.x, guide.y, layout);
    const orbR = Math.max(9, layout.unitPx * 0.11);
    ctx.beginPath();
    ctx.fillStyle = '#f59e0b';
    ctx.shadowColor = 'rgba(245, 158, 11, 0.8)';
    ctx.shadowBlur = 16;
    ctx.arc(orb.x, orb.y, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (lastJudgement) {
        const key = stroke.keyPoints[lastJudgement.keyIndex];
        const [gx, gy] = stroke.points[key.pointIndex];
        const p = gridToCanvas(gx, gy, layout);
        ctx.fillStyle = lastJudgement.label === 'Keep Going!' ? '#64748b' : '#0f172a';
        ctx.font = `bold ${Math.round(layout.unitPx * 0.22)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(lastJudgement.label, p.x, p.y - layout.unitPx * 0.18);
    }
}
