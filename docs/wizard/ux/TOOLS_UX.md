# Tools — UX Simulation (Index)

Overview of the **Tools** menu in the wizard. Each tool has its own detailed UX document.

---

## Entry

```
? What do you want to do?
  > Tools
```

---

## Tools Main Menu

```
? Tool
  > Pine Tools        -- Merge, convert Pine scripts
    Deploy to MT5     -- Copy indicators/EAs to MT5
    Clean             -- Logs and caches
    <- Back
```

> Change vs current: "Clean logs" and "Clean caches" merged into a single "Clean" submenu.

---

## Tool Detail Pages

### Pine Tools

| Tool | Description | Detail |
|------|-------------|--------|
| **pines2pine** | Merge SubIndicators into a single `.pine` | [PINES2PINE_UX.md](tools/PINES2PINE_UX.md) |
| **pine2py** | Convert Pine Script → Python | [PINE2PY_UX.md](tools/PINE2PY_UX.md) |
| **pine2mq5** | Convert Pine Script → MQL5 | [PINE2MQ5_UX.md](tools/PINE2MQ5_UX.md) |
| **pine2ts** | Convert Pine Script → TypeScript (Angular) | [PINE2TS_UX.md](tools/PINE2TS_UX.md) |
| **pine2js** | Convert Pine Script → JavaScript (browser) | — |

### Other Tools

| Tool | Description | Detail |
|------|-------------|--------|
| **Deploy to MT5** | Copy `.mq5` files to MT5 terminal | [DEPLOY_MT5_UX.md](tools/DEPLOY_MT5_UX.md) |
| **Clean** | Delete logs, caches, operation data | [CLEAN_UX.md](tools/CLEAN_UX.md) |

---

## Tool Chain Flows

Tools can be chained automatically:

```
pines2pine merge
   │ "Convert to Python too?" (Y/n)
   └── pine2py convert
          │ "Convert to MQL5 too?" (y/N)
          └── pine2mq5 convert
          │      │ "Deploy to MT5 now?" (y/N)
          │      └── Deploy to MT5
          │ "Convert to TypeScript too?" (y/N)
          └── pine2ts convert
          │ "Convert to JavaScript too?" (y/N)
          └── pine2js convert
```

---

## Implementation Status

| Tool | Wizard | CLI | Notes |
|------|--------|-----|-------|
| pines2pine | OK | OK | Manifest coupled to ArpaBox |
| pine2py | OK (convert only) | OK (convert + run) | `run` not in wizard |
| pine2mq5 | OK | OK | Prefix/branding hardcoded |
| pine2ts | — | OK | New — frontend only |
| pine2js | — | OK | New — browser evaluation |
| Deploy to MT5 | OK | — | No auto-compile |
| Clean logs | OK | OK | Spanish text in scripts |
| Clean caches | OK | OK | No size reporting |

See [WIZARD_TODO.md](../WIZARD_TODO.md) and [scripts/tools/TODO.md](../../../../scripts/tools/TODO.md) for full backlog.
