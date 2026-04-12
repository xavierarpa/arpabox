---
name: 'Pine Script Read-Only Guard'
description: 'Prevents editing .pine files without explicit user permission'
applyTo: '**/*.pine'
---

# Pine Script — READ-ONLY by Default

## Rule

**DO NOT edit, create, or delete any `.pine` file unless the user EXPLICITLY asks you to modify it.**

This includes:
- `scripts/pines/pine/**/*.pine`
- `scripts/pines/pine/subindicators/*.pine`
- `scripts/pines/pine/substrategies/*.pine`
- Any other `.pine` file in the workspace

## What counts as explicit permission

The user must clearly state they want you to **edit/fix/change/update/create** a `.pine` file. Examples:
- "Fix BoxEngine.pine"
- "Edit the Pine indicator"
- "Change the colors in ArpaBox_Indicator.pine"
- "Update the Pine Script"

## What does NOT count as permission

- Asking you to **analyze**, **review**, or **explain** a `.pine` file → READ ONLY
- Asking you to fix a Python/MQL5 issue that happens to reference Pine → DO NOT touch `.pine`
- Asking a general question about the strategy → DO NOT touch `.pine`
- Fixing the `pines2pine` merger tool → DO NOT touch the `.pine` outputs

## If in doubt

**Ask the user** before editing any `.pine` file. One sentence: "¿Quieres que edite el .pine directamente?"
