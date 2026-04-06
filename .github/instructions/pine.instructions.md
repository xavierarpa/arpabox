---
name: 'Pine Script ArpaBox'
description: 'Convenciones Pine Script para indicadores TradingView de ArpaBox'
applyTo: '**/*.pine'
---

# Pine Script — Convenciones ArpaBox

## Formato
- Usar `// ─── SECTION ───` como separador visual entre secciones
- Variables de `input` agrupadas al inicio del script
- Comentarios en español para lógica de negocio

## Estructura
- Versión Pine Script v5+ (`//@version=5`)
- Un `indicator()` o `strategy()` por archivo
- Separar lógica en funciones cuando supere 20 líneas

## Colores y Visualización
- Cajas BUILDING en gris semi-transparente
- Cajas CONFIRMED en azul
- Cajas BROKEN en rojo/verde según dirección
- Fibonacci levels con líneas punteadas y labels
- MA500 como línea gruesa naranja

## Variables de Estado
- Los estados de caja siguen la misma máquina de estados que el core Python
- Swing detection con `ta.pivothigh()` / `ta.pivotlow()`
- Usar `var` para variables persistentes entre barras
