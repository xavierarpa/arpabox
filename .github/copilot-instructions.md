# ArpaBox — Instrucciones para Copilot

## Proyecto
ArpaBox es un sistema de trading automatizado multi-plataforma (Etoro, MetaTrader 5, TradingView) con estrategia propia basada en detección de cajas de consolidación, burbujas y estructura de mercado.

## Arquitectura
- **Núcleo compartido** en `Platforms/core/arpabox/` — instalado como paquete editable (`pip install -e .`)
- **Plataformas** en `Platforms/{Etoro,MetaTrader 5,TradingView}/` — cada una con su CLI en `tools/`
- **Indicadores** en `Indicators/` — Pine Script (TradingView) y MQL5 (MetaTrader 5)
- **Logs** en `Logs/` — JSONs estructurados por plataforma y entorno (backtest/demo/real)
- **Documentación** en `Documentation/` — teoría, pseudocódigo, screenshots

## Motores de Estrategia (`strategy/`)
- **BoxEngine** — Detecta swings, construye cajas (BUILDING → CONFIRMED → BROKEN), calcula Fibonacci (0.5, 0.618, 0.764)
- **BubbleEngine** — Micro-cajas con mecánica lock-break para tendencias
- **StructureEngine** — ZigZag sobre pivots (HH/HL/LH/LL), cajas por breakouts estructurales
- **Signals** — Signal A (retroceso 50% + pin bar), Signal B (ruptura)

## Convenciones de Código

### Python
- Python 3.11+, tipado con type hints en todas las funciones
- Pydantic v2 para dataclasses de configuración
- httpx para HTTP async
- Nombres en inglés, comentarios en español cuando aclaran lógica de negocio
- Los `*ManagerBase` en `execution/` son abstractos; cada plataforma los implementa
- Logging estructurado: nunca usar `print()`, siempre el logger de `logging_arpa/`

### MQL5
- Prefijo `ArpaBox_` en todos los archivos
- MAGIC_NUMBER = 202604 compartido entre EA y bot Python
- Usar `datetime` y `MqlRates` para velas, no arrays raw

### Pine Script
- Usar `//` para secciones y `// ─── SECTION ───` como separador visual
- Variables de input al inicio del script

## Trading
- Riesgo máximo 1% del capital por trade
- Solo operar en sesiones de Londres (09:00-10:00 UTC) y Nueva York (15:30-16:30 UTC)
- SL en extremo de caja, TP abierto con trailing
- Entradas fragmentadas en niveles Fibonacci: 0.5, 0.618, 0.764
- MA500 como filtro macro de tendencia

## Comandos Útiles
- Backtest Etoro: `python -m tools bot backtest --engine box --period OneDay --count 1000`
- Análisis TradingView: `python -m tools.main analyze GOLD BTC`
- Deploy MT5: usar la tarea "Deploy to MT5" en VS Code
