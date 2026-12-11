# Voxelize upstream pin (C1.3)

Checked 2026-12-10. Clone lives outside this repo at `%TEMP%\voxelize-upstream-c13\voxelize`. Nothing under `archive/` was read or edited.

## Pinned commit

| | |
|---|---|
| SHA | `016e4e74a3d73f7bd5dc007010c2da963f083ea7` |
| Date | 2026-12-09 01:23:17 -0800 |
| Subject | fix(lighting): a lamp where no flood reaches lights at full strength again (#161) |
| Branch | `main` tip at check time (re-fetched; still this SHA) |
| `packages/core` version | `3.0.0` |

This is the latest commit whose `packages/core` version is 3.0.0: it is the tip of `main`, and that file’s `version` is still `3.0.0`. The version string has not moved since the 2026-08-03 release commit below (462 commits earlier).

Rust crate version in this tree is also `3.0.0`. `rust-toolchain.toml` channel is `stable`. The smoke test used rustc **1.100.1** and the `wasm32-unknown-unknown` target. Root `packageManager` is `pnpm@10.9.0`.

## `protocol-version.json`

Path: `packages/protocol/src/protocol-version.json`

Git blob: `2aea635cb277107811400e31190f72512764ea21`

```json
{
  "version": 1,
  "mismatchCloseCode": 4001
}
```

Single source of truth for both sides:

- TypeScript `PROTOCOL_VERSION` / `PROTOCOL_MISMATCH_CLOSE_CODE` import this file (`packages/protocol/src/types.ts`).
- Rust `PROTOCOL_VERSION` / `PROTOCOL_MISMATCH_CLOSE_CODE` parse the same file with `include_str!` (`server/world/fixed_step.rs`).

## Does npm `@voxelize/core@3.0.0` match that protocol version?

**The version number matches. The wire schema and the `three` peer do not.** Do not pair the npm tarball with a server built from `016e4e74`.

npm `@voxelize/core@3.0.0` was published **2026-08-03T22:54:47Z**. The git tree that matches that publish is `34cb8522bd328a758a432f0f6aeacfa546d99997` (2026-08-03T22:50:44Z, `chore(release): unify all packages and crates at 3.0.0`). Its `peerDependencies` are the ones on the registry: `three@^0.183.0` and `postprocessing@^6.35.0`.

| Check | Publish `34cb8522` / npm 3.0.0 | Pin `016e4e74` | Match |
|---|---|---|---|
| `protocol-version.json` blob | `2aea635c…` version **1**, close code **4001** | same blob | yes |
| npm `@voxelize/protocol@3.0.0` dist | inlines `version = 1`, `mismatchCloseCode = 4001` | same numbers | yes |
| `messages.proto` blob | `709b16dce8bf62048162ab285834d77d6d0dae27` (2835 bytes, 136 lines, 11 messages) | `a1b99e41bc8336cf171623941b4254201e74f106` (4573 bytes, 172 lines, 12 messages) | no |
| New message name since publish | — | `Voice` (existing messages also grew) | no |
| `@voxelize/core` peer `three` | `^0.183.0` (does not accept 0.187.0) | `^0.187.0` | no |
| Extra npm peer | `postprocessing@^6.35.0` | not a peer on this commit | no |

`main` is **462 commits** ahead of `34cb8522` and 0 behind. `protocol-version.json` was not bumped while `messages.proto` changed, so a client and server that both report protocol version 1 can still disagree on the wire.

D1 fallback applies: build the client from this SHA (submodule / `file:`), not from `npm:@voxelize/core@3.0.0`.

## Example client: how it runs, WASM, three

`pnpm demo` is `npm-run-all --parallel demo:ts demo:rs`.

- **Client:** `examples/client` script `demo` → `vite --clearScreen false --port 3000`. Resolved Vite **4.5.14** (range `^4.5.9`).
- **Server:** `cargo watch -w examples/server -w server -x "run --profile release-dev --example demo"`. Example `demo` is `examples/server/main.rs`. Profile `release-dev` inherits `release` (`opt-level = 3`) with incremental line tables. Listens on **0.0.0.0:4000**, join secret **`"test"`**.
- The client builds `BACKEND_SERVER` from `window.location` and, when the origin contains `localhost`, sets the port to **4000**. It then `network.connect(BACKEND_SERVER, { secret: "test" })`. Default world is the `world` query param, else localStorage `voxelize-world`, else `"terrain"`.
- The dev server does not serve the client. The page is Vite on port 3000; the game socket is the Rust process on port 4000.

### Example client Vite config (WASM)

`examples/client/vite.config.js` does **not** register `vite-plugin-wasm` or `vite-plugin-top-level-await`. The whole config is `optimizeDeps.force: true`, a `__VOXELIZE_VERSION__` → `"(dev)"` replace, and aliases:

- `@voxelize/core` → `packages/core/src/index.ts` (source, not the built dist)
- `@voxelize/core/styles.css` → `packages/core/src/styles.css`

WASM still loads. `wasm-pack build --target web` (wasm-pack **0.15.1**) emits `crates/wasm-mesher/pkg/voxelize_wasm_mesher.js`, which defaults to:

```js
module_or_path = new URL('voxelize_wasm_mesher_bg.wasm', import.meta.url);
```

then `fetch`. The mesh worker imports `@voxelize/wasm-mesher`. Vite 4 serves that graph without a WASM plugin. Probed through the running dev server (all HTTP 200):

- `/src/main.ts` transformed, imports `three/webgpu` and `three/tsl`
- mesh worker transformed, imports `crates/wasm-mesher/pkg/voxelize_wasm_mesher.js`
- `voxelize_wasm_mesher_bg.wasm` — **528101** bytes, `Content-Type: application/wasm`

### Where the WASM Vite plugins actually are

They are on the **library** build, `packages/core/vite.config.mjs`, which `pnpm build` uses for `@voxelize/core`. Resolved versions from `pnpm-lock.yaml`:

| Package | Specifier | Locked |
|---|---|---|
| `vite` (core package) | `^5.4.14` | **5.4.21** |
| `vite-plugin-wasm` | `3.5.0` | **3.5.0** |
| `vite-plugin-top-level-await` | `1.6.0` | **1.6.0** |

`wasm()` and `topLevelAwait()` are in `plugins` and again in `worker.plugins`. `externalizeDeps` keeps `@voxelize/wasm-mesher` inside the bundle. The production core build emitted `dist/assets/mesh-worker-*.js` (738.99 kB) and `dist/index.mjs`.

### Exact `three` version

| | |
|---|---|
| `@voxelize/core` peer | `three@^0.187.0` |
| `@voxelize/core` devDependency | specifier `^0.187.0`, locked **0.187.0** |
| `examples/client` dependency | specifier `^0.187.0`, locked **0.187.0** |
| `@types/three` (client and core) | locked **0.187.0** |

The example imports `three/webgpu` and `three/tsl` (Three r0.187 entry points). That peer range does not overlap npm 3.0.0’s `three@^0.183.0`.

## Smoke test

Toolchain installed only for this temp clone: pnpm 10.9.0, rustc 1.100.1, wasm32 target, wasm-pack 0.15.1, cargo-watch 8.5.3, libprotoc 29.3. Git `usr\bin` was put on `PATH` because package scripts call `rm` and `cp`. `PROTOC` pointed at protoc 29.3 because `build.rs` runs `prost_build` on `messages.proto`.

| Command | Result |
|---|---|
| `pnpm install --frozen-lockfile` | exit 0, 59.4s, 2848 packages |
| `pnpm build` (no `rm` on PATH) | exit 1. wasm-pack finished; `strip-pkg-gitignore` (`rm -f`) failed |
| `pnpm build` (Git `usr\bin` on PATH) | exit 0, ~43s. wasm-pack release wasm, then workspace packages through `@voxelize/core@3.0.0` |
| `pnpm demo` (no protoc) | Vite 4.5.14 ready on port 3000. `cargo run --profile release-dev --example demo` panicked in `build.rs`: protoc not found. Server did not listen |
| `pnpm demo` (protoc 29.3) | Vite ready again. `Finished release-dev in 52.60s`. `Running target\release-dev\examples\demo.exe` |

Server log after the successful demo:

- `World created: test (on-disk @ data\worlds\test)`
- `World created: terrain (in-memory)`
- `World created: flat (on-disk @ data\worlds\flat)`
- `Voxelize backend serving on http://0.0.0.0:4000`
- `Total of 2 worlds preloaded in 0.303s` / `Boot preload finished; server marked started`

`GET http://127.0.0.1:4000/health` (exact body):

```json
{"lastTickAgeMs":14,"ok":true,"preloadProgress":0.6666666865348816,"preloading":false,"ready":true,"started":true,"tickStallThresholdMs":5000,"worlds":[{"name":"flat","preloadProgress":1.0,"preloading":false},{"name":"test","preloadProgress":0.0,"preloading":false},{"name":"terrain","preloadProgress":1.0,"preloading":false}]}
```

`GET http://127.0.0.1:4000/info` returned JSON with `pid` and empty `connections`. `gitSha` was `"unknown"` (the crate did not stamp the SHA).

`GET http://localhost:3000/` → **200** `text/html` (title Voxelize Demo). Vite binds localhost in a way that answered `localhost` and not `127.0.0.1`.

Walking and placing a block in the WebGL canvas was not done. The client was checked by HTTP (HTML, transformed modules, WASM bytes), not in a browser.

The demo process was stopped after these probes.
