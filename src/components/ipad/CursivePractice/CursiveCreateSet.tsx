import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Square, Volume2, VolumeX, PenTool } from 'lucide-react';
import { canvasToGrid, createGridLayout } from './mvp/cursiveGridLayout';
import { shouldAcceptPointer } from './mvp/pointerGate';
import {
    CREATE_SET_BPM_DEFAULT,
    CREATE_SET_BPM_MAX,
    CREATE_SET_BPM_MIN,
    clampCreateSetBpm,
} from './createSet/bpm';
import { drawCreateSetCanvas, SYSTEM_FONT_OPTIONS } from './createSet/drawCreateSetCanvas';
import { CreateSetMetronome } from './createSet/metronome';
import {
    createSetPathLength,
    createSetPlaybackBeats,
    type CreateSetStroke,
} from './createSet/strokePath';
import {
    canDrawCreateSetPath,
    canStartCreateSetPlayback,
    validateTargetWord,
} from './createSet/targetWord';

interface CursiveCreateSetProps {
    onBack: () => void;
}

const MIN_MOVE_GRID_DISTANCE = 0.01;

export const CursiveCreateSet: React.FC<CursiveCreateSetProps> = ({ onBack }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const layoutRef = useRef(createGridLayout(800, 420));
    const activePointerRef = useRef<number | null>(null);
    const metronomeRef = useRef<CreateSetMetronome | null>(null);

    const [rawWord, setRawWord] = useState('');
    const [bpm, setBpm] = useState(CREATE_SET_BPM_DEFAULT);
    const [fontId, setFontId] = useState(SYSTEM_FONT_OPTIONS[0].id);
    const [strokes, setStrokes] = useState<CreateSetStroke[]>([]);
    const [metronomeOn, setMetronomeOn] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);

    const wordResult = useMemo(() => validateTargetWord(rawWord), [rawWord]);
    const canDraw = canDrawCreateSetPath(wordResult);
    const canPlay = canStartCreateSetPlayback(wordResult, strokes);
    const selectedFont = useMemo(
        () => SYSTEM_FONT_OPTIONS.find((opt) => opt.id === fontId) ?? SYSTEM_FONT_OPTIONS[0],
        [fontId],
    );

    const pathLength = useMemo(() => createSetPathLength(strokes), [strokes]);
    const playbackBeats = useMemo(() => createSetPlaybackBeats(strokes, bpm), [strokes, bpm]);
    const dotStrokeCount = useMemo(
        () => strokes.filter((stroke) => stroke.length === 1).length,
        [strokes],
    );

    const redraw = useCallback(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        drawCreateSetCanvas({
            ctx,
            layout: layoutRef.current,
            word: wordResult.ok ? wordResult.word : '',
            fontFamily: selectedFont.fontFamily,
            strokes,
        });
    }, [selectedFont.fontFamily, strokes, wordResult.ok, wordResult.word]);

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
        redraw();
    }, [redraw]);

    useEffect(() => {
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
        return () => {
            window.removeEventListener('resize', resizeCanvas);
        };
    }, [resizeCanvas]);

    useEffect(() => {
        redraw();
    }, [redraw]);

    useEffect(() => {
        return () => {
            void metronomeRef.current?.dispose();
            metronomeRef.current = null;
        };
    }, []);

    const pointerToGrid = (event: React.PointerEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        const px = (event.clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
        const py = (event.clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
        return canvasToGrid(px, py, layoutRef.current);
    };

    const handleWordChange = (value: string) => {
        setRawWord(value);
        setStrokes([]);
        activePointerRef.current = null;
        setStatusMessage(null);
    };

    const handleBpmChange = (value: number) => {
        const clamped = clampCreateSetBpm(value);
        setBpm(clamped);
        metronomeRef.current?.setBpm(clamped);
    };

    const toggleMetronome = async () => {
        if (!metronomeRef.current) {
            metronomeRef.current = new CreateSetMetronome(bpm);
        }
        if (metronomeRef.current.isRunning) {
            metronomeRef.current.stop();
            setMetronomeOn(false);
            return;
        }
        metronomeRef.current.setBpm(bpm);
        await metronomeRef.current.start();
        setMetronomeOn(true);
    };

    const handleClear = () => {
        activePointerRef.current = null;
        setStrokes([]);
        setStatusMessage(null);
    };

    const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (!shouldAcceptPointer(activePointerRef.current, event.pointerId)) return;
        if (!canDraw) {
            setStatusMessage(wordResult.error ?? 'Enter an English word before drawing.');
            return;
        }
        const grid = pointerToGrid(event);
        if (!grid) return;

        event.currentTarget.setPointerCapture(event.pointerId);
        activePointerRef.current = event.pointerId;
        setStatusMessage(null);
        // Start a new independent stroke; even a single-point dot stroke is preserved.
        setStrokes((prev) => [...prev, [grid]]);
    };

    const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (!shouldAcceptPointer(activePointerRef.current, event.pointerId)) return;
        if (activePointerRef.current === null || !canDraw) return;

        const grid = pointerToGrid(event);
        if (!grid) return;

        setStrokes((prev) => {
            if (prev.length === 0) return [[grid]];
            const current = prev[prev.length - 1];
            const last = current[current.length - 1];
            if (last && Math.hypot(grid.x - last.x, grid.y - last.y) < MIN_MOVE_GRID_DISTANCE) {
                return prev;
            }
            const next = prev.slice();
            next[next.length - 1] = [...current, grid];
            return next;
        });
    };

    const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (!shouldAcceptPointer(activePointerRef.current, event.pointerId)) return;
        activePointerRef.current = null;
    };

    const handlePreviewClick = () => {
        if (!canPlay) {
            setStatusMessage(
                !wordResult.ok
                    ? (wordResult.error ?? 'Enter an English word.')
                    : 'Draw a path with measurable length before starting Preview.',
            );
            return;
        }
        setStatusMessage('Preview playback will be added in Step 3.');
    };

    const handleTestClick = () => {
        if (!canPlay) {
            setStatusMessage(
                !wordResult.ok
                    ? (wordResult.error ?? 'Enter an English word.')
                    : 'Draw a path with measurable length before starting Test.',
            );
            return;
        }
        setStatusMessage('Test mode playback will be added in Step 3.');
    };

    const handleBack = () => {
        metronomeRef.current?.stop();
        onBack();
    };

    return (
        <div className="flex flex-col min-h-screen bg-slate-50">
            <header className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3 bg-white border-b border-slate-200">
                <div className="flex items-center gap-3">
                    <button
                        onClick={handleBack}
                        className="flex items-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium transition-colors"
                    >
                        <ArrowLeft size={18} />
                        <span>Back</span>
                    </button>
                    <div>
                        <h1 className="text-lg sm:text-xl font-bold text-slate-800">
                            Create Set (Local Try-out)
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500">
                            Unsaved session · stays on this device
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={handleClear}
                        disabled={strokes.length === 0}
                        className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        <RotateCcw size={16} />
                        <span>Clear</span>
                    </button>
                    <button
                        onClick={handlePreviewClick}
                        disabled={!canPlay}
                        className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        <Play size={16} fill="currentColor" />
                        <span>Preview</span>
                    </button>
                    <button
                        onClick={handleTestClick}
                        disabled={!canPlay}
                        className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        <PenTool size={16} />
                        <span>Test</span>
                    </button>
                </div>
            </header>

            <section className="px-4 sm:px-6 py-4 bg-white border-b border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                <div>
                    <label
                        htmlFor="create-set-word"
                        className="block text-sm font-semibold text-slate-700 mb-1"
                    >
                        Target Word (English letters only)
                    </label>
                    <input
                        id="create-set-word"
                        type="text"
                        value={rawWord}
                        onChange={(e) => handleWordChange(e.target.value)}
                        placeholder="e.g. cat"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
                    />
                    {rawWord.length > 0 && !wordResult.ok ? (
                        <p className="mt-1 text-xs font-medium text-red-600">{wordResult.error}</p>
                    ) : (
                        <p className="mt-1 text-xs text-slate-500">
                            Changing the word clears the drawn path.
                        </p>
                    )}
                </div>

                <div>
                    <label
                        htmlFor="create-set-bpm"
                        className="block text-sm font-semibold text-slate-700 mb-1"
                    >
                        Tempo: {bpm} BPM
                    </label>
                    <div className="flex items-center gap-3">
                        <input
                            id="create-set-bpm"
                            type="range"
                            min={CREATE_SET_BPM_MIN}
                            max={CREATE_SET_BPM_MAX}
                            step={1}
                            value={bpm}
                            onChange={(e) => handleBpmChange(Number(e.target.value))}
                            className="flex-1"
                        />
                        <input
                            type="number"
                            min={CREATE_SET_BPM_MIN}
                            max={CREATE_SET_BPM_MAX}
                            value={bpm}
                            onChange={(e) => handleBpmChange(Number(e.target.value))}
                            aria-label="BPM value"
                            className="w-16 px-2 py-1 rounded-lg border border-slate-300 text-sm text-center text-slate-800"
                        />
                        <button
                            onClick={() => void toggleMetronome()}
                            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
                                metronomeOn
                                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                            title={metronomeOn ? 'Stop metronome' : 'Play metronome'}
                        >
                            {metronomeOn ? <VolumeX size={16} /> : <Volume2 size={16} />}
                            {metronomeOn ? <Square size={12} fill="currentColor" /> : <span>Click</span>}
                        </button>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                        Range {CREATE_SET_BPM_MIN}–{CREATE_SET_BPM_MAX} BPM · continuous metronome click
                    </p>
                </div>

                <div>
                    <label
                        htmlFor="create-set-font"
                        className="block text-sm font-semibold text-slate-700 mb-1"
                    >
                        Guide Font (device-installed)
                    </label>
                    <select
                        id="create-set-font"
                        value={fontId}
                        onChange={(e) => setFontId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800 bg-white"
                    >
                        {SYSTEM_FONT_OPTIONS.map((option) => (
                            <option key={option.id} value={option.id}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                    <p className="mt-1 text-xs text-slate-500">
                        Uses fonts installed on this device only.
                    </p>
                </div>
            </section>

            <div className="px-4 sm:px-6 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600">
                <div className="flex flex-wrap gap-4">
                    <span>Strokes: {strokes.length}{dotStrokeCount > 0 ? ` (${dotStrokeCount} dot)` : ''}</span>
                    <span>Path length: {pathLength.toFixed(2)} units</span>
                    <span>Est. beats: {pathLength > 0 ? playbackBeats.toFixed(2) : '—'}</span>
                </div>
                {statusMessage ? (
                    <span className="font-medium text-blue-700">{statusMessage}</span>
                ) : !canDraw ? (
                    <span className="text-amber-700 font-medium">
                        {wordResult.error ?? 'Enter an English word to start drawing.'}
                    </span>
                ) : !canPlay ? (
                    <span className="text-slate-500">
                        Draw a path with length to enable Preview and Test.
                    </span>
                ) : (
                    <span className="text-emerald-700 font-medium">
                        Path ready for Step 3 Preview / Test.
                    </span>
                )}
            </div>

            <main className="flex-1 p-4 sm:p-6 flex flex-col">
                <div
                    ref={wrapRef}
                    className={`flex-1 min-h-[360px] bg-white rounded-3xl border shadow-sm relative overflow-hidden touch-none select-none ${
                        canDraw ? 'border-slate-200' : 'border-amber-200 bg-slate-50'
                    }`}
                >
                    <canvas
                        ref={canvasRef}
                        className={`absolute inset-0 w-full h-full ${canDraw ? 'cursor-crosshair' : 'cursor-not-allowed'}`}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                    />
                    {!canDraw && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <div className="px-4 py-2 rounded-xl bg-white/90 border border-slate-200 text-slate-600 text-sm font-medium shadow-sm">
                                {wordResult.error ?? 'Enter an English word to start drawing.'}
                            </div>
                        </div>
                    )}
                </div>
                <p className="mt-2 text-xs text-slate-500 text-center">
                    Draw with mouse, Apple Pencil, or finger. Lift the pen anytime to add separate strokes or dots (e.g. i, j).
                </p>
            </main>
        </div>
    );
};
