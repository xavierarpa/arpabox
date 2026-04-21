---
name: workspace-privacy-local-data
description: Keep personal machine data, secrets, and runtime state out of shared repository files.
applyTo: '**'
---

# Workspace Privacy And Local Data

## Rules

1. Keep shared defaults in `arpabox.toml` only. Put per-user overrides in `arpabox.local.toml` and keep that file git-ignored.
2. Keep secrets only in `arpabox.credentials.toml` or another git-ignored local mechanism. Never place passwords, tokens, API keys, auth headers, or bridge secrets in tracked files.
3. Never commit real user names, home-directory paths, AppData paths, machine-specific labels, or local backup snapshots. Replace them with placeholders such as `C:/Users/<username>/...`, `<workspace-root>`, and `Demo MT5 Account`.
4. Keep runtime state and machine-local artifacts out of the repository. This includes `.mt5-portables/`, `.config-backups/`, `node_modules/`, caches, temp folders, and generated local snapshots unless the repo explicitly treats them as source.
5. When you edit docs, examples, screenshots metadata, or config snippets, sanitize personal values on sight. Do not leave another contributor's workstation data behind in tracked content.
6. Before introducing a new local artifact folder or config file, add the corresponding rule to the root `.gitignore`.
7. Prefer additive local overrides over changing shared defaults to match one machine. Shared files must stay portable across Xavier, Pepe, Juan, and any other contributor.