---
name: 'Pine Script ArpaBox'
description: 'Pine Script conventions and read-only guard for ArpaBox TradingView indicators'
applyTo: '**/*.pine'
---

# Pine Script — ArpaBox Conventions

## Read-Only Guard

**DO NOT edit, create, or delete any `.pine` file unless the user EXPLICITLY asks you to modify it.**

This includes:
- `scripts/pines/pine/**/*.pine`
- `scripts/pines/pine/subindicators/*.pine`
- `scripts/pines/pine/substrategies/*.pine`
- Any other `.pine` file in the workspace

### What counts as explicit permission

The user must clearly state they want you to **edit/fix/change/update/create** a `.pine` file. Examples:
- "Fix BoxEngine.pine"
- "Edit the Pine indicator"
- "Change the colors in ArpaBox_Indicator.pine"
- "Update the Pine Script"

### What does NOT count as permission

- Asking you to **analyze**, **review**, or **explain** a `.pine` file → READ ONLY
- Asking you to fix a Python/MQL5 issue that happens to reference Pine → DO NOT touch `.pine`
- Asking a general question about the strategy → DO NOT touch `.pine`
- Fixing the `pines2pine` merger tool → DO NOT touch the `.pine` outputs

### If in doubt

**Ask the user** before editing any `.pine` file. One sentence: "Do you want me to edit the .pine file directly?"

## Format
- Use `// ─── SECTION ───` as visual separator between sections
- `input` variables grouped at the top of the script
- Comments in English for business logic

## Structure
- Pine Script v5+ (`//@version=5`)
- One `indicator()` or `strategy()` per file
- Extract logic into functions when exceeding 20 lines

## Colors and Visualization
- BUILDING boxes in semi-transparent gray
- CONFIRMED boxes in blue
- BROKEN boxes in red/green depending on direction
- Fibonacci levels with dotted lines and labels
- MA500 as thick orange line

## State Variables
- Box states follow the same state machine as the Python core
- Swing detection with `ta.pivothigh()` / `ta.pivotlow()`
- Use `var` for variables persistent across bars
