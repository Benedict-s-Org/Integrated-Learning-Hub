# Agent notes — Integrated Learning Hub

## Git 一條龍收尾規範

Follow PersonalOS **Git 一條龍收尾規範**（`C:\AI\PersonalOS\.cursorrules` / `AGENTS.md`）.

- Without **Commit** / **交付** / **收尾** / **PUSH**: local edits only; no commit, push, PR, or merge.
- **Proceed** = implementation only, not ship permission.
- On close-out: one continuous flow — clean previews, docs/manifest, commit (Chinese summary), push, `gh pr create --fill`, `gh pr merge --merge --delete-branch`, `checkout main && pull`, then report 已全數合併進 main 並清理完畢.
- If the change affects the live site, complete deploy/update-web in that same pass (see `.cursor/rules/commit-push-updates-web.mdc`).

## Elephant-Goldfish Model (EGM)

Shared Cursor install. Do not edit the plugin tree by hand.

EGM artifact directory: .dev/docs
EGM_ROOT: C:\Users\bened\.cursor\plugins\local\egm

Upgrade: `git -C C:\AI\Tools\elephant-goldfish-model pull` then run `C:\AI\Tools\egm-sync.ps1`, then reload Cursor. How-to: `C:\AI\Tools\EGM_HOWTO.md`.
