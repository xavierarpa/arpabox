# Reportes — Simulación UX

Simulación navegando el menú **📋 Reportes** del wizard.

---

## Entrada

```
? ¿Qué quieres hacer?
  ❯ 📋 Reportes
```

---

## Paso 1 — Tipo de Reporte

```
? ¿Qué ver?
  ❯ 📊 Backtest logs       — Resultados de backtests anteriores
    📈 Comparar backtests   — Side-by-side de 2+ runs  [NUEVO]
    🤖 Operación logs       — Historial de trades demo/real  [NUEVO]
    ← Volver
```

> Nuevo: antes iba directo a logs de backtest.
> Ahora 3 secciones: backtest logs, comparar, operación.

Selecciono **📊 Backtest logs**.

---

## Paso 2 — Fuente de Datos (filtro)

```
? ¿De qué fuente?
  ❯ eToro API   (11 logs)
    Yahoo Finance  (3 logs)
    Todas          (14 logs)
```

> Cambio: antes decía "Plataforma". Ahora "Fuente".
> Muestra solo fuentes que tengan logs. Con conteo inline.
> "Todas" lista todo mezclado, ordenado por fecha.

Selecciono **eToro API (11 logs)**.

---

## Paso 3 — Elegir Log

```
? Elige un log:
  ❯ 2026-04-10_1650_1m   GOLD   34t  -$6,608  WR 9%    ⚠
    2026-04-10_1649_1m   GOLD   25t  +$1,402  WR 32%   ✓
    2026-04-10_1620_5m   BTC    12t  -$800    WR 17%   ⚠
    2026-04-08_1414_1m   GOLD   48t  +$3,200  WR 41%   ✓
    ...
    ← Volver
```

> Mejoras vs actual:
> - Símbolo visible en etiqueta
> - PnL con signo y $ formateado
> - Indicador ✓ (positivo) / ⚠ (negativo) al final
> - Timeframe en notación TV (1m, 5m) no interna (OneMinute)

---

## Paso 4 — Acciones sobre Log

```
? Log: 2026-04-10_1650_1m  GOLD
  ❯ 📈 Abrir TradeViewer (charts.html)
    📄 Abrir REPORT.md
    📊 Ver resumen rápido
    📂 Abrir carpeta en Explorer
    🗑  Eliminar este log
    ← Volver
```

### Acción: Ver resumen rápido (NUEVO)

```
╭──────── Resumen: 2026-04-10_1650_1m ─────────╮
│                                                │
│  Símbolo         GOLD                          │
│  Fuente          eToro API                     │
│  Timeframe       1m                            │
│  Velas           1000                          │
│  Total trades    34                            │
│  Ganadores       3                             │
│  Perdedores      31                            │
│  Win Rate        9%                            │
│  Net P&L         -$6,608                       │
│  Max Drawdown    42.3%                         │
│  Sharpe Ratio    -1.82                         │
│                                                │
╰────────────────────────────────────────────────╯
```

> Lee `summary.json` y muestra en tabla Rich. Sin abrir navegador.

### Acción: Eliminar este log (NUEVO)

```
⚠  Esto eliminará permanentemente:
   logs/etoro/backtest/2026-04-10_1650_OneMinute/

? ¿Eliminar? (y/N)
```

> Confirmación con default=No. Irreversible.

---

## Flujo: Comparar Backtests (NUEVO)

```
? ¿Qué ver?
  ❯ 📈 Comparar backtests
```

```
? Selecciona logs a comparar (SPACE para toggle, mínimo 2)
    ◉ 2026-04-10_1650_1m   GOLD   34t  -$6,608  WR 9%
  ❯ ◉ 2026-04-10_1649_1m   GOLD   25t  +$1,402  WR 32%
    ◉ 2026-04-08_1414_1m   GOLD   48t  +$3,200  WR 41%
    ◯ 2026-04-08_1620_5m   BTC    12t  -$800    WR 17%
```

```
╭───────────── Comparativa de Backtests ──────────────╮
│                                                      │
│  Métrica          Run A        Run B        Run C    │
│  ─────────────    ──────       ──────       ──────   │
│  Fecha            10/04 16:50  10/04 16:49  08/04    │
│  Símbolo          GOLD         GOLD         GOLD     │
│  Timeframe        1m           1m           1m       │
│  Trades           34           25           48       │
│  Win Rate         9%           32%          41%      │
│  Net P&L          -$6,608      +$1,402      +$3,200  │
│  Max Drawdown     42.3%        18.1%        12.4%    │
│  Sharpe           -1.82        0.45         1.12     │
│                                                      │
╰──────────────────────────────────────────────────────╯
```

> Side-by-side de métricas clave. Máximo 5 runs para que la tabla quepa.

---

## Flujo: Operación Logs (NUEVO, futuro)

```
? ¿Qué ver?
  ❯ 🤖 Operación logs

? Modo
  ❯ Demo (4 sesiones)
    Real (0 sesiones)
```

> Estructura similar a backtest logs pero lee de `logs/{fuente}/demo/` o `real/`.
> Disponible cuando opere.run() genere logs persistentes.

---

## Cambios vs Actual

| Antes | Ahora |
|-------|-------|
| Directo a backtest logs | 3 secciones (backtest/comparar/operación) |
| "Plataforma" como filtro | "Fuente de datos" como filtro |
| Solo: abrir charts/report/carpeta | + resumen rápido inline + eliminar log |
| Sin comparativa | Tabla side-by-side multi-run |
| Timeframe interno (OneMinute) | Notación TV (1m) |
| Etiqueta básica | Símbolo + PnL formateado + indicador ✓/⚠ |
