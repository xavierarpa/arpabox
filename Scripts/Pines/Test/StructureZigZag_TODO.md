# StructureZigZag — Plan incremental

## ✅ PASO 1 — Detección de pivots
`ta.pivothigh` / `ta.pivotlow` con delay de lookback barras.

## ✅ PASO 2 — ZigZag: Alternancia + Reescritura + Clasificación
- Alternancia estricta H→L→H→L
- Reescritura si nuevo >= actual (H) o <= actual (L)
- Clasificación HH/HL/LH/LL con labels

## ✅ PASO 3 — Retrace tracking (state puro, sin visual)
- Añadir `type RetState` y variables `st_retHL` / `st_retLH`
- HL → acumular en `st_retHL` (para futura caja alcista)
- LH → acumular en `st_retLH` (para futura caja bajista)
- HH → resetear `st_retHL` (consumido)
- LL → resetear `st_retLH` (consumido)
- No dibuja nada. Solo prepara el state.

## ✅ PASO 4 — Structure Boxes (crear en HH/LL)
- Inputs: toggle, colores alcista/bajista, selector retrace (Primero/Último/Más profundo)
- Caja alcista en HH: `top=HH, bot=retrace HL seleccionado`
- Caja bajista en LL: `top=retrace LH seleccionado, bot=LL`
- Fallback: si no hay retrace → usar último swing opuesto

## ✅ PASO 5 — Box extension + break
- Loop cada barra: extender `box.set_right` con `time`
- Romper si `high > top` o `low < bot`
- Sacar de arrays al romper

## ⬜ PASO 6 — Línea 50%
- Línea punteada al medio de cada caja
- Toggle independiente `i_stShow50`
- Se extiende y se congela junto con la caja

## ⬜ PASO 7 — Breakout inesperado
- Caja alcista rompe por abajo → color amarillo
- Caja bajista rompe por arriba → color amarillo
- Colores configurables en inputs
