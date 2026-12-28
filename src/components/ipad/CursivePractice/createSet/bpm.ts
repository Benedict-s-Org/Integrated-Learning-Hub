export const CREATE_SET_BPM_DEFAULT = 66;
export const CREATE_SET_BPM_MIN = 40;
export const CREATE_SET_BPM_MAX = 120;

export function clampCreateSetBpm(value: number | undefined): number {
    if (value === undefined || !Number.isFinite(value)) {
        return CREATE_SET_BPM_DEFAULT;
    }
    return Math.min(CREATE_SET_BPM_MAX, Math.max(CREATE_SET_BPM_MIN, Math.round(value)));
}
