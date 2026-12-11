import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ZONES,
  loadZonesFile,
  validateZonesFile,
  zoneAt,
  zoneLabelAt,
  type ZonesFile,
} from './zones';

const serverZonesPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../voxel-server/config/zones.json',
);

describe('zoneAt / zoneLabelAt', () => {
  it('returns build zone labels for display-only HUD', () => {
    expect(zoneLabelAt(DEFAULT_ZONES, 50, 10, 0)).toBe('Build Zone A');
    expect(zoneLabelAt(DEFAULT_ZONES, -50, 10, 0)).toBe('Build Zone B');
  });

  it('defaults outside named zones to Protected area', () => {
    expect(zoneAt(DEFAULT_ZONES, 0, 0, 0)?.kind).toBe('spawn');
    expect(zoneLabelAt(DEFAULT_ZONES, 200, 10, 200)).toBe('Protected area');
  });

  it('mirrors voxel-server/config/zones.json and validates', () => {
    const raw = readFileSync(serverZonesPath, 'utf8');
    const file = JSON.parse(raw) as ZonesFile;
    expect(validateZonesFile(file)).toEqual([]);
    expect(validateZonesFile(DEFAULT_ZONES)).toEqual([]);
    expect(loadZonesFile(file).zones).toHaveLength(file.zones.length);
  });

  it('rejects overlapping build zones', () => {
    const bad: ZonesFile = {
      ...DEFAULT_ZONES,
      zones: [
        ...DEFAULT_ZONES.zones,
        {
          id: 'build-x',
          kind: 'build',
          label: 'Overlap',
          min: [40, 1, -24],
          max: [50, 10, 0],
        },
      ],
    };
    const errors = validateZonesFile(bad);
    expect(errors.some((e) => e.includes('overlap'))).toBe(true);
  });
});
