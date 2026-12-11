/**
 * Display-only zone copy (Phase 4 §2). Server remains authoritative;
 * this mirrors `voxel-server/config/zones.json` for HUD labels.
 */

export type ZoneKind = 'build' | 'spawn' | 'protected';

export type ZoneDef = {
  id: string;
  kind: ZoneKind;
  label: string;
  min: [number, number, number];
  max: [number, number, number];
  floor?: string;
  maxHeight?: number;
};

export type ZonesFile = {
  schema: number;
  world: string;
  updatedAt?: string;
  defaultKind: ZoneKind;
  zones: ZoneDef[];
};

/** Inclusive world block bounds for lc-mvp (chunks [-8,-8]..[7,7], size 16). */
export const WORLD_MIN_XZ = -128;
export const WORLD_MAX_XZ = 127;
export const WORLD_MIN_Y = 0;
export const WORLD_MAX_Y = 255;

export const DEFAULT_ZONES: ZonesFile = {
  schema: 1,
  world: 'lc-mvp',
  updatedAt: '2026-12-09T00:00:00+08:00',
  defaultKind: 'protected',
  zones: [
    {
      id: 'spawn',
      kind: 'spawn',
      label: 'Spawn Plaza',
      min: [-24, 0, -24],
      max: [23, 63, 23],
    },
    {
      id: 'build-a',
      kind: 'build',
      label: 'Build Zone A',
      min: [40, 1, -24],
      max: [87, 48, 23],
      floor: 'zone_floor_a',
      maxHeight: 48,
    },
    {
      id: 'build-b',
      kind: 'build',
      label: 'Build Zone B',
      min: [-88, 1, -24],
      max: [-41, 48, 23],
      floor: 'zone_floor_b',
      maxHeight: 48,
    },
    {
      id: 'build-c',
      kind: 'build',
      label: 'Build Zone C',
      min: [-24, 1, 40],
      max: [23, 48, 87],
      floor: 'zone_floor_c',
      maxHeight: 48,
    },
    {
      id: 'build-d',
      kind: 'build',
      label: 'Build Zone D',
      min: [-24, 1, -88],
      max: [23, 48, -41],
      floor: 'zone_floor_d',
      maxHeight: 48,
    },
    {
      id: 'lake',
      kind: 'protected',
      label: 'Lake',
      min: [100, 0, 100],
      max: [120, 20, 120],
    },
  ],
};

function inAabb(
  x: number,
  y: number,
  z: number,
  min: [number, number, number],
  max: [number, number, number],
): boolean {
  return (
    x >= min[0] &&
    x <= max[0] &&
    y >= min[1] &&
    y <= max[1] &&
    z >= min[2] &&
    z <= max[2]
  );
}

function aabbOverlap(
  a: ZoneDef,
  b: ZoneDef,
): boolean {
  return (
    a.min[0] <= b.max[0] &&
    a.max[0] >= b.min[0] &&
    a.min[1] <= b.max[1] &&
    a.max[1] >= b.min[1] &&
    a.min[2] <= b.max[2] &&
    a.max[2] >= b.min[2]
  );
}

/** Client-side mirror of server zone validation (display / tests). */
export function validateZonesFile(file: ZonesFile): string[] {
  const errors: string[] = [];
  if (file.world !== 'lc-mvp') {
    errors.push(`unexpected world "${file.world}" (expected lc-mvp)`);
  }

  const ids = new Set<string>();
  for (const zone of file.zones) {
    if (ids.has(zone.id)) {
      errors.push(`duplicate zone id "${zone.id}"`);
    }
    ids.add(zone.id);

    if (zone.min[0] > zone.max[0] || zone.min[1] > zone.max[1] || zone.min[2] > zone.max[2]) {
      errors.push(`zone "${zone.id}" has min > max on an axis`);
    }

    if (
      zone.min[0] < WORLD_MIN_XZ ||
      zone.max[0] > WORLD_MAX_XZ ||
      zone.min[2] < WORLD_MIN_XZ ||
      zone.max[2] > WORLD_MAX_XZ ||
      zone.min[1] < WORLD_MIN_Y ||
      zone.max[1] > WORLD_MAX_Y
    ) {
      errors.push(`zone "${zone.id}" extends outside world bounds`);
    }
  }

  const builds = file.zones.filter((z) => z.kind === 'build');
  const spawns = file.zones.filter((z) => z.kind === 'spawn');

  for (let i = 0; i < builds.length; i += 1) {
    for (let j = i + 1; j < builds.length; j += 1) {
      if (aabbOverlap(builds[i], builds[j])) {
        errors.push(`build zones "${builds[i].id}" and "${builds[j].id}" overlap`);
      }
    }
    for (const spawn of spawns) {
      if (aabbOverlap(builds[i], spawn)) {
        errors.push(`build zone "${builds[i].id}" overlaps spawn "${spawn.id}"`);
      }
    }
  }

  return errors;
}

export function loadZonesFile(file: ZonesFile | null | undefined): ZonesFile {
  if (!file || !Array.isArray(file.zones) || file.zones.length === 0) {
    return DEFAULT_ZONES;
  }
  return file;
}

export function zoneAt(file: ZonesFile, x: number, y: number, z: number): ZoneDef | null {
  for (const zone of file.zones) {
    if (inAabb(x, y, z, zone.min, zone.max)) return zone;
  }
  return null;
}

/** HUD label: named zone label, or "Protected area" when outside. */
export function zoneLabelAt(file: ZonesFile, x: number, y: number, z: number): string {
  const zone = zoneAt(file, x, y, z);
  if (!zone) return 'Protected area';
  if (zone.kind === 'protected') return zone.label || 'Protected area';
  return zone.label;
}
