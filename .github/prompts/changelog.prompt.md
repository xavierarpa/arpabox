---
description: 'Generate or update CHANGELOG.md entries based on recent changes'
mode: 'agent'
tools: ['read_file', 'replace_string_in_file', 'run_in_terminal', 'grep_search', 'semantic_search']
---

# Generate Changelog

Analyze recent repository changes and generate entries for `CHANGELOG.md`.

## Instructions

1. Run `git diff --stat HEAD~{{ commits_back | default: 5 }}` to see recently modified files
2. Run `git log --oneline -{{ commits_back | default: 5 }}` to see commit messages
3. For each relevant commit, run `git diff <hash>~1 <hash> --stat` to understand the scope
4. If commit messages are not descriptive, analyze actual diffs with `git diff <hash>~1 <hash>` on key files
5. Classify each change into: **Added**, **Changed**, **Fixed**, **Removed**
6. Read the current `CHANGELOG.md`
7. Insert new entries under `## [Unreleased]` in the correct category
8. Do not duplicate entries that already exist

## Output Format

Each entry must be:
- A single line with a dash, in English
- Start with a verb (Added/Fixed/Refactored/Removed...)
- Include affected module or file in backticks
- Concise and technical

## Variables

- `commits_back`: Number of commits back to analyze (default: 5)
