import { beatDurationSeconds } from '../mvp/rhythmClockMath';
import { clampCreateSetBpm, CREATE_SET_BPM_DEFAULT } from './bpm';

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;

/**
 * Standalone continuous metronome for Create Set auditioning.
 * Uses AudioContext.currentTime with a lookahead scheduler so playback
 * is not capped to a fixed beat count and adapts cleanly when BPM changes.
 */
export class CreateSetMetronome {
    private ctx: AudioContext | null = null;
    private timerId: number | null = null;
    private nextNoteTime = 0;
    private beatIndex = 0;
    private bpm: number;
    private running = false;

    constructor(bpm: number = CREATE_SET_BPM_DEFAULT) {
        this.bpm = clampCreateSetBpm(bpm);
    }

    get isRunning(): boolean {
        return this.running;
    }

    setBpm(nextBpm: number): void {
        this.bpm = clampCreateSetBpm(nextBpm);
    }

    async start(): Promise<void> {
        if (this.running) return;
        if (!this.ctx) {
            this.ctx = new AudioContext();
        }
        if (this.ctx.state === 'suspended') {
            await this.ctx.resume();
        }
        this.beatIndex = 0;
        this.nextNoteTime = this.ctx.currentTime + 0.05;
        this.running = true;
        this.scheduler();
        this.timerId = window.setInterval(() => this.scheduler(), LOOKAHEAD_MS);
    }

    stop(): void {
        this.running = false;
        if (this.timerId !== null) {
            window.clearInterval(this.timerId);
            this.timerId = null;
        }
    }

    async dispose(): Promise<void> {
        this.stop();
        if (this.ctx) {
            await this.ctx.close();
            this.ctx = null;
        }
    }

    private scheduler(): void {
        const ctx = this.ctx;
        if (!ctx || !this.running) return;

        while (this.nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
            const accent = this.beatIndex % 4 === 0;
            this.playClick(ctx, this.nextNoteTime, accent);
            this.nextNoteTime += beatDurationSeconds(this.bpm);
            this.beatIndex += 1;
        }
    }

    private playClick(ctx: AudioContext, when: number, accent: boolean): void {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = accent ? 880 : 660;
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(accent ? 0.2 : 0.13, when + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(when);
        osc.stop(when + 0.08);
    }
}
