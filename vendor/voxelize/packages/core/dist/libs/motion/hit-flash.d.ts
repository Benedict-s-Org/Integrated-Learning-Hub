import { Color } from "three/webgpu";
/**
 * The flash a struck body shows, for any rig that owns its own tint: a
 * near-white pop the frame the blow lands, then red that holds and fades.
 * Rigs mix toward it after their lighting, so a body struck in the dark
 * still flashes. A game passes its own {@link HitFlashProfile} for bodies
 * that should flash fainter (faces that must stay legible, worn armour).
 */
export declare const HIT_FLASH: {
    readonly popMs: 40;
    readonly popAmount: 0.8;
    readonly peak: 0.75;
    readonly holdMs: 90;
    readonly fadeMs: 160;
};
/** A flash's timing and strength. */
export type HitFlashProfile = {
    readonly popMs: number;
    readonly popAmount: number;
    readonly peak: number;
    readonly holdMs: number;
    readonly fadeMs: number;
};
/** Milliseconds from the blow until a profile's flash is gone. */
export declare const hitFlashMs: (profile: HitFlashProfile) => number;
/** Milliseconds from the blow until the flash is gone. */
export declare const HIT_FLASH_MS: number;
/** The flash's red and its pop, in the shaders' working (linear) space. */
export declare const HIT_FLASH_RED: Color;
export declare const HIT_FLASH_POP: Color;
/**
 * The flash `elapsedMs` after a hit: writes its colour into `color` and
 * returns how far to mix toward it (0 once it is over, or before any hit).
 * `isCalm` (reduced motion) drops the white pop and opens on the red.
 */
export declare function sampleHitFlash(elapsedMs: number, color: Color, isCalm?: boolean, profile?: HitFlashProfile): number;
/** The red a body keeps while it tips over dead: the hold, never the pop. */
export declare function holdHitFlash(color: Color): number;
/** The recoil lean a struck body takes: out and back over this long. */
export declare const HIT_RECOIL_MS = 120;
/** 0..1 of the recoil lean `elapsedMs` after a hit (a half sine). */
export declare function sampleHitRecoil(elapsedMs: number): number;
//# sourceMappingURL=hit-flash.d.ts.map