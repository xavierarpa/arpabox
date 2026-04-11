---
name: 'Changelog Auto-Update'
description: 'Keep CHANGELOG.md updated with every code change'
applyTo: '**'
---

# Changelog — Auto-Update Rule

## When to Update

Every time you modify, create, or delete code files in the workspace, you **must** add an entry in `CHANGELOG.md` under the `## [Unreleased]` section.

## Format

Follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/):

```markdown
## [Unreleased]

### Added
- Brief description of what was added

### Changed
- Brief description of what changed

### Fixed
- Brief description of what was fixed

### Removed
- Brief description of what was removed
```

## Rules

1. **One line per logical change** — do not group multiple changes into one line
2. **Start with a past participle or infinitive verb**: "Added...", "Fixed...", "Refactored..."
3. **Include context**: affected file/module in backticks when relevant
4. **Categorize correctly**:
   - `Added` — new functionality, new files, new endpoints
   - `Changed` — changes to existing functionality, refactors, dependency updates
   - `Fixed` — bug fixes
   - `Removed` — removed functionality, dead code, deleted files
5. **Do not log**: cosmetic changes (whitespace, formatting), log file changes, cache changes
6. **Language**: English, concise, technical
7. **Do not touch previous version sections** (those with `## [x.y.z]`)

## Example

If you add a new signal engine in `scripts/core/arpabox/strategy/signals.py` and fix a bug in `scripts/platforms/etoro/execution.py`:

```markdown
## [Unreleased]

### Added
- New Signal C engine in `strategy/signals.py` — entry by RSI divergence

### Fixed
- Fixed SL calculation in `etoro/execution.py` that didn't respect box extreme
```

## Release

When releasing, move `[Unreleased]` to `## [x.y.z] - YYYY-MM-DD` and create a new empty `[Unreleased]` block.
