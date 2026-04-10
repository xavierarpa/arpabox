# Operar — Simulación UX

Simulación navegando el menú **🤖 Operar** del wizard.

---

## Entrada

```
? ¿Qué quieres hacer?
  ❯ 🤖 Operar
```

---

## Paso 1 — Fuente de Datos

```
? Fuente de datos
  ❯ eToro API        — Public REST, OHLCV directas
    MetaTrader 5      — Terminal local MT5  [requiere MT5 abierto]
```

> Misma lógica que Backtest: "Fuente de datos" en vez de "Plataforma".
> Yahoo Finance no aparece aquí — solo sirve para datos históricos, no opera.

Selecciono **eToro API**.

---

## Paso 2 — Modo de Operación

```
? Modo
  ❯ Bot demo         — Paper trading, sin dinero real
    Bot real          — Opera con capital real  [requiere API key]
```

> Cambios vs actual:
> - Eliminados "Agent analyze" y "Agent operate" — eran dead stubs.
> - Si se elige **Bot real**, se verifica que existan credenciales
>   (`ARPABOX_ETORO_API_KEY` env var) antes de continuar.
>   Si no existen → error con instrucciones de cómo configurarlas.

Selecciono **Bot demo**.

---

## Paso 3 — Símbolo(s)

```
? Símbolo(s) a operar (separados por coma)
  > GOLD
```

> Nuevo paso. Antes usaba instrumentos hardcodeados en config.
> Resuelve al formato de la fuente (eToro instrumentId, MT5 símbolo).

---

## Paso 4 — Indicador y Estrategia

```
? Indicador (.py)
  ❯ ArpaBox_Indicator.py

? Estrategia (.py)
  ❯ ArpaBox_Strategy.py
```

> Misma lógica que Backtest Paso 3.

---

## Paso 5 — Timeframe

```
? Timeframe
    1m
    5m
  ❯ 15m
    30m
    1H
    4H
```

> Solo timeframes intraday para operación live. Sin 1D/1W (no tiene sentido para bot).

---

## Paso 6 — Sesión Horaria

```
? Sesión horaria
    always   — sin filtro, opera 24/7
  ❯ strict   — Londres 09-10 + NY 15:30-16:30 UTC
    extended — Londres 07-11 + NY 13:30-18 UTC
```

---

## Paso 7 — Capital & Riesgo

```
? Capital ($)
  > 10000

? Riesgo por trade (decimal, ej: 0.01 = 1%)
  > 0.01

? Máximo de trades simultáneos
  > 3
```

---

## Resumen Pre-Ejecución

```
╭─────────── Parámetros de Operación ──────────╮
│                                               │
│  Fuente de datos   eToro API                  │
│  Modo              Bot demo                   │
│  Símbolo(s)        GOLD                       │
│  Indicador         ArpaBox_Indicator.py       │
│  Estrategia        ArpaBox_Strategy.py        │
│  Timeframe         15m                        │
│  Sesión            strict                     │
│  Capital           $10,000                    │
│  Riesgo            1.0%                       │
│  Max trades        3                          │
│                                               │
╰───────────────────────────────────────────────╯

? ¿Ejecutar? (Y/n)
```

---

## Ejecución

```
[ArpaBox] Bot demo — eToro API
[ArpaBox] Símbolo: GOLD | TF: 15m | Sesión: strict
[ArpaBox] Ctrl+C para detener el bot y volver al menú
```

> Proceso en foreground. Ctrl+C → vuelve al menú principal.
> Sin dashboard Rich por ahora. Stdout directo.

---

## Escenario: Bot Real (futuro)

```
? Modo
  ❯ Bot real

⚠  Modo REAL — operará con dinero real.
? ¿Confirmar ejecución en modo REAL? (y/N)
```

> Confirmación extra obligatoria en modo real. Default = No.
> Requiere `ARPABOX_ETORO_API_KEY` o equivalente MT5.

---

## Cambios vs Actual

| Antes | Ahora |
|-------|-------|
| "Plataforma" (Etoro/MT5) | "Fuente de datos" (eToro API / MT5) |
| 4 modos (2 dead stubs) | 2 modos reales (demo/real) |
| Sin símbolo | Paso explícito |
| Sin indicador/estrategia | Selección .py |
| Sin capital/riesgo | Configurables |
| Sin resumen pre-ejecución | Tabla + confirmación |
| Engines multi-select | Eliminado (lo decide el .py) |
