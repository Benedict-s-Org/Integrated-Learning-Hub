import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BLOCKS_REGISTRY,
  getBlockById,
  getHotbarBlocks,
  loadBlocksRegistry,
  validateBlocksFile,
  type BlocksFile,
} from './blocks';

const sharedBlocksPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../shared/voxel/blocks.json',
);

describe('blocks registry', () => {
  it('loads shared/voxel/blocks.json with unique ids/names and studentPlace 1–12', () => {
    const raw = readFileSync(sharedBlocksPath, 'utf8');
    const file = JSON.parse(raw) as BlocksFile;

    const errors = validateBlocksFile(file);
    expect(errors).toEqual([]);

    const placeable = file.blocks.filter((b) => b.id >= 1 && b.id <= 12);
    expect(placeable).toHaveLength(12);
    expect(placeable.every((b) => b.studentPlace === true)).toBe(true);

    const barrier = getBlockById(file, 100);
    expect(barrier?.name).toBe('barrier');
    expect(barrier?.studentPlace).toBe(false);
    expect(barrier?.adminOnly).toBe(true);
    expect(barrier?.staffAllowed).toBe(false);

    expect(getBlockById(file, 54)?.color).toBe('#f4a261');
    expect(getBlockById(file, 55)?.color).toBe('#2a9d8f');
    expect(getBlockById(file, 56)?.color).toBe('#e9c46a');
    expect(getBlockById(file, 57)?.color).toBe('#8ab4f8');
  });

  it('DEFAULT_BLOCKS_REGISTRY mirrors the shared JSON', () => {
    const registry = loadBlocksRegistry(null);
    expect(registry.schema).toBe(1);
    expect(registry).toBe(DEFAULT_BLOCKS_REGISTRY);
    expect(validateBlocksFile(registry)).toEqual([]);
  });

  it('loads a provided blocks.json document', () => {
    const file: BlocksFile = {
      schema: 1,
      blocks: [
        {
          id: 1,
          name: 'dirt',
          label: 'Dirt',
          color: '#7a5230',
          studentPlace: true,
          studentBreak: 'own',
          adminOnly: false,
          transparent: false,
          hotbar: 1,
        },
      ],
    };

    const registry = loadBlocksRegistry(file);
    expect(registry.blocks).toHaveLength(1);
    expect(getBlockById(registry, 1)?.label).toBe('Dirt');
  });

  it('lists hotbar slots 1–9 in order', () => {
    const hotbar = getHotbarBlocks(DEFAULT_BLOCKS_REGISTRY);
    expect(hotbar.map((b) => b.hotbar)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(hotbar[0]?.name).toBe('dirt');
  });

  it('flags duplicate ids and missing studentPlace', () => {
    const bad: BlocksFile = {
      schema: 1,
      blocks: [
        {
          id: 1,
          name: 'dirt',
          label: 'Dirt',
          color: '#7a5230',
          studentPlace: false,
          studentBreak: 'own',
          adminOnly: false,
        },
        {
          id: 1,
          name: 'other',
          label: 'Other',
          color: '#000000',
          studentPlace: true,
          studentBreak: 'own',
          adminOnly: false,
        },
      ],
    };
    const errors = validateBlocksFile(bad);
    expect(errors.some((e) => e.includes('duplicate'))).toBe(true);
    expect(errors.some((e) => e.includes('studentPlace'))).toBe(true);
  });
});
