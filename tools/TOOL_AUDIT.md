# Auditoría de Tools — Acoplamiento a ArpaBox

Cada tool en `/tools/` debería ser **genérica**: una herramienta reutilizable para
cualquier proyecto Pine Script, no solo ArpaBox.  Este documento lista todo lo que
actualmente está hardcodeado o acoplado al proyecto.

> **Convención**:  ✗ = problema identificado,  cada entrada incluye archivo y líneas.

---

## 1. pine2py

Convierte Pine Script → Python.  Debería funcionar con cualquier `.pine`.

| # | Problema | Archivo | Detalle |
|---|----------|---------|---------|
| 1 | **Ruta de salida hardcodeada** | `cli.py` L32-39 | Si el input viene de `Scripts/Pines/`, redirige automáticamente a `Scripts/Python/`.  Asume la estructura de directorios de ArpaBox. |
| 2 | **Import hardcodeado en código generado** | `codegen.py` L50 | El `.py` generado siempre hace `from tools.pine2py.runtime import (...)`.  Solo funciona si el proyecto tiene el paquete `tools.pine2py` instalado. |

**Qué debería ser**: la ruta de salida y el import path deberían ser parámetros de CLI
(`--output`, `--runtime-import`), no asunciones internas.

---

## 2. pine2mq5

Convierte Pine Script → MQL5.  Debería generar un `.mq5` genérico.

| # | Problema | Archivo | Detalle |
|---|----------|---------|---------|
| 1 | **Ruta de salida hardcodeada** | `cli.py` L34-40 | Redirige `Scripts/Pines/` → `Scripts/MQL5/{Indicators,Experts}/`.  Misma asunción de estructura. |
| 2 | **Prefijo `AB_` en todas las funciones helper** | `codegen_mq5.py` L350-476 | Funciones generadas: `AB_IsSwingHigh()`, `AB_IsSwingLow()`, `AB_CreateBox()`, `AB_CreateLine()`, `AB_CreateLabel()`, `AB_ApplyAlpha()`, `AB_nz()`, `AB_DeleteObject()`.  El prefijo debería ser configurable. |
| 3 | **Branding ArpaBox en header** | `codegen_mq5.py` L175-177 | Genera `//| ArpaBox — https://github.com/xarpa` y `#property copyright "ArpaBox"` en cada `.mq5`.  Debería usar el nombre del indicador o un flag. |
| 4 | **Nombre de indicador por defecto** | `codegen_mq5.py` L36 | `self._indicator_name = "ArpaBox"`.  Si el parser no extrae nombre, cae a este default. |
| 5 | **Constantes de estado ArpaBox** | `codegen_mq5.py` L288-292 | Emite siempre `#define PHASE_NONE 0`, `PHASE_BUILDING`, `PHASE_CONFIRMED`, `DIR_UP`, `DIR_DOWN`.  Son conceptos de ArpaBox, no de todo indicador. |
| 6 | **Named objects con prefijo `AB_`** | `codegen_mq5.py` L1045-1110 | Objetos gráficos: `"AB_box_%d"`, `"AB_line_%d"`, `"AB_lbl_%d"`.  Colisión si dos indicadores usan el mismo prefijo. |
| 7 | **Cleanup hardcodeado a `AB_`** | `codegen_mq5.py` L544 | `ObjectsDeleteAll(0, "AB_")` en `OnDeinit`.  Si el prefijo cambia, los objetos viejos quedan. |

**Qué debería ser**: un flag `--prefix` (default: nombre del indicador abreviado),
`--author`, `--copyright`, y las constantes deberían venir del AST, no hardcodeadas.

---

## 3. pines2pine

Fusiona múltiples SubIndicadores `.pine` en uno solo.  **Es la tool con más acoplamiento.**

| # | Problema | Archivo | Detalle |
|---|----------|---------|---------|
| 1 | **Defaults en Manifest apuntan a ArpaBox** | `merger.py` L43-47 | `indicator_name = "Arpa Box Indicator v4"`, `shorttitle = "ArpaBox v4"`, `max_*_count = 500`.  Son valores de ArpaBox. |
| 2 | **Ruta del manifest hardcodeada** | `cli.py` L41 | `--manifest default="tools/pines2pine/manifest.json"`.  Debería no tener default o buscar en cwd. |
| 3 | **`manifest.json` contiene paths y config de ArpaBox** | `manifest.json` completo | Todos los engines, renames, shared constants, output path, extra_tail — todo es específico de ArpaBox. |
| 4 | **No se pueden elegir engines desde CLI** | `cli.py` | No hay flags `--input`, `--output`, `--include`, `--exclude`.  Toda la configuración viene del manifest. |
| 5 | **Agregar un nuevo SubIndicador requiere editar manifest.json** | — | Si creo `Scripts/Pines/SubIndicators/NuevoEngine.pine`, pines2pine lo ignora.  Debería poder descubrirlo automáticamente o añadirlo vía CLI. |
| 6 | **`extra_tail` con código MA500 hardcodeado** | `manifest.json` L17 | El bloque MA500 está incrustado en el manifest.  Debería ser un archivo aparte o un flag. |

**Qué debería ser**:
- CLI acepta `--input FILE [FILE ...]` para los `.pine` de entrada.
- CLI acepta `--output FILE` para el `.pine` de salida.
- Manifest es **opcional** para configuración avanzada (renames, shared symbols).
- Si no hay manifest, pines2pine auto-descubre engines en un directorio dado.
- Los defaults no asumen ArpaBox.

---

## 4. Problemas transversales

| # | Problema | Alcance | Detalle |
|---|----------|---------|---------|
| 1 | **Imports entre tools con path absoluto** | pine2mq5, pines2pine | `from tools.pine2py.lexer import ...`.  Funciona solo si se ejecuta desde la raíz del workspace con `tools/` en el PYTHONPATH. |
| 2 | **Sin variables de entorno** | todas | No soportan `PINE_OUTPUT_DIR`, `PINE_PREFIX`, etc.  No hay forma de configurar sin editar código. |
| 3 | **Sin archivo de configuración global** | todas | No hay `.pinerc`, `pine-tools.toml` o similar para defaults del proyecto.  Cada tool tiene sus propios defaults hardcodeados. |
| 4 | **Asumen ejecución desde raíz del workspace** | todas | Paths relativos como `Scripts/Pines/` solo funcionan si `cwd = arpabox/`. |

---

## Resumen

```
Tool        Severidad   Issues
──────────  ─────────   ──────
pine2py        Baja     2 (path redirect + import en codegen)
pine2mq5       Alta     7 (prefijo AB_, branding, constantes, paths)
pines2pine     Alta     6 (manifest hardcoded, sin CLI dinámica, defaults ArpaBox)
Transversal    Media    4 (imports, env vars, config global, cwd)
```

**Principio**: las tools son **herramientas genéricas**.
ArpaBox las **configura desde fuera** (CLI args, manifest, config file).
Nunca al revés.
