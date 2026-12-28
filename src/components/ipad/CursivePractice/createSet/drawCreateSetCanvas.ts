import { drawFourLineGrid, gridToCanvas, type GridLayout } from '../mvp/cursiveGridLayout';
import type { CreateSetStroke } from './strokePath';

export interface SystemFontOption {
    id: string;
    label: string;
    fontFamily: string;
}

/**
 * Device-installed fonts only (no custom font files or downloads).
 * Lets teachers test how different system fonts align on the four-line grid.
 */
export const SYSTEM_FONT_OPTIONS: SystemFontOption[] = [
    {
        id: 'system-cursive',
        label: 'System Cursive',
        fontFamily: 'cursive',
    },
    {
        id: 'snell-roundhand',
        label: 'Snell Roundhand (iPad/macOS)',
        fontFamily: '"Snell Roundhand", "Apple Chancery", cursive',
    },
    {
        id: 'apple-chancery',
        label: 'Apple Chancery (iPad/macOS)',
        fontFamily: '"Apple Chancery", cursive',
    },
    {
        id: 'zapfino',
        label: 'Zapfino (iPad/macOS)',
        fontFamily: '"Zapfino", cursive',
    },
    {
        id: 'segoe-script',
        label: 'Segoe Script (Windows)',
        fontFamily: '"Segoe Script", "Lucida Handwriting", cursive',
    },
    {
        id: 'bradley-hand',
        label: 'Bradley Hand',
        fontFamily: '"Bradley Hand", "Segoe Print", cursive',
    },
    {
        id: 'serif',
        label: 'System Serif',
        fontFamily: 'Georgia, "Times New Roman", serif',
    },
    {
        id: 'sans',
        label: 'System Sans',
        fontFamily: 'system-ui, -apple-system, sans-serif',
    },
];

function computeFontSizeForXHeight(
    ctx: CanvasRenderingContext2D,
    fontFamily: string,
    targetXHeightPx: number,
): number {
    const testSize = 200;
    ctx.save();
    ctx.font = `${testSize}px ${fontFamily}`;
    const metrics = ctx.measureText('x');
    ctx.restore();

    const ascent = metrics.actualBoundingBoxAscent;
    const xRatio = ascent > 0 ? ascent / testSize : 0.5;
    // Clamp ratio to avoid extreme sizes if a device font reports unusual metrics.
    const safeRatio = Math.min(0.85, Math.max(0.2, xRatio));
    return targetXHeightPx / safeRatio;
}

export interface DrawCreateSetCanvasParams {
    ctx: CanvasRenderingContext2D;
    layout: GridLayout;
    word: string;
    fontFamily: string;
    strokes: CreateSetStroke[];
}

export function drawCreateSetCanvas({
    ctx,
    layout,
    word,
    fontFamily,
    strokes,
}: DrawCreateSetCanvasParams): void {
    const { canvasWidth, canvasHeight, unitPx, baselineY } = layout;
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const lineLeft = canvasWidth * 0.05;
    const lineRight = canvasWidth * 0.95;
    drawFourLineGrid(ctx, layout, lineLeft, lineRight);

    // Draw installed system font tracing guide aligned to baseline and x-height.
    if (word.length > 0) {
        const fontSize = computeFontSizeForXHeight(ctx, fontFamily, unitPx);
        ctx.save();
        ctx.font = `${fontSize}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
        ctx.fillText(word, canvasWidth / 2, baselineY);
        ctx.restore();
    }

    // Draw recorded strokes in order. Single-point strokes (e.g. i/j dots) are rendered as dots.
    const strokeWidth = Math.max(4, unitPx * 0.12);
    const dotRadius = strokeWidth * 0.65;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = '#1d4ed8';
    ctx.fillStyle = '#1d4ed8';

    for (const stroke of strokes) {
        if (stroke.length === 0) continue;

        if (stroke.length === 1) {
            const p = gridToCanvas(stroke[0].x, stroke[0].y, layout);
            ctx.beginPath();
            ctx.arc(p.x, p.y, dotRadius, 0, Math.PI * 2);
            ctx.fill();
            continue;
        }

        const first = gridToCanvas(stroke[0].x, stroke[0].y, layout);
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < stroke.length; i++) {
            const pt = gridToCanvas(stroke[i].x, stroke[i].y, layout);
            ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
    }

    // Highlight the very first start point so teachers can see where the path begins.
    const firstStroke = strokes.find((s) => s.length > 0);
    if (firstStroke) {
        const startPt = gridToCanvas(firstStroke[0].x, firstStroke[0].y, layout);
        ctx.beginPath();
        ctx.arc(startPt.x, startPt.y, dotRadius * 1.15, 0, Math.PI * 2);
        ctx.fillStyle = '#16a34a';
        ctx.fill();
    }

    ctx.restore();
}
