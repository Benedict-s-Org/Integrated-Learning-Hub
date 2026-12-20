/**
 * Four-line grid in letter units:
 * descender y=-1, baseline y=0, midline y=1, top line y=2.
 * Canvas y grows downward, so conversion flips y.
 * Future font tracing should reuse this same layout.
 */

export interface GridLayout {
    originX: number;
    baselineY: number;
    unitPx: number;
    topY: number;
    midY: number;
    descenderY: number;
    canvasWidth: number;
    canvasHeight: number;
}

export function createGridLayout(canvasWidth: number, canvasHeight: number): GridLayout {
    const paddingX = canvasWidth * 0.1;
    const paddingY = canvasHeight * 0.12;
    const availableHeight = Math.max(1, canvasHeight - paddingY * 2);
    // Span from y=-1 to y=2 is 3 units; leave a little air above/below.
    const unitPx = availableHeight / 3.6;
    const baselineY = paddingY + unitPx * 2.3;
    const originX = paddingX + unitPx * 0.35;

    return {
        originX,
        baselineY,
        unitPx,
        topY: baselineY - 2 * unitPx,
        midY: baselineY - unitPx,
        descenderY: baselineY + unitPx,
        canvasWidth,
        canvasHeight,
    };
}

export function gridToCanvas(x: number, y: number, layout: GridLayout): { x: number; y: number } {
    return {
        x: layout.originX + x * layout.unitPx,
        y: layout.baselineY - y * layout.unitPx,
    };
}

export function canvasToGrid(x: number, y: number, layout: GridLayout): { x: number; y: number } {
    return {
        x: (x - layout.originX) / layout.unitPx,
        y: (layout.baselineY - y) / layout.unitPx,
    };
}

export function drawFourLineGrid(ctx: CanvasRenderingContext2D, layout: GridLayout, lineLeft: number, lineRight: number) {
    const lines: Array<{ y: number; dashed: boolean; width: number; color: string }> = [
        { y: layout.topY, dashed: false, width: 2, color: '#94a3b8' },
        { y: layout.midY, dashed: true, width: 2, color: '#94a3b8' },
        { y: layout.baselineY, dashed: false, width: 3.5, color: '#334155' },
        { y: layout.descenderY, dashed: false, width: 2, color: '#94a3b8' },
    ];

    for (const line of lines) {
        ctx.beginPath();
        ctx.setLineDash(line.dashed ? [10, 10] : []);
        ctx.strokeStyle = line.color;
        ctx.lineWidth = line.width;
        ctx.moveTo(lineLeft, line.y);
        ctx.lineTo(lineRight, line.y);
        ctx.stroke();
    }
    ctx.setLineDash([]);
}
