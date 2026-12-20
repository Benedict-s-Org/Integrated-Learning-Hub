import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Home, Play } from 'lucide-react';
import { letterCLower } from './letterBlueprints/c_lower';
import { canvasToGrid, createGridLayout } from './mvp/cursiveGridLayout';
import { drawMvpLetterGuide } from './mvp/drawMvpLetterGuide';
import { drawMvpPracticeLayer, type PracticeInkPoint } from './mvp/drawMvpPracticeLayer';
import { MvpJudgeEngine, type MvpJudgeResult } from './mvp/mvpJudgeEngine';
import { shouldAcceptPointer } from './mvp/pointerGate';
import { RhythmClock } from './mvp/RhythmClock';
import { COUNT_IN_BEATS, MVP_LETTER_C_BPM } from './mvp/rhythmClockMath';

interface CursiveMvpPlayerProps {
    onBack: () => void;
}

export const CursiveMvpPlayer: React.FC<CursiveMvpPlayerProps> = ({ onBack }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const clockRef = useRef<RhythmClock | null>(null);
    const frameRef = useRef<number>(0);
    const layoutRef = useRef(createGridLayout(800, 600));
    const engineRef = useRef(new MvpJudgeEngine(letterCLower));
    const inkRef = useRef<PracticeInkPoint[]>([]);
    const activePointerRef = useRef<number | null>(null);
    const lastJudgementRef = useRef<MvpJudgeResult | null>(null);

    const [started, setStarted] = useState(false);
    const [countLabel, setCountLabel] = useState('Ready');
    const [songBeat, setSongBeat] = useState(0);
    const [writingBeat, setWritingBeat] = useState(-COUNT_IN_BEATS);
    const [score, setScore] = useState(0);
    const [combo, setCombo] = useState(0);
    const [judgeLabel, setJudgeLabel] = useState('');

    const pointerToGrid = (event: React.PointerEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        const px = (event.clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
        const py = (event.clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
        return canvasToGrid(px, py, layoutRef.current);
    };

    const syncJudgeState = () => {
        setScore(engineRef.current.score);
        setCombo(engineRef.current.combo);
        const last = engineRef.current.results[engineRef.current.results.length - 1] ?? null;
        lastJudgementRef.current = last;
        setJudgeLabel(last?.label ?? '');
    };

    const resizeCanvas = useCallback(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;

        const dpr = window.devicePixelRatio || 1;
        const rect = wrap.getBoundingClientRect();
        const cssWidth = Math.max(1, Math.floor(rect.width));
        const cssHeight = Math.max(1, Math.floor(rect.height));

        canvas.width = Math.floor(cssWidth * dpr);
        canvas.height = Math.floor(cssHeight * dpr);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        layoutRef.current = createGridLayout(canvas.width, canvas.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
            drawMvpLetterGuide(ctx, layoutRef.current, letterCLower);
        }
    }, []);

    const paintFrame = useCallback(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        drawMvpLetterGuide(ctx, layoutRef.current, letterCLower);

        const clock = clockRef.current;
        const nextWritingBeat = clock?.isRunning ? clock.getWritingBeat() : -COUNT_IN_BEATS;
        if (clock?.isRunning) {
            const nextSongBeat = clock.getSongBeat();
            const label = clock.getCountInLabel();
            setSongBeat(nextSongBeat);
            setWritingBeat(nextWritingBeat);
            if (label) setCountLabel(label);
            else setCountLabel('');

            const missed = engineRef.current.tick(nextWritingBeat);
            if (missed.length > 0) syncJudgeState();

            if (label) {
                ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
                ctx.font = `bold ${Math.round(layoutRef.current.unitPx * 0.7)}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(label, canvas.width / 2, canvas.height * 0.16);
            }
        }

        drawMvpPracticeLayer(
            ctx,
            layoutRef.current,
            letterCLower,
            nextWritingBeat,
            inkRef.current,
            lastJudgementRef.current,
        );

        frameRef.current = requestAnimationFrame(paintFrame);
    }, []);

    useEffect(() => {
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
        frameRef.current = requestAnimationFrame(paintFrame);
        return () => {
            window.removeEventListener('resize', resizeCanvas);
            cancelAnimationFrame(frameRef.current);
            void clockRef.current?.dispose();
            clockRef.current = null;
        };
    }, [paintFrame, resizeCanvas]);

    const handleStart = async () => {
        if (!clockRef.current) {
            clockRef.current = new RhythmClock(MVP_LETTER_C_BPM);
        }
        engineRef.current = new MvpJudgeEngine(letterCLower);
        inkRef.current = [];
        lastJudgementRef.current = null;
        setScore(0);
        setCombo(0);
        setJudgeLabel('');
        await clockRef.current.startFromUserGesture();
        setStarted(true);
        setCountLabel('1');
    };

    const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (!shouldAcceptPointer(activePointerRef.current, event.pointerId)) return;
        if (!clockRef.current?.isRunning) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        activePointerRef.current = event.pointerId;
        const grid = pointerToGrid(event);
        if (!grid) return;
        inkRef.current = [...inkRef.current, grid];
        const hit = engineRef.current.considerHit(clockRef.current.getWritingBeat(), grid.x, grid.y);
        if (hit) syncJudgeState();
    };

    const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (!shouldAcceptPointer(activePointerRef.current, event.pointerId)) return;
        if (activePointerRef.current === null || !clockRef.current?.isRunning) return;
        const grid = pointerToGrid(event);
        if (!grid) return;
        inkRef.current = [...inkRef.current, grid];
        const hit = engineRef.current.considerHit(clockRef.current.getWritingBeat(), grid.x, grid.y);
        if (hit) syncJudgeState();
    };

    const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (!shouldAcceptPointer(activePointerRef.current, event.pointerId)) return;
        activePointerRef.current = null;
        if (!clockRef.current?.isRunning) return;
        const miss = engineRef.current.notePenLift(clockRef.current.getWritingBeat());
        if (miss) syncJudgeState();
    };

    return (
        <div className="flex flex-col h-screen bg-slate-50 overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-white border-b border-slate-200">
                <button
                    onClick={onBack}
                    className="p-3 bg-slate-100 rounded-full text-slate-700"
                    aria-label="Back to list"
                >
                    <Home size={22} />
                </button>
                <div className="text-center">
                    <h1 className="text-lg font-bold text-slate-800">MVP: letter c</h1>
                    <p className="text-sm text-slate-500">{MVP_LETTER_C_BPM} BPM · 4/4 count-in</p>
                </div>
                <button
                    onClick={() => void handleStart()}
                    disabled={started}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl font-semibold disabled:opacity-50"
                >
                    <Play size={18} fill="currentColor" />
                    {started ? 'Running' : 'Start'}
                </button>
            </div>

            <div className="px-4 py-2 text-xs sm:text-sm text-slate-600 flex flex-wrap gap-3 bg-slate-100 border-b border-slate-200">
                <span>Master clock: AudioContext</span>
                <span>Song beat: {started ? songBeat.toFixed(2) : '—'}</span>
                <span>Writing beat: {started ? writingBeat.toFixed(2) : '—'}</span>
                <span>Count-in: {countLabel || 'Practice'}</span>
                <span>Score: {score}</span>
                <span>Combo: {combo}</span>
                {judgeLabel && <span>Judge: {judgeLabel}</span>}
            </div>

            <div ref={wrapRef} className="flex-1 relative touch-none">
                <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                />
            </div>
        </div>
    );
};
