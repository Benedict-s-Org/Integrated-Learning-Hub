export const MVP_LETTER_C_ID = 'mvp-letter-c';
export const MVP_LETTER_C_BPM = 66;
export const COUNT_IN_BEATS = 4;

export function beatDurationSeconds(bpm: number): number {
    return 60 / bpm;
}

/** Song beat 0 is the first count-in click. Writing beat 0 starts after count-in. */
export function songBeatFromElapsed(elapsedSec: number, bpm: number): number {
    return elapsedSec / beatDurationSeconds(bpm);
}

export function writingBeatFromSongBeat(songBeat: number, countInBeats: number = COUNT_IN_BEATS): number {
    return songBeat - countInBeats;
}

export function countInLabel(songBeat: number, countInBeats: number = COUNT_IN_BEATS): string | null {
    if (songBeat < 0) return 'Ready';
    if (songBeat < countInBeats) return String(Math.floor(songBeat) + 1);
    if (songBeat < countInBeats + 1) return 'Go!';
    return null;
}
