import {
    COUNT_IN_BEATS,
    beatDurationSeconds,
    countInLabel,
    songBeatFromElapsed,
    writingBeatFromSongBeat,
} from './rhythmClockMath';

/**
 * Single master clock: AudioContext.currentTime.
 * Animation frames only READ this clock; they never advance time themselves.
 */
export class RhythmClock {
    private ctx: AudioContext | null = null;
    private startTime = 0;
    private running = false;
    readonly bpm: number;

    constructor(bpm: number) {
        this.bpm = bpm;
    }

    get audioContext(): AudioContext | null {
        return this.ctx;
    }

    get isRunning(): boolean {
        return this.running;
    }

    async startFromUserGesture(): Promise<void> {
        if (!this.ctx) {
            this.ctx = new AudioContext();
        }
        if (this.ctx.state === 'suspended') {
            await this.ctx.resume();
        }
        this.startTime = this.ctx.currentTime + 0.08;
        this.running = true;
        this.scheduleMetronome();
    }

    stop(): void {
        this.running = false;
    }

    async dispose(): Promise<void> {
        this.running = false;
        if (this.ctx) {
            await this.ctx.close();
            this.ctx = null;
        }
    }

    getElapsedSeconds(): number {
        if (!this.ctx || !this.running) return 0;
        return Math.max(0, this.ctx.currentTime - this.startTime);
    }

    getSongBeat(): number {
        if (!this.running) return -0.01;
        return songBeatFromElapsed(this.getElapsedSeconds(), this.bpm);
    }

    getWritingBeat(): number {
        return writingBeatFromSongBeat(this.getSongBeat());
    }

    getCountInLabel(): string | null {
        if (!this.running) return 'Ready';
        return countInLabel(this.getSongBeat());
    }

    private scheduleMetronome(): void {
        const ctx = this.ctx;
        if (!ctx) return;

        const beatDur = beatDurationSeconds(this.bpm);
        // Count-in 4 beats, then keep clicking through a short practice window
        // so the master clock can be checked by ear.
        const totalBeats = COUNT_IN_BEATS + 8;

        for (let i = 0; i < totalBeats; i++) {
            const when = this.startTime + i * beatDur;
            const accent = i % 4 === 0;
            this.playClick(ctx, when, accent);
        }
    }

    private playClick(ctx: AudioContext, when: number, accent: boolean): void {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = accent ? 880 : 660;
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.14, when + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(when);
        osc.stop(when + 0.08);
    }
}
