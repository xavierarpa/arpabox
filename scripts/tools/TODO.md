# Tools — Plan de Independencia

Las 3 herramientas (`pine2mq5`, `pine2py`, `pines2pine`) deben ser **100% independientes** del workspace ArpaBox. Solo pueden depender de `pine_lib` como librería compartida de parsing. Ninguna debe asumir rutas relativas al proyecto, nombres de archivos ArpaBox, ni lógica de negocio del workspace.

---

## Problemas Detectados

### 1. `pines2pine/manifest.json` — hardcodeado a ArpaBox
- El manifest está **dentro del paquete** con datos específicos de ArpaBox:
  - `"output": "scripts/pines/pine/ArpaBox_Indicator.pine"` — ruta relativa al workspace
  - `"indicator_name": "Arpa Box Indicator v4"`, `"shorttitle": "ArpaBox v4"`
  - Motores referenciados por ruta workspace: `"scripts/pines/pine/subindicators/BoxEngine.pine"`
  - Renames, constantes compartidas, `extra_tail` — todo específico de ArpaBox
- **Solución**: Mover `manifest.json` fuera de `tools/` → a la raíz del workspace (o `scripts/pines/pine/`). La tool solo recibe la ruta del manifest como argumento.

### 2. Imports `from tools.*` — acoplados al layout del workspace
Todos los imports usan el prefijo `tools.` que asume que se ejecutan desde la raíz de ArpaBox:
- `from tools.pine_lib import ast_nodes as ast` (merger.py, codegen_mq5.py, codegen.py)
- `from tools.pine_lib.lexer import tokenize` (cli.py de pine2mq5, pine2py, pines2pine)
- `from tools.pine_lib.parser import parse` (idem)
- `from tools.pine_lib.settings import extract_settings` (idem)
- `from tools.pine2py.runtime import (...)` (codegen.py genera esto en el código de salida, output_test.py)
- **Solución**: Cambiar a imports relativos o usar `pine_lib` como paquete independiente con su propio `pyproject.toml`.

### 3. `pine2mq5/cli.py` — ruta de salida hardcodeada
- Lógica de salida asume estructura `scripts/pines/pine/` → redirige a `scripts/pines/mq5/{target}`:
  ```python
  if part == "scripts" and parts[i + 1] == "pines":
      out_dir = Path(*parts[:i + 1]) / "pines" / "mq5" / target
  ```
- **Solución**: Eliminar la lógica de redirección. El default debe ser escribir junto al input o requerir `-o`. Si ArpaBox quiere la redirección, que lo maneje un wrapper externo.

### 4. `pine2py/cli.py` — ruta de salida hardcodeada
- Misma lógica: asume `scripts/pines/pine/` → redirige a `scripts/pines/py/`:
  ```python
  if part == "scripts" and parts[i + 1] == "pines":
      out_dir = Path(*parts[:i + 1]) / "pines" / "py"
  ```
- **Solución**: Igual que pine2mq5 — eliminar redirección, default junto al input.

### 5. `pine2py/codegen.py` — genera código con `from tools.pine2py.runtime`
- El código Python generado por el codegen incluye:
  ```python
  "from tools.pine2py.runtime import (...)"
  ```
- Esto hace que el `.py` generado **solo funcione** dentro del workspace ArpaBox.
- **Solución**: Cambiar a `from pine2py.runtime import (...)` o hacer configurable el import path.

### 6. `pines2pine/cli.py` — default manifest path hardcodeado
- `manifest_path` default es `"scripts/tools/pines2pine/manifest.json"` — ruta relativa al workspace.
- **Solución**: No tener default. El manifest se pasa siempre como argumento obligatorio (o se busca en cwd).

### 7. `__main__.py` — docstrings con `python -m tools.*`
- Los 3 `__main__.py` usan `python -m tools.pines2pine`, `tools.pine2mq5`, `tools.pine2py`.
- **Solución**: Cambiar a `python -m pines2pine`, `python -m pine2mq5`, `python -m pine2py`.

---

## Plan de Acción

### Fase 1 — Mover manifest fuera de la tool
- [ ] Mover `scripts/tools/pines2pine/manifest.json` → `scripts/pines/pine/manifest.json` (o raíz)
- [ ] Hacer el path de manifest argumento obligatorio en `pines2pine` CLI (sin default)
- [ ] Actualizar `pines2pine/cli.py` para no asumir ninguna ruta por defecto

### Fase 2 — Corregir imports a `pine_lib`
- [ ] Cambiar todos los `from tools.pine_lib.*` a imports relativos (`from pine_lib.*`)
- [ ] Añadir `pyproject.toml` a `Scripts/tools/` para que `pine_lib`, `pine2py`, `pine2mq5`, `pines2pine` sean paquetes hermanos resolvibles
- [ ] O alternativamente, hacer `pine_lib` un paquete instalable y los 3 tools dependan de él

### Fase 3 — Eliminar rutas hardcodeadas de ArpaBox
- [ ] `pine2mq5/cli.py`: eliminar lógica `scripts/pines/pine → scripts/pines/mq5`, default output junto al input
- [ ] `pine2py/cli.py`: eliminar lógica `scripts/pines/pine → scripts/pines/py`, default output junto al input
- [ ] `pine2py/codegen.py`: cambiar el import generado de `from tools.pine2py.runtime` a `from pine2py.runtime`

### Fase 4 — Limpiar docstrings y __main__
- [ ] Actualizar `__main__.py` de los 3 paquetes para usar `python -m pine2mq5` etc.
- [ ] Actualizar docstrings del CLI (no `python -m tools.*`)

### Fase 5 — Wrappers en ArpaBox (opcional)
- [ ] Crear scripts wrapper en ArpaBox que invoquen las tools con las rutas del proyecto
- [ ] Ej: un script que llame `pines2pine merge --manifest scripts/pines/pine/manifest.json`
- [ ] Documentar el uso desde ArpaBox vs uso standalone
