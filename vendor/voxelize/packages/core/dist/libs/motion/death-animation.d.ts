import type { Vector3 } from "three/webgpu";
/** Milliseconds from `start()` until the body has shrunk to nothing — the
 *  moment a dying thing is gone from where it fell. Anything that follows a
 *  death (a wake teleport, a respawn) keys off this so it lands only once
 *  observers have watched the body vanish. */
export declare const DEATH_BODY_GONE_MS: number;
export declare class DeathAnimation {
    private startTime;
    private poofSpawned;
    private _onPoof?;
    start(onPoof?: (position: Vector3) => void): void;
    /** Begin already over: the body was gone before anyone here could watch
     *  it fall (a late joiner seeing a player already down). No poof. */
    startGone(): void;
    /** Take the poof from a second report of the same death, when the first
     *  started the fall without one. */
    adoptPoof(onPoof: (position: Vector3) => void): void;
    get active(): boolean;
    /** Forget the death: `active` goes false and the next `start()` begins a
     *  fresh tip-over. For bodies that come back (players wake at home or the spawn;
     *  creatures are simply deleted and never need this). */
    reset(): void;
    get elapsed(): number;
    /** True once the tip-over has run its course and the body has vanished. */
    get isBodyGone(): boolean;
    getTipAngle(): number;
    getScale(baseScale: number): number;
    getHitIntensity(): number;
    checkPoof(position: Vector3): void;
    applyEdgePivot(position: Vector3, bodyDirY: number, size: number, pivotH: number, pivotW: number, out: Vector3): void;
}
//# sourceMappingURL=death-animation.d.ts.map