import * as THREE from "three/webgpu";
export declare function writeInstanceMatrix(mesh: THREE.InstancedMesh, index: number, matrix: THREE.Matrix4): void;
/** A per-instance attribute: its own buffer, or a view into a packed one. */
export type InstanceAttribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
export declare function writeInstanceColor(attribute: InstanceAttribute, index: number, r: number, g: number, b: number): void;
/**
 * Marks instance `index` of `attribute` written: the next upload sends one
 * span covering every instance marked since the last upload, in the buffer
 * the attribute lives in (its own, or a packed one it shares).
 */
export declare function markInstanceChanged(attribute: InstanceAttribute, index: number): void;
//# sourceMappingURL=instance-write.d.ts.map