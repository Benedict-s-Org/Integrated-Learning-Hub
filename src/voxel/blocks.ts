/**
 * Shared block metadata / registry for Learning Community (Route B).
 * Source of truth: `shared/voxel/blocks.json` (Phase 4 §1).
 */

// Vite resolves JSON outside `src/`; keep a typed cast for the TS graph.
import sharedBlocksJson from '../../shared/voxel/blocks.json';

export type StudentBreak = 'own' | 'never';

export type BlockDef = {
  id: number;
  name: string;
  label: string;
  color: string;
  studentPlace: boolean;
  studentBreak: StudentBreak;
  adminOnly: boolean;
  staffAllowed?: boolean;
  transparent?: boolean;
  hotbar?: number | null;
  worldgen?: boolean;
};

export type BlocksFile = {
  schema: number;
  blocks: BlockDef[];
};

export type BlocksRegistry = BlocksFile;

/** Validate shared blocks.json invariants (also enforced by Rust build.rs). */
export function validateBlocksFile(file: BlocksFile): string[] {
  const errors: string[] = [];
  const ids = new Set<number>();
  const names = new Set<string>();

  for (const block of file.blocks) {
    if (block.id === 0) {
      errors.push('id 0 is reserved for air');
    }
    if (ids.has(block.id)) {
      errors.push(`duplicate block id ${block.id}`);
    }
    ids.add(block.id);

    if (names.has(block.name)) {
      errors.push(`duplicate block name "${block.name}"`);
    }
    names.add(block.name);

    if (block.id >= 1 && block.id <= 12 && block.studentPlace !== true) {
      errors.push(`block id ${block.id} ("${block.name}") must have studentPlace: true`);
    }
  }

  for (let id = 1; id <= 12; id += 1) {
    if (!ids.has(id)) {
      errors.push(`missing required student-placeable block id ${id}`);
    }
  }

  return errors;
}

const sharedFile = sharedBlocksJson as BlocksFile;

/** Phase 4 MVP table loaded from `shared/voxel/blocks.json`. */
export const DEFAULT_BLOCKS_REGISTRY: BlocksRegistry = {
  schema: typeof sharedFile.schema === 'number' ? sharedFile.schema : 1,
  blocks: Array.isArray(sharedFile.blocks) ? sharedFile.blocks : [],
};

export function loadBlocksRegistry(file: BlocksFile | null | undefined): BlocksRegistry {
  if (!file || !Array.isArray(file.blocks) || file.blocks.length === 0) {
    return DEFAULT_BLOCKS_REGISTRY;
  }
  return {
    schema: typeof file.schema === 'number' ? file.schema : 1,
    blocks: file.blocks,
  };
}

export function getBlockById(registry: BlocksRegistry, id: number): BlockDef | undefined {
  return registry.blocks.find((block) => block.id === id);
}

export function getBlockByName(registry: BlocksRegistry, name: string): BlockDef | undefined {
  return registry.blocks.find((block) => block.name === name);
}

/** Hotbar keys 1–9 in slot order. */
export function getHotbarBlocks(registry: BlocksRegistry): BlockDef[] {
  return registry.blocks
    .filter((block) => typeof block.hotbar === 'number' && block.hotbar >= 1 && block.hotbar <= 9)
    .sort((a, b) => (a.hotbar as number) - (b.hotbar as number));
}

export function isStudentPlaceable(registry: BlocksRegistry, id: number): boolean {
  const block = getBlockById(registry, id);
  return Boolean(block?.studentPlace);
}
