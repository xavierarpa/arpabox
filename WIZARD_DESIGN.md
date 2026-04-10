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
    🔧 Herramientas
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

### Preguntas abiertas — Operar

- [ ] ¿El bot demo debe correr en background (con status dashboard) o en foreground simple?
- [ ] ¿Necesitamos un "monitor" que muestre posiciones abiertas, P&L, etc. en tiempo real?
- [ ] ¿Operar debería pedir confirmación extra ("Vas a conectar con tu cuenta demo, ¿continuar?")?
- [ ] ¿Agent/LLM tendrá sus propios parámetros (modelo, temperatura) o se fija en config?

---

## 3. Herramientas

```
? Herramienta
  ❯ 🌲 Pine Tools
    📦 Deploy to MT5
    🧹 Limpiar logs
    🧹 Limpiar cachés
```

### 3.1 Pine Tools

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

### 3.2 Deploy to MT5

```
→ Copia archivos a la carpeta de MT5
→ Muestra qué archivos se copiaron
```

### 3.3 Limpiar logs / cachés

```
? ¿Qué limpiar?
  ❯ Etoro
    MetaTrader 5
    TradingView
    Todo

→ Ejecuta el script de limpieza correspondiente
→ Muestra cuántos archivos/carpetas se eliminaron
```

### Preguntas abiertas — Herramientas

- [ ] Para pine2py/pine2mq5: ¿el wizard debe auto-descubrir archivos `.pine` o pedir path manual?
- [ ] Para pines2pine: cuando resolvamos el desacoplamiento (TOOL_AUDIT.md), el wizard debería permitir elegir engines sin manifest — ¿lo planeamos ya o lo dejamos para después?
- [ ] ¿Deploy to MT5 debería auto-compilar después de copiar (si MetaEditor está disponible)?
- [ ] ¿Limpiar logs debe pedir confirmación siempre, o solo si hay más de N archivos?

---

## 4. Configuración

```
? ¿Qué configurar?
  ❯ 📝 Editar arpabox.toml
    📂 Ver rutas actuales
    🔍 Verificar dependencias
```

- **Editar**: abre `arpabox.toml` en el editor (`$EDITOR` o `code`)
- **Ver rutas**: muestra paths configurados (MT5 terminal, cache, logs, etc.)
- **Verificar**: chequea que Python, MT5, dependencias pip estén disponibles

### Preguntas abiertas — Configuración

- [ ] ¿El wizard debe tener un `arpabox init` que genere `arpabox.toml` con un wizard de setup inicial?
- [ ] ¿Incluimos health check de las APIs (Etoro login test, MT5 connection test)?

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

### Preguntas abiertas — Config

- [ ] ¿`arpabox.toml` vive en la raíz del workspace o en una carpeta `.arpabox/`?
- [ ] ¿Soportamos override por environment variables? Ej: `ARPABOX_CAPITAL=50000 arpabox`
- [ ] ¿Las credenciales (Etoro API key, etc.) van en `.env` aparte o en env vars del sistema?

---

## Estructura de archivos propuesta

```
arpabox/                     ← raíz del workspace
├── arpabox.toml             ← configuración del proyecto
├── pyproject.toml           ← entry_point: arpabox = "wizard:main"
├── wizard/                  ← paquete del wizard
│   ├── __init__.py
│   ├── __main__.py          ← python -m wizard
│   ├── cli.py               ← entry point, menú principal
│   ├── backtest.py          ← flujo backtest
│   ├── operate.py           ← flujo operar
│   ├── tools_menu.py        ← flujo herramientas
│   ├── config.py            ← carga arpabox.toml + env vars
│   └── ui.py                ← helpers questionary (banners, spinners)
└── ...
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
| Engine selection | Multi-select en backtest |

## Preguntas pendientes (resumen)

1. ~~Quick mode~~ → **Sí**, implementado como `arpabox backtest --quick`
2. ~~Resumen pre-ejecución~~ → **Sí**, tabla Rich + confirm
3. ¿Bot demo en foreground o background con dashboard?
4. ¿`arpabox init` para setup inicial?
5. ¿Health checks de APIs/conexiones?
6. ¿Override por env vars (`ARPABOX_CAPITAL=50000`)?
7. ¿Credenciales en `.env` o env vars del sistema?
8. ¿Auto-compilar MQL5 después de deploy?
