import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import init, { wasmBytesFromDataUri } from '@voxelize/wasm-mesher';

const EMPTY_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
const workerPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../vendor/voxelize/packages/core/dist/assets/mesh-worker-CPwhgMHG.js',
);

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

describe('wasm data URI loading', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('decodes base64 and percent-encoded data URIs to bytes', () => {
    const base64Uri = `data:application/wasm;base64,${toBase64(EMPTY_WASM)}`;
    expect(wasmBytesFromDataUri(base64Uri)).toEqual(EMPTY_WASM);
    expect(wasmBytesFromDataUri(new URL(base64Uri))).toEqual(EMPTY_WASM);

    const raw = String.fromCharCode(...EMPTY_WASM);
    const encodedUri = `data:application/wasm,${encodeURIComponent(raw)}`;
    expect(wasmBytesFromDataUri(encodedUri)).toEqual(EMPTY_WASM);
  });

  it('leaves ordinary URLs for fetch', () => {
    expect(wasmBytesFromDataUri('https://example.com/mesher.wasm')).toBeNull();
    expect(wasmBytesFromDataUri('/vendor/voxelize/mesher.wasm')).toBeNull();
  });

  it('decodes a data URI that Vite resolved under the worker directory', () => {
    const tricky = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0xfb, 0xff, 0xef, 0x3e]);
    const uri = `data:application/wasm;base64,${toBase64(tricky)}`;
    const wrapped = `http://localhost:5180/vendor/voxelize/packages/core/dist/assets/${uri}`;
    expect(wasmBytesFromDataUri(wrapped)).toEqual(tricky);
    expect(wasmBytesFromDataUri(new URL(wrapped))).toEqual(tricky);
  });

  it('does not fetch when init receives a wasm data URI', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const uri = `data:application/wasm;base64,${toBase64(EMPTY_WASM)}`;
    await expect(init({ module_or_path: uri })).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('mesh worker decodes its embedded wasm data URI before fetch', () => {
    const source = readFileSync(workerPath, 'utf8');
    const marker = 'data:application/wasm;base64,';
    const start = source.indexOf(marker);
    const end = source.indexOf('"', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);

    const guardAt = source.indexOf('wasmBytesFromDataUri(module_or_path)');
    const fetchAt = source.indexOf('module_or_path = fetch(module_or_path)');
    expect(source).toContain('/* @vite-ignore */ "data:application/wasm;base64,');
    expect(source).not.toContain('new URL("data:application/wasm;base64,');
    expect(guardAt).toBeGreaterThan(-1);
    expect(fetchAt).toBeGreaterThan(guardAt);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const bytes = wasmBytesFromDataUri(source.slice(start, end));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(bytes?.subarray(0, 4)).toEqual(new Uint8Array([0x00, 0x61, 0x73, 0x6d]));
    expect(bytes!.length).toBeGreaterThan(1000);
  });
});
