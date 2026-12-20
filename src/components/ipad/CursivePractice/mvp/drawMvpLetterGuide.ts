import type { LetterBlueprint } from '../letterBlueprints/types';
import { drawFourLineGrid, gridToCanvas, type GridLayout } from './cursiveGridLayout';

export interface LetterGuideDrawOptions {
    /** Reserved for a later Playwrite/font underlay. MVP leaves this unused. */
    fontFamily?: string | null;
}

/**
 * Draws the four-line grid and dashed letter path.
 * A font glyph layer can be inserted here later without changing grid units.
 */
export function drawMvpLetterGuide(
    ctx: CanvasRenderingContext2D,
    layout: GridLayout,
    blueprint: LetterBlueprint,
    options: LetterGuideDrawOptions = {},
): void {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, layout.canvasWidth, layout.canvasHeight);

    const lineLeft = layout.canvasWidth * 0.06;
    const lineRight = layout.canvasWidth * 0.94;
    drawFourLineGrid(ctx, layout, lineLeft, lineRight);

    if (options.fontFamily) {
        // Future: wait for document.fonts.load, then draw the joined cursive glyph
        // on the baseline using the same unitPx / origin. Intentionally unused in MVP.
    }

    const stroke = blueprint.strokes[0];
    if (!stroke || stroke.points.length < 2) return;

    ctx.beginPath();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.85)';
    ctx.lineWidth = Math.max(6, layout.unitPx * 0.12);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const first = gridToCanvas(stroke.points[0][0], stroke.points[0][1], layout);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < stroke.points.length; i++) {
        const p = gridToCanvas(stroke.points[i][0], stroke.points[i][1], layout);
        ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    for (const key of stroke.keyPoints) {
        const [gx, gy] = stroke.points[key.pointIndex];
        const p = gridToCanvas(gx, gy, layout);
        ctx.beginPath();
        ctx.fillStyle = key.kind === 'start' ? '#2563eb' : '#64748b';
        ctx.arc(p.x, p.y, key.kind === 'start' ? 8 : 6, 0, Math.PI * 2);
        ctx.fill();
    }
}
