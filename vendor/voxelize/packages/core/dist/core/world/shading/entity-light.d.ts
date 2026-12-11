import type { Color, NodeMaterial } from "three/webgpu";
import { type LightConeUniforms } from "../light-cones";
/** The node inputs an entity material had before the voxel light took it. */
type EntityLightOriginal = {
    colorNode: NodeMaterial["colorNode"];
    outputNode: NodeMaterial["outputNode"];
};
/**
 * The light an entity material is drawn in: a colour the CPU samples at its
 * owner (LightShined), changed in place. The material holds it
 * (`userData.entityLight`) and its graph reads it per draw.
 */
export type EntityLightValue = {
    value: Color;
};
/**
 * Light an entity's material by the voxel light at its owner (`light`)
 * with the light cones screen-blended in, and draw the beams'
 * in-scattered glow over its finished colour, so a body standing in a beam
 * neither stays dark nor cuts a hole in the shaft. Composes over the
 * material's own colour and output nodes; `restore` hands them back.
 */
export declare function applyEntityLight(material: NodeMaterial, light: EntityLightValue, cones: LightConeUniforms): void;
/** Undo {@link applyEntityLight}: the material's own nodes back. */
export declare function restoreEntityLight(material: NodeMaterial): void;
/** The colour and output nodes `material` had before the voxel light. */
export declare function entityLightOriginalOf(material: NodeMaterial): EntityLightOriginal | null;
export {};
//# sourceMappingURL=entity-light.d.ts.map