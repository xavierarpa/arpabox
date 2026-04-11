# ArpaBox Structure Boxes v1 — Lógica de Breakout

> Referencia técnica del Structure Engine (integrado en `ArpaBox_Indicator.pine`, Pine Script v5).
> Última actualización: 30/03/2026

---

## 1. Principio Fundamental

**Una caja solo se crea cuando hay BREAKOUT.**

- Breakout alcista = HH que supera el tope de la caja activa (`ph > activeTop`)
- Breakout bajista = LL que perfora la base de la caja activa (`pl < activeBot`)
- Si NO hay caja activa (frozen o na) → cualquier HH/LL crea la primera

**Todo lo que ocurre DENTRO de la caja (HH, LH, HL, LL que no rompen) son retraces.**

---

## 2. Ciclo de Vida de una Caja

```
PASO 1 → Existe una caja activa (o ninguna al inicio)
            │
PASO 2 → Pivots van apareciendo → se acumulan como retraces
            │
PASO 3 → Un HH o LL ROMPE el rango de la caja
            │
PASO 4 → La caja vieja se congela
            │
PASO 5 → Se crea caja nueva:
            • Top/Bottom = breakout + retrace seleccionado
            • Left = TIEMPO del retrace seleccionado
            • Right = se extiende hasta el siguiente breakout
            │
PASO 6 → Reset retraces → volver a PASO 2
```

---

## 3. Dimensiones de las Cajas

### Bull Box (breakout alcista: HH > activeTop)
| Dim | Valor | Fuente |
|-----|-------|--------|
| **Top** | HH del breakout | `ph` |
| **Bottom** | Retrace low seleccionado | `f_selectRet(retHL)`, fallback `swL` |
| **Left** | Tiempo del retrace low | `f_selectRetT(retHL)`, fallback `swLt` |
| **Right** | Se extiende barra a barra | Hasta breakout o freeze |

### Bear Box (breakout bajista: LL < activeBot)
| Dim | Valor | Fuente |
|-----|-------|--------|
| **Top** | Retrace high seleccionado | `f_selectRet(retLH)`, fallback `swH` |
| **Bottom** | LL del breakout | `pl` |
| **Left** | Tiempo del retrace high | `f_selectRetT(retLH)`, fallback `swHt` |
| **Right** | Se extiende barra a barra | Hasta breakout o freeze |

---

## 4. Modos de Retrace (`i_retMode`)

Aplica a ambos tipos. Selecciona cuál retrace define el borde izquierdo y el valor opuesto al breakout.

### Para Bull Box (entre los pivot lows: HL y LL)
| Modo | Selección |
|------|-----------|
| **Primero** | 1er pivot low tras último breakout |
| **Último** | Último pivot low antes del breakout actual |
| **Más profundo** | Pivot low con valor más bajo |

### Para Bear Box (entre los pivot highs: LH y HH)
| Modo | Selección |
|------|-----------|
| **Primero** | 1er pivot high tras último breakout |
| **Último** | Último pivot high antes del breakout actual |
| **Más profundo** | Pivot high con valor más alto |

---

## 5. Clasificación de Estructura (ZigZag)

| Evento | Condición | Rol en cajas |
|--------|-----------|--------------|
| **HH** | ph > swH anterior | Breakout si > activeTop. Si no → retrace high |
| **LH** | ph ≤ swH anterior | Siempre retrace high |
| **HL** | pl > swL anterior | Siempre retrace low |
| **LL** | pl ≤ swL anterior | Breakout si < activeBot. Si no → retrace low |

> **Clave:** La clasificación HH/LH/HL/LL es independiente de si crea caja. Solo crea caja si es BREAKOUT del rango activo.

---

## 6. Condición de Breakout (`canBreak`)

```
canBreak = boxFrozen OR na(activeBox) OR (HH: ph > activeTop / LL: pl < activeBot)
```

- `boxFrozen = true` → no hay caja activa → cualquier HH/LL crea caja
- `na(activeBox)` → nunca se creó caja → crea la primera
- `ph > activeTop` → el HH supera la caja → breakout alcista
- `pl < activeBot` → el LL perfora la caja → breakout bajista

**Si `canBreak = false`** → el HH/LL es solo un retrace dentro de la caja.

---

## 7. Qué Pasa en Cada Evento

### Pivot High (HH/LH)

| Caso | canBreak | Acción |
|------|----------|--------|
| HH alternante | Sí | Congela caja vieja → crea bull box → reset retraces |
| HH alternante | No | Trackea en `retLH` (retrace high) |
| LH alternante | — | Trackea en `retLH` (retrace high) |
| HH consecutivo (reemplaza zigzag) | Sí + caja existe | REEMPLAZA bull box (misma base, nuevo top) |
| HH consecutivo | Sí + sin caja | CREA bull box nueva desde retrace |
| HH consecutivo | No | Trackea en `retLH` |
| LH consecutivo | — | Trackea en `retLH` |
| High ignorado por zigzag | — | Trackea en `retLH` |

### Pivot Low (LL/HL)

| Caso | canBreak | Acción |
|------|----------|--------|
| LL alternante | Sí | Congela caja vieja → crea bear box → reset retraces |
| LL alternante | No | Trackea en `retHL` (retrace low) |
| HL alternante | — | Trackea en `retHL` (retrace low) |
| LL consecutivo (reemplaza zigzag) | Sí + caja existe | REEMPLAZA bear box (misma base, nuevo bottom) |
| LL consecutivo | Sí + sin caja | CREA bear box nueva desde retrace |
| LL consecutivo | No | Trackea en `retHL` |
| HL consecutivo | — | Trackea en `retHL` |
| Low ignorado por zigzag | — | Trackea en `retHL` |

---

## 8. Extensión y Congelación

**Cada barra (caja activa no congelada):**
1. Extiende `right` de caja + línea 50%
2. Si `high > activeTop` o `low < activeBot` → congela (freeze por precio)

**Al crear caja nueva:**
- La caja anterior se congela primero (freeze por estructura)

---

## 9. Reemplazo Consecutivo

Cuando HH consecutivo (HIGH→HIGH sin LOW) hace breakout:
- Si ya hay bull box activa → **borra** y **recrea** con misma base (`boxBaseVal`/`boxBaseT`) + nuevo top
- Si no hay caja → crea nueva desde retrace (como alternante)

Igual para LL consecutivo:
- Borra y recrea con misma base + nuevo bottom

---

## 10. Reset de Retraces

Se resetean `retHL` y `retLH` SOLO cuando se **crea una caja nueva** (breakout).

NO se resetean en: LH, HL, HH/LL sin breakout, consecutivos, pivots ignorados.

Esto acumula retraces entre breakouts consecutivos.

---

## 11. Diagrama: Ciclo Completo

```
  ┌─────────── BULL BOX ──────────┐    ┌─── BULL BOX (nueva) ──
  │                               │    │
  │  ┌top=HH₁────────────────┐   │    │  ┌top=HH₂──────────
  │  │                        │   │    │  │
  │  │   LH    HL₂   LH      │   │    │  │
  │  │  / \   / \   / \      │   │    │  │
  │  │ /   \ /   \ /   \     │   │    │  │
  │  │HL₁   X     X     \    │   │    │  │
  │  │                    \   │   │    │  │
  │  └bot=retrace──────────└──┘   │    │  └bot=HL₂──────────
  │                               │    │
  │  left=HL₁(tiempo)      freeze│    │  left=HL₂(t) 
  └───────────────────────────────┘    └────────────────────

  HH₁: creó box original
  HL₁, HL₂: retraces (pivot lows dentro de la caja)
  HH₂: breakout (HH₂ > activeTop=HH₁) → congela box vieja → crea nueva
  Nueva box: bottom = retrace seleccionado, left = tiempo del retrace
```

---

## 12. Árbol de Decisión

```
PIVOT HIGH
├── dir == 0 → Init (sin caja)
├── dir == -1 (alternante LOW→HIGH)
│   ├── HH
│   │   ├── canBreak = true → BULL BOX + reset retraces
│   │   └── canBreak = false → trackear en retLH
│   └── LH → trackear en retLH
└── dir == 1 (consecutivo HIGH→HIGH)
    ├── ph ≥ swH
    │   ├── HH
    │   │   ├── canBreak + caja activa → REEMPLAZAR bull box
    │   │   ├── canBreak + sin caja → CREAR bull box
    │   │   └── no canBreak → trackear en retLH
    │   └── LH → trackear en retLH
    └── ph < swH → trackear en retLH

PIVOT LOW
├── dir == 0 → Init (sin caja)
├── dir == 1 (alternante HIGH→LOW)
│   ├── LL
│   │   ├── canBreak = true → BEAR BOX + reset retraces
│   │   └── canBreak = false → trackear en retHL
│   └── HL → trackear en retHL
└── dir == -1 (consecutivo LOW→LOW)
    ├── pl ≤ swL
    │   ├── LL
    │   │   ├── canBreak + caja activa → REEMPLAZAR bear box
    │   │   ├── canBreak + sin caja → CREAR bear box
    │   │   └── no canBreak → trackear en retHL
    │   └── HL → trackear en retHL
    └── pl > swL → trackear en retHL
```

---

## 13. Ejemplo: HH que NO es Breakout

```
Bull box activa: top=5020 (HH₁), bot=5010 (retrace HL)

Dentro de la caja:
  LH @ 5018  → retrace high (5018 < 5020 = activeTop → no breakout)
  HL @ 5012  → retrace low
  HH @ 5015  → 5015 > swH pero 5015 < 5020 → NO breakout → retrace high
  HL @ 5011  → retrace low

Eventualmente:
  HH @ 5025  → 5025 > 5020 = activeTop → BREAKOUT → nueva bull box
  Nueva box: top=5025, bot=retrace(HL elegido), left=tiempo(HL elegido)
```

---

## 14. Notas Pine v5

- UDT `RetState` agrupa 6 vars de retrace → se pasa por referencia → funciones la modifican directamente.
- `f_selectRet` devuelve el VALOR del retrace seleccionado (con fallback).
- `f_selectRetT` devuelve el TIEMPO del retrace seleccionado (con fallback).
- `xloc.bar_time` para cajas/líneas. `bar_index` para labels.
- Los HH/LL consecutivos que reemplazan en zigzag reusan `boxBaseVal`/`boxBaseT` al reemplazar caja.
