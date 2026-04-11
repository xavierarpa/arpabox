---
name: 'Pine Script ArpaBox'
description: 'Pine Script conventions for ArpaBox TradingView indicators'
applyTo: '**/*.pine'
---

# Pine Script — ArpaBox Conventions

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
