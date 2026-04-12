# Tools — Independence Plan

The 3 tools (`pine2mq5`, `pine2py`, `pines2pine`) must be **100% independent** from the ArpaBox workspace. They can only depend on `pine_lib` as a shared parsing library. None should assume project-relative paths, ArpaBox file names, or workspace business logic.

> **Status (2026-04-12): ✅ Phases 1–4 COMPLETE. Phase 5 pending (optional).**

---

## Detected Issues

### 1. ✅ `pines2pine/manifest.json` — hardcoded to ArpaBox
- ~~The manifest was **inside the package** with ArpaBox-specific data~~
- **Fixed**: Manifest removed from `tools/pines2pine/`. Tool now accepts manifest as required CLI argument.

### 2. ✅ `from tools.*` imports — coupled to workspace layout
- ~~All imports used the `tools.` prefix~~
- **Fixed**: All imports now use `from pine_lib.*` directly. `pyproject.toml` defines packages correctly via `[tool.setuptools.packages.find]`.

### 3. ✅ `pine2mq5/cli.py` — hardcoded output path
- ~~Output logic redirected `scripts/pines/pine/` → `scripts/pines/mq5/`~~
- **Fixed**: Output defaults to same directory as input. No redirect logic.

### 4. ✅ `pine2py/cli.py` — hardcoded output path
- ~~Same redirect logic to `scripts/pines/py/`~~
- **Fixed**: Output defaults to same directory as input. No redirect logic.

### 5. ✅ `pine2py/codegen.py` — generates `from tools.pine2py.runtime`
- ~~Generated `.py` files only worked inside ArpaBox workspace~~
- **Fixed**: Generated code now uses `from pine2py.runtime import (...)`.

### 6. ✅ `pines2pine/cli.py` — hardcoded default manifest path
- ~~Default was `"scripts/tools/pines2pine/manifest.json"`~~
- **Fixed**: No default path. Manifest is always passed as required argument (or `.pine` files directly).

### 7. ✅ `__main__.py` — docstrings with `python -m tools.*`
- ~~All 3 used `python -m tools.*`~~
- **Fixed**: Now `python -m pines2pine`, `python -m pine2mq5`, `python -m pine2py`.

---

## Action Plan

### Phase 1 — Move manifest out of the tool ✅
- [x] Move `scripts/tools/pines2pine/manifest.json` → out of tool package
- [x] Make the manifest path a required argument in `pines2pine` CLI (no default)
- [x] Update `pines2pine/cli.py` to not assume any default path

### Phase 2 — Fix imports to `pine_lib` ✅
- [x] Change all `from tools.pine_lib.*` to `from pine_lib.*`
- [x] `pyproject.toml` defines `pine_lib`, `pine2py`, `pine2mq5`, `pines2pine` as sibling packages

### Phase 3 — Remove hardcoded ArpaBox paths ✅
- [x] `pine2mq5/cli.py`: output defaults next to input file
- [x] `pine2py/cli.py`: output defaults next to input file
- [x] `pine2py/codegen.py`: generates `from pine2py.runtime` (no `tools.` prefix)

### Phase 4 — Clean docstrings and __main__ ✅
- [x] All `__main__.py` use `python -m pine2mq5` / `pine2py` / `pines2pine`
- [x] CLI docstrings updated (no `python -m tools.*`)

### Phase 5 — ArpaBox wrappers (optional) ⬚
- [ ] Create wrapper scripts in ArpaBox that invoke the tools with project paths
- [ ] E.g.: a script that calls `pines2pine merge --manifest scripts/pines/pine/manifest.json`
- [ ] Document usage from ArpaBox vs standalone usage
