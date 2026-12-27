# Agent notes — Integrated Learning Hub

## Antigravity Git Development & Safety Rules

These rules supersede any legacy auto-push/auto-merge workflow for this repository.

- **Feature branch required**: Every new feature and standalone fix must use a dedicated feature branch (based on `origin/main` with `--no-track`). Never develop directly on `main`.
- **Parallel worktrees**: When working on multiple features in parallel, use a separate linked `git worktree` per branch so changes never mix.
- **Check Git status first**: Before editing or committing, run `git status --short --branch` and confirm you are on the intended branch and worktree.
- **Stage only relevant files**: Commit only files belonging to the current task. Never use `git add .` or `git add -A` when unrelated changes exist.
- **Local commits**: Local commits within the approved development scope may be performed automatically after relevant checks pass.
- **One Approval Per Release**: A single explicit user approval for a named release (specifying the exact feature/branch/commit scope) covers the entire release pipeline for that version:
  1. `git push` of the approved branch
  2. PR creation & merge to `main`
  3. Any required Supabase migration (applied **before** frontend code that depends on it)
  4. Cloud Build & Cloud Run (`learning-hub`) deployment
  5. Post-deployment verification
- **Stop & re-approve**: If the release scope changes, any test or build fails, or a material risk is discovered during the release, **stop immediately** and request fresh approval before continuing.
- **Protect existing work**: Never delete, `git reset`, `git restore`, `git clean`, or overwrite uncommitted or untracked changes without explicit user approval.
- **Database ordering**: If a feature includes a Supabase migration, apply the migration to production **before** deploying frontend code that calls it.
- **Close-out report**: After finishing a task, clearly report:
  1. Branch name & commit hash(es)
  2. Test / build verification status
  3. Deployment / migration status (always state whether push, migration, or deploy occurred)

> Note: Legacy files `.cursorrules`, `.cursor/rules/commit-push-updates-web.mdc`, and `.agent/workflows/deploy.md` still describe older one-shot push/merge/deploy flows. When working under Antigravity, follow this `AGENTS.md` section instead.

## Elephant-Goldfish Model (EGM)

Shared Cursor install. Do not edit the plugin tree by hand.

EGM artifact directory: .dev/docs
EGM_ROOT: C:\Users\bened\.cursor\plugins\local\egm

Upgrade: `git -C C:\AI\Tools\elephant-goldfish-model pull` then run `C:\AI\Tools\egm-sync.ps1`, then reload Cursor. How-to: `C:\AI\Tools\EGM_HOWTO.md`.
