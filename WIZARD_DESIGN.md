# ArpaBox CLI Wizard — Diseño

## Objetivo

Reemplazar `launch.json` + `tasks.json` con un único comando interactivo:

```
arpabox
```

Un wizard paso a paso con **questionary** que cubre todo el workflow del proyecto.

---

## Invocación

- **Entry point**: `arpabox` (registrado via `[project.scripts]` en `pyproject.toml`)
- **Fallback**: `python -m arpabox`
- **Config**: lee defaults de `arpabox.toml` en la raíz del workspace
- **Post-ejecución**: vuelve al menú principal (loop) hasta `Ctrl+C` o "Salir"

---

## Menú principal

```
╔══════════════════════════════════╗
║         A R P A B O X           ║
╚══════════════════════════════════╝

? ¿Qué quieres hacer?

  ❯ 📊 Backtest
    🤖 Operar
    � Reportes
    �🔧 Herramientas
    ⚙  Configuración
    ✕  Salir
```

---

## 1. Backtest

```
? Plataforma
  ❯ Etoro
    MetaTrader 5  [próximamente]
    TradingView   [próximamente]

? Engine(s) a testear  (multi-select)
  ❯ ☑ Box Engine
    ☑ Bubble Engine
    ☑ Structure Engine
    ☑ Pivot Engine
    ☐ All (todos)

? Periodo de velas
  ❯ 1m
    5m
    15m
    30m
    1H
    4H
    1D
    1W

? Número de velas   [default: 1000]
> 1000

? Capital inicial   [default: 10000]
> 10000

? Riesgo por trade  [default: 1%]
> 0.01

? Sesión horaria
  ❯ always      — sin filtro, opera 24/7
    strict      — Londres 09-10 + NY 15:30-16:30 UTC
    extended    — Londres 07-11 + NY 13:30-18 UTC

? ¿Usar caché de datos?  [S/n]

→ Ejecuta:  python -m tools bot backtest --engine box,bubble --period OneMinute ...
→ Al terminar: vuelve al menú principal
```

### Preguntas resueltas — Backtest

- [x] `--max-trades` solo en `arpabox.toml`, no preguntado en wizard
- [x] Quick mode: `arpabox backtest --quick` ejecuta con defaults del toml
- [x] Resumen pre-ejecución con confirmación antes de ejecutar
- [x] Output directo a stdout (wizard no captura ni reformatea)
- [x] Timeframes en notación TV (1m, 5m, 1H, 4H, 1D, 1W) → mapeados internamente a OneMinute, etc.

---

## 2. Operar

```
? Plataforma
  ❯ Etoro
    MetaTrader 5  [próximamente]

? Modo
  ❯ Bot demo
    Bot real       [próximamente]
    Agent analyze  [próximamente]
    Agent operate  [próximamente]

? Engine(s)  (multi-select, mismo que backtest)

? Sesión horaria  (mismo que backtest)

→ Ejecuta:  python -m tools bot demo --engine box ...
→ Loop: proceso en foreground, Ctrl+C para volver al menú
```

### Preguntas resueltas — Operar

- [x] Foreground simple. Ctrl+C para volver al menú
- [x] Engine multi-select igual que backtest
- [x] Confirmación extra: no por ahora, solo demo
- [x] Agent/LLM parámetros: se fijan en config cuando se implemente

---

## 3. Reportes

```
? ¿De qué plataforma?
  ❯ Etoro  (11 logs)
    TradingView  (3 logs)

? Elige un log:
  ❯ 2026-04-10_1650_OneMinute  34t  -6608  WR 9%
    2026-04-10_1649_OneMinute  25t  +1402  WR 32%
    2026-04-08_1645_OneMinute  12t  -800   WR 17%
    ← Volver

? Log: 2026-04-10_1650_OneMinute
  ❯ 📈 Abrir charts.html
    📄 Abrir REPORT.md
    📂 Abrir carpeta
    ← Volver
```

- Lista solo plataformas con logs existentes (con conteo)
- Logs ordenados por fecha, más recientes primero
- Etiqueta inline con trades, PnL, win rate (lee `summary.json`)
- Tras acción, vuelve a lista de logs (loop)
- `charts.html` → navegador, `REPORT.md` → navegador, carpeta → Explorer

---

## 4. Herramientas

```
? Herramienta
  ❯ 🌲 Pine Tools
    📦 Deploy to MT5
    🧹 Limpiar logs
    🧹 Limpiar cachés
```

### 4.1 Pine Tools

```
? ¿Qué hacer?
  ❯ pines2pine — Fusionar Pines seleccionados
    pine2py    — Convertir Pine → Python
    pine2mq5   — Convertir Pine → MQL5
```

#### pines2pine

```
? Acción
  ❯ merge — Fusionar
    scan  — Escanear símbolos

? Archivo manifest  [default: tools/pines2pine/manifest.json]
> (enter para default)

→ Ejecuta:  python -m tools.pines2pine merge
```

#### pine2py / pine2mq5

```
? Archivo .pine de entrada
  (file picker: lista .pine encontrados en Scripts/Pines/)
  ❯ ArpaBox_Indicator.pine
    ArpaBox_Strategy.pine

? Carpeta de salida  [default: auto]

→ Ejecuta:  python -m tools.pine2py convert Scripts/Pines/ArpaBox_Indicator.pine
```

### 4.2 Deploy to MT5

```
→ Copia archivos a la carpeta de MT5
→ Muestra qué archivos se copiaron
```

### 4.3 Limpiar logs / cachés

```
? ¿Qué limpiar?
  ❯ Etoro
    MetaTrader 5
    TradingView
    Todo

→ Ejecuta el script de limpieza correspondiente
→ Muestra cuántos archivos/carpetas se eliminaron
```

### Preguntas resueltas — Herramientas

- [x] pine2py/pine2mq5: auto-descubre `.pine` en `Scripts/Pines/` con file picker
- [x] pines2pine desacoplamiento: dejamos para después (TOOL_AUDIT.md)
- [x] Deploy to MT5: sin auto-compilar por ahora
- [x] Limpiar logs: pide confirmación siempre

---

## 5. Configuración

```
? ¿Qué configurar?
  ❯ 📝 Editar arpabox.toml
    📂 Ver rutas actuales
    🔍 Verificar dependencias
```

- **Editar**: abre `arpabox.toml` en el editor (`$EDITOR` o `code`)
- **Ver rutas**: muestra paths configurados (MT5 terminal, cache, logs, etc.)
- **Verificar**: chequea que Python, MT5, dependencias pip estén disponibles

### Preguntas resueltas — Configuración

- [x] No `arpabox init` por ahora — `arpabox.toml` se crea manualmente o se copia del template
- [x] Health checks: solo deps pip por ahora, API checks cuando haya conexión real

---

## arpabox.toml — Estructura propuesta

```toml
[general]
default_platform = "Etoro"

[backtest]
period = "OneMinute"
count = 1000
capital = 10000
risk_pct = 0.01
max_trades = 0
session = "always"
engines = ["box", "bubble", "structure", "pivot"]
use_cache = true

[etoro]
# Credenciales van en variables de entorno, NO aquí

[mt5]
terminal_path = "C:/Users/Xavier Arpa/AppData/Roaming/MetaQuotes/Terminal/D0E8209F77C8CF37AD8BF550E51FF075/MQL5"

[pine_tools]
pines_dir = "Scripts/Pines"
sub_indicators_dir = "Scripts/Pines/SubIndicators"
python_output_dir = "Scripts/Python"
mql5_output_dir = "Scripts/MQL5"
manifest = "tools/pines2pine/manifest.json"

[logs]
base_dir = "Logs"

[deploy]
mt5_indicators = "{mt5.terminal_path}/Indicators/ArpaBox"
mt5_experts = "{mt5.terminal_path}/Experts/ArpaBox"
```

### Preguntas resueltas — Config

- [x] `arpabox.toml` vive en raíz del workspace — también sirve como marker para root detection
- [x] No env var overrides por ahora — YAGNI
- [x] Credenciales via env vars del sistema (no `.env`, no en toml)

---

## Estructura de archivos (actual)

```
Platforms/core/arpabox/      ← paquete core (editable install)
├── __init__.py
├── __main__.py              ← python -m arpabox
└── wizard/                  ← subpaquete del wizard
    ├── __init__.py
    ├── __main__.py
    ├── cli.py               ← entry point, menú principal
    ├── backtest.py          ← flujo backtest
    ├── operate.py           ← flujo operar
    ├── logs_menu.py         ← explorador de reportes/logs
    ├── tools_menu.py        ← flujo herramientas
    ├── config.py            ← carga arpabox.toml + constantes
    └── ui.py                ← helpers Rich (banners, tablas)
arpabox.toml                 ← raíz del workspace, config + root marker
```

---

## Dependencias

```
questionary     — prompts interactivos (select, checkbox, confirm, text)
rich            — colores, tablas, spinners, banners
tomli           — leer arpabox.toml (stdlib en 3.11+: tomllib)
```

---

## Resumen de decisiones tomadas

| Decisión | Valor |
|----------|-------|
| Librería UI | questionary (wizard paso a paso) |
| Invocación | `arpabox` via entry_point en pyproject.toml |
| Config defaults | `arpabox.toml` en raíz |
| Post-ejecución | Vuelve al menú principal |
| Backtest plataformas | Etoro (MT5/TV como próximamente) |
| Operar | Bot demo (resto como próximamente) |
| Pine tools | Submenú con pine2py, pine2mq5, pines2pine |
| Engine selection | Multi-select en backtest y operar |
| Reportes | Browse por plataforma → log → abrir charts/report/carpeta |
| Root detection | Busca arpabox.toml subiendo desde cwd, luego desde `__file__` |
| Clean confirm | Siempre pide confirmación antes de limpiar |
| Credenciales | Env vars del sistema, nunca en toml |

## Preguntas pendientes (resumen)

1. ~~Quick mode~~ → **Sí**, `arpabox backtest --quick`
2. ~~Resumen pre-ejecución~~ → **Sí**, tabla Rich + confirm
3. ~~Bot demo foreground/background~~ → **Foreground**, Ctrl+C para volver
4. ~~`arpabox init`~~ → **No**, manual por ahora
5. ~~Health checks~~ → **Solo deps pip**, API checks futuro
6. ~~Override por env vars~~ → **No**, YAGNI
7. ~~Credenciales~~ → **Env vars del sistema**
8. ~~Auto-compilar MQL5~~ → **No**, manual

Todo resuelto. ✅
