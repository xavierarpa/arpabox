# ArpaBox Wizard — Estado y Pendientes

> Generado 2026-04-10 · `launch.json` + `tasks.json` eliminados

---

## Estado actual (~70% completado)

| Módulo | Estado | Notas |
|--------|--------|-------|
| Entry point (`cli.py`) | ✅ 100% | `arpabox` + `python -m arpabox`, loop, menú 6 opciones |
| Config (`config.py`) | ✅ 100% | Lee `arpabox.toml`, fallbacks, timeframe mapper |
| Backtest (`backtest.py`) | ✅ 100% | 8 preguntas, `--quick`, resumen Rich, validadores |
| Reportes (`logs_menu.py`) | ✅ 90% | Lista logs, lee summary.json, abre charts/report |
| UI helpers (`ui.py`) | ✅ 100% | banner, summary_table, success/error/info |
| Operar (`operate.py`) | ⏳ 40% | Solo bot demo funciona |
| Herramientas (`tools_menu.py`) | ⏳ 70% | Menús OK, tools desacopladas |

---

## Pendientes críticos (MVP)

### 1. Confirmación en clean logs/caches
- **Problema:** Ejecuta limpieza sin preguntar → riesgo pérdida datos
- **Fix:** `questionary.confirm(f"¿Eliminar {n} logs de {plataforma}?")` antes de ejecutar
- **Archivos:** `tools_menu.py` → clean_logs / clean_caches, `scripts/platforms/clean_logs.py`, `scripts/platforms/clean_caches.py`

### 2. Completar Operar o limpiar "[próximamente]"
- **Problema:** Menu muestra modos `real`, `agent analyze`, `agent operate` que no hacen nada
- **Opciones:**
  - A) Implementar bot real + agents (requiere código debajo)
  - B) Remover opciones muertas y dejar solo demo hasta estar listo
- **Archivos:** `operate.py`

### 3. Operar no pide engines
- **Problema:** Backtest pide multi-select de engines, pero operar no → siempre usa defaults
- **Fix:** Reusar la lógica de `backtest.py` para preguntar engines en operar
- **Archivos:** `operate.py`

---

## Pendientes importantes (usabilidad)

### 4. `arpabox init`
- Wizard que genere `arpabox.toml` desde cero con preguntas
- Si no existe toml, wizard funciona pero no avisa dónde configurar
- **Archivos:** nuevo `wizard/init.py` + registrar subcomando en `cli.py`

### 5. Override por environment variables
- `ARPABOX_CAPITAL=50000 arpabox` no funciona
- Parsear `ARPABOX_*` en `config.py → load_config()`
- Prioridad: env var > toml > default

### 6. Health check APIs
- Config solo verifica packages Python, no credenciales / conexiones reales
- Añadir: test login Etoro, test conexión MT5, ping yfinance
- **Archivos:** `cli.py → _config_menu` o nuevo `wizard/health.py`

### 7. Robustez logs viewer
- `webbrowser.open()` puede fallar en WSL/remoto
- Fallback: `subprocess.Popen(["code", path])` para REPORT.md
- Manejo de summary.json ausente/corrupto

---

## Pendientes tools (TOOL_AUDIT)

### 8. Desacoplar pine2py
- Ruta hardcodeada `scripts/pines/pine/ → scripts/pines/py/`
- Import fijo: `from tools.pine2py.runtime import ...`
- **Fix:** Aceptar `--output-dir` y `--import-prefix` como args CLI

### 9. Desacoplar pine2mq5
- Prefijo `AB_` no configurable (`AB_IsSwingHigh`, `AB_CreateBox`, etc.)
- Branding "ArpaBox" en header generado
- Constantes fijas: `PHASE_BUILDING`, `DIR_UP`
- Named objects: `"AB_box_%d"` → colisión multi-indicador
- **Fix:** `--prefix`, `--header`, `--constants-file` en CLI

### 10. Desacoplar pines2pine
- `manifest.json` totalmente acoplado a ArpaBox
- Default: `indicator_name = "Arpa Box Indicator v4"`
- `extra_tail` con MA500 hardcodeado
- Sin auto-descubrimiento de SubIndicadores
- **Fix:** CLI dinámica para elegir engines sin manifest, o auto-scan de `subindicators/`

---

## Nice-to-have

### 11. Deploy MT5 auto-compile
- Actualmente solo copia, no compila
- Si MetaEditor disponible → `metaeditor64.exe /compile:{file}`
- Detectar: `Test-Path "$terminal_path\..\metaeditor64.exe"`

### 12. Quick modes para otros flujos
- `arpabox operate --quick` → bot demo con defaults
- `arpabox tools deploy` → deploy directo sin menú

### 13. Dashboard bot demo
- Pregunta abierta: ¿Bot demo en foreground simple o con dashboard Rich?
- Dashboard: posiciones abiertas, P&L live, señales recientes

### 14. Credenciales
- ¿`.env` aparte? ¿env vars del sistema? ¿keyring?
- Etoro API key, MT5 login/password/server
- Nunca en `arpabox.toml`

---

## Decisiones pendientes (del WIZARD_DESIGN.md)

| # | Pregunta | Estado |
|---|----------|--------|
| 3 | ¿Bot demo foreground o background con dashboard? | Sin decidir |
| 4 | ¿`arpabox init` para setup inicial? | Sin decidir |
| 5 | ¿Health checks de APIs/conexiones? | Sin decidir |
| 6 | ¿Override por env vars? | Sin decidir |
| 7 | ¿Credenciales en `.env` o env vars? | Sin decidir |
| 8 | ¿Auto-compilar MQL5 post-deploy? | Sin decidir |

---

## Orden sugerido de trabajo

```
1. Confirmación clean  ← 15 min, alta seguridad
2. Limpiar "[próximamente]" en Operar  ← decidir A o B
3. Engines en Operar  ← reusar backtest logic
4. arpabox init  ← nuevo archivo, ~1h
5. Desacoplar tools  ← mayor esfuerzo, tocar 3 CLIs
```
