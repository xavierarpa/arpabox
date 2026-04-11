# ArpaBox — Estado del Proyecto

> Auditoría completa generada el 2025-07-10.
> Cubre **119 archivos `.py`** en `scripts/tools/`, `scripts/platforms/`, y `scripts/pines/py/`.

---

## Resumen Ejecutivo

| Métrica | Valor |
|---------|-------|
| Archivos auditados | 119 |
| Problemas críticos | 6 |
| Warnings | ~23 |
| Archivos limpios | ~71 |
| Estado general | 🟡 Funcional con reparaciones pendientes |

---

## Arquitectura Actual

```
arpabox/
├── scripts/
│   ├── tools/                      # Toolchain Pine Script
│   │   ├── pine_lib/               # Shared: lexer, parser, AST, settings
│   │   ├── pine2py/                # Pine → Python converter + runtime
│   │   ├── pine2mq5/               # Pine → MQL5 converter (parcial)
│   │   └── pines2pine/             # Merger de sub-indicadores → .pine
│   ├── platforms/
│   │   ├── etoro/tools/            # Cliente REST async (httpx)
│   │   ├── metatrader5/tools/      # Cliente nativo MT5 (síncrono)
│   │   └── tradingview/tools/      # Análisis via yfinance (sin ejecución)
│   ├── core/arpabox/               # Núcleo compartido (strategy, execution, backtest, wizard)
│   └── pines/
│       ├── pine/                   # Indicadores/estrategias Pine Script v5
│       ├── mq5/                    # Expert Advisors e indicadores MQL5
│       └── py/                     # Auto-generados por pine2py
└── logs/                           # JSONL estructurados por plataforma/entorno
```

**Flujo de dependencias** (post-refactoring):
```
pine_lib ← pine2py
pine_lib ← pine2mq5
pine_lib ← pines2pine
(cada tool depende solo de pine_lib, nunca entre ellas)
```

---

## 🔴 Problemas Críticos

### 1. Etoro: `env` param faltante en execution managers

**Archivos**: `scripts/platforms/etoro/tools/execution/order_manager.py`, `position_manager.py`

`EtoroClient` requiere `env: str` como primer parámetro posicional en todos sus métodos (`open_order_by_units`, `place_limit_order`, `close_position`), pero los managers **nunca lo pasan**. Esto causa `TypeError` en runtime.

```python
# etoro_client.py — firma real
async def open_order_by_units(self, env: str, instrument_id: int, ...) -> dict:

# order_manager.py — llamada actual (FALTA env)
result = await self.client.open_order_by_units(
    instrument_id=instrument_id, ...
)
```

**Impacto**: Trading real en Etoro 100% roto.
**Fix**: Pasar `self.env` (o similar) como primer argumento en todas las llamadas.

---

### 2. Etoro: `_modify_sl()` es un stub vacío

**Archivo**: `scripts/platforms/etoro/tools/execution/position_manager.py`

```python
async def _modify_sl(self, position_id, new_sl):
    pass  # NO IMPLEMENTADO
```

**Impacto**: Trailing stop y ajuste de SL imposibles en Etoro.
**Fix**: Implementar llamada a endpoint REST de modificación de posición.

---

### 3. Etoro: `_close()` también falta `env`

**Archivo**: `scripts/platforms/etoro/tools/execution/position_manager.py`

La llamada a `close_position` no pasa `env`, mismo problema que order_manager.

---

### 4. `pine2mq5` parcialmente implementado

**Archivo**: `scripts/tools/pine2mq5/codegen_mq5.py`

El generador MQL5 tiene TODOs pendientes (ej: línea 745 `// TODO: tuple unpack`) y secciones incompletas. No está listo para producción.

**Impacto**: No se pueden generar EAs MQL5 fiables desde Pine Script.
**Fix**: Completar implementación o marcar como experimental.

---

### 5. `print()` masivo en lugar de logging estructurado

**Archivos afectados** (violación directa de convención `copilot-instructions.md`):

| Archivo | Ocurrencias aprox. |
|---------|-------------------|
| `scripts/core/arpabox/agent.py` | 12+ |
| `scripts/core/arpabox/llm_bridge.py` | 10+ |
| `scripts/platforms/tradingview/tools/main.py` | 70+ |
| `scripts/tools/pines2pine/cli.py` | 8 |
| `scripts/tools/clean_caches.py` | 4 |
| `scripts/tools/clean_logs.py` | 4 |

La convención dice: *"nunca usar `print()`, siempre el logger de `logging_arpa/`"*.

**Impacto**: Pérdida de trazabilidad en producción.
**Fix**: Migrar a `StructuredLogger` con categorías apropiadas.

---

### 6. `pine2mq5/__init__.py` docstring desactualizado

**Archivo**: `scripts/tools/pine2mq5/__init__.py`

Docstring dice `tools.lib` pero debería ser `tools.pine_lib` (post-refactoring).

**Fix**: Cambiar una línea.

---

## ⚠️ Warnings

### Código duplicado: `_unwrap()` en dos archivos

`scripts/core/arpabox/agent.py` y `scripts/core/arpabox/analysis.py` tienen funciones `_unwrap()` idénticas. Debería extraerse a un módulo compartido.

### `_pine_engine_cache` no es thread-safe

`scripts/core/arpabox/analysis.py` usa un dict global `_pine_engine_cache` sin locks. En contextos concurrentes podría corromperse.

### `output_test.py` posiblemente código muerto

`scripts/tools/pine2py/output_test.py` es auto-generado como test de salida. No se referencia desde ninguna parte.

### `except` con `pass` silencioso

`scripts/core/arpabox/execution/base.py` tiene 4 bloques `except: pass` que tragan errores sin loggear. Debería al menos registrar un warning.

### Async inconsistente entre plataformas

- **Etoro**: Completamente async (httpx)
- **MT5**: Síncrono con `asyncio.to_thread()` wrapper
- **TradingView**: Solo análisis (yfinance síncrono)

No es necesariamente un bug, pero complica el agente unificado.

### Templates HTML inline

`tools/pine2py/pine_viewer.py` tiene ~600+ líneas de HTML/JS/CSS inline. Considerar externalizar a templates.

---

## Inventario por Directorio

### `scripts/tools/pine_lib/` — Parser compartido

| Archivo | Líneas | Estado |
|---------|--------|--------|
| `__init__.py` | 10 | ✅ Limpio |
| `ast_nodes.py` | 180 | ✅ Limpio |
| `lexer.py` | 320 | ✅ Limpio |
| `parser.py` | 590 | ✅ Limpio |
| `settings.py` | 220 | ✅ Limpio |

**Veredicto**: Módulo sólido, bien tipado.

---

### `scripts/tools/pine2py/` — Pine → Python

| Archivo | Líneas | Estado |
|---------|--------|--------|
| `__init__.py` | 5 | ✅ |
| `__main__.py` | 4 | ✅ |
| `cli.py` | 120 | ✅ |
| `codegen.py` | 520 | ✅ |
| `runtime.py` | 1100 | ⚠️ Faltan funciones built-in de Pine (parcial) |
| `pine_engine.py` | 180 | ✅ |
| `pine_viewer.py` | 600+ | ⚠️ HTML inline grande |
| `output_test.py` | 90 | ⚠️ Posible código muerto |

**Veredicto**: Funcional para el subset de Pine Script que usa ArpaBox. Runtime es parcial (no cubre 100% de Pine built-ins).

---

### `scripts/tools/pine2mq5/` — Pine → MQL5

| Archivo | Líneas | Estado |
|---------|--------|--------|
| `__init__.py` | 8 | 🔴 Docstring desactualizado |
| `__main__.py` | 4 | ✅ |
| `cli.py` | 75 | ✅ |
| `codegen_mq5.py` | 900+ | 🔴 Implementación parcial |

**Veredicto**: No listo para producción.

---

### `scripts/tools/pines2pine/` — Merger

| Archivo | Líneas | Estado |
|---------|--------|--------|
| `__init__.py` | 2 | ✅ |
| `__main__.py` | 4 | ✅ |
| `cli.py` | 130 | ⚠️ Usa print() |
| `merger.py` | 800+ | ✅ Bien tipado |

**Veredicto**: Funcional. Solo necesita migrar prints a logger.

---

### `scripts/core/arpabox/` — Núcleo

| Subdirectorio | Archivos | Estado General |
|---------------|----------|----------------|
| `strategy/` | 5+ | ✅ Sólido (tipos, enums, signals, trend, risk, session_filter) |
| `execution/` | 3 | ✅ ABCs bien diseñadas (base.py, portfolio_tracker.py) |
| `backtest/` | 4+ | ✅ Funcional (runner, visualize, candle_cache, report) |
| `wizard/` | 9 | ✅ CLI interactivo con questionary |
| `logging_arpa/` | 4 | ✅ Logger JSONL estructurado |
| Archivos raíz | 6+ | ⚠️ agent.py y llm_bridge.py usan print() |

**Veredicto**: Arquitectura ABC sólida. 87% limpio. Los prints en agent.py son para TUI, pero deberían usar el logger.

---

### `scripts/platforms/etoro/tools/`

| Archivo | Estado |
|---------|--------|
| `main.py` | ✅ |
| `config.py` | ✅ |
| `lib/etoro_client.py` | ✅ Excelente (retry, rate-limiting) |
| `lib/etoro_ws.py` | ✅ WebSocket |
| `lib/rate_limiter.py` | ✅ |
| `lib/instrument_cache.py` | ✅ |
| `execution/order_manager.py` | 🔴 Falta `env` param |
| `execution/position_manager.py` | 🔴 `_modify_sl()` stub, falta `env` |
| `backtest/data_downloader.py` | ✅ |

**Veredicto**: Cliente excelente, execution managers rotos.

---

### `scripts/platforms/metatrader5/tools/`

| Archivo | Estado |
|---------|--------|
| `main.py` | ✅ |
| `config.py` | ✅ |
| `lib/mt5_client.py` | ✅ (`get_account_info()` existe en línea 251) |
| `execution/order_manager.py` | ✅ |
| `execution/position_manager.py` | ✅ |
| `backtest/data_downloader.py` | ✅ |

**Veredicto**: Plataforma más completa. Funcional.

---

### `scripts/platforms/tradingview/tools/`

| Archivo | Estado |
|---------|--------|
| `main.py` | 🔴 70+ print() (masivo) |
| `config.py` | ✅ |
| `analyzer.py` | ✅ |
| `scanner.py` | ✅ |
| `backtester.py` | ⚠️ 2 pass en except |
| `data.py` | ✅ |
| `llm_analyst.py` | ✅ |

**Veredicto**: Funcional para análisis. main.py necesita migrar prints urgentemente.

---

### `scripts/pines/py/`

| Archivo | Estado |
|---------|--------|
| `ArpaBox_Strategy.py` | ✅ Auto-generado por pine2py |
| `ArpaBox_Indicator.py` | ✅ Auto-generado por pine2py |

**Veredicto**: No editar manualmente. Se regeneran con `python -m pine2py convert`.

---

## Matriz de Completitud por Plataforma

| Feature | Etoro | MT5 | TradingView |
|---------|-------|-----|-------------|
| Conexión API | ✅ httpx async | ✅ nativo | ✅ yfinance |
| Descarga datos | ✅ | ✅ | ✅ |
| Backtest | ✅ | ✅ | ✅ |
| Envío órdenes | 🔴 env roto | ✅ | N/A (solo análisis) |
| Gestión posiciones | 🔴 stub | ✅ | N/A |
| Trailing stop | 🔴 no impl | ✅ | N/A |
| WebSocket/streaming | ✅ | N/A | N/A |
| LLM analysis | ✅ | ✅ | ✅ |

---

## Fortalezas del Proyecto

1. **Arquitectura ABC limpia**: `OrderManagerBase`, `PositionManagerBase`, `ArpaBoxAgentBase` permiten agregar plataformas sin tocar el core.
2. **Tipado robusto**: Uso extensivo de type hints y Pydantic v2.
3. **Parser Pine Script sólido**: `pine_lib` + `pine2py` cubren el subset necesario.
4. **Logging JSONL**: `StructuredLogger` con categorías (aunque no se usa en todas partes).
5. **Backtest pipeline**: Descarga → estrategia → visualización HTML con LWC funciona end-to-end.
6. **Wizard interactivo**: CLI con questionary para backtest, operación y configuración.
7. **Independencia de tools/**: Post-refactoring, cada herramienta depende solo de `pine_lib`.

---

## Plan de Acción Sugerido

### Prioridad Alta (bloquea trading real)

- [ ] **Fix Etoro `env` param**: Pasar `env` en `order_manager.py` y `position_manager.py`
- [ ] **Implementar `_modify_sl()`**: En Etoro position_manager
- [ ] **Implementar `_close()` con `env`**: En Etoro position_manager

### Prioridad Media

- [ ] **Migrar `print()` → logger**: En `agent.py`, `llm_bridge.py`, `TradingView/main.py`
- [ ] **Fix docstring pine2mq5**: Cambiar "tools.lib" → "tools.pine_lib"
- [ ] **Extraer `_unwrap()` duplicado**: Mover a módulo compartido en core
- [ ] **Thread-safety `_pine_engine_cache`**: Añadir `threading.Lock`

### Prioridad Baja

- [ ] Completar `pine2mq5/codegen_mq5.py` o marcar como WIP
- [ ] Externalizar HTML de `pine_viewer.py` a templates
- [ ] Evaluar si `output_test.py` es código muerto
- [ ] Agregar logging en bloques `except: pass` de `base.py`
- [ ] Migrar prints en scripts de limpieza (`clean_caches.py`, `clean_logs.py`)
- [ ] Crear test suite para pine2py runtime

---

## Notas de la Auditoría

- **MT5 `get_account_info()`**: Existe correctamente en `mt5_client.py` línea 251. Es un wrapper async sobre `mt5.account_info()`.
- **`pine2mq5`**: El codegen está parcialmente funcional — genera estructura básica MQL5 pero faltan features avanzados (tuple unpack, etc).
- **Scripts auto-generados**: `scripts/pines/py/*.py` se regeneran con pine2py. No requieren mantenimiento manual.
- **Backtest pipeline**: Verificado funcionando end-to-end tras el refactoring a `pine_lib`.
