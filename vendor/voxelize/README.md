# Vendored Voxelize client (pinned)

SHA: 016e4e74a3d73f7bd5dc007010c2da963f083ea7
Source: https://github.com/voxelize/voxelize

Built artifacts from that commit (`pnpm build`), packaged for npm `file:` deps.
Do not use registry `@voxelize/core@3.0.0` — wire schema / `three` peer mismatch (see `docs/voxel/UPSTREAM_PIN.md`).

Workspace `workspace:*` deps rewritten to relative `file:` paths; `only-allow pnpm` preinstall hooks removed so Hub (npm) can install.
