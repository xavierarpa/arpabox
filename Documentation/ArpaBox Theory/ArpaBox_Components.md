# ArpaBox — Componentes

## Indicador 1: `ArpaBox_Indicator_v1.pine`

### Box Engine (Macro)
Motor de cajas a escala macro. Detecta swings (pivots) con lookback configurable y construye cajas que pasan por fases: **BUILDING → CONFIRMED → BROKEN** (o DISCARDED). La confirmación ocurre cuando el precio retrocede un % del rango de la caja (Confirm Ratio). Una vez confirmada, si el precio rompe el extremo opuesto, la caja pasa a BROKEN. Cada caja tiene línea 50% opcional. Diseñado para capturar rangos amplios de consolidación/acumulación.

### Bubble Engine (Micro)
Motor de burbujas a escala micro. Mismo concepto que Box Engine pero optimizado para crear las cajas **más pequeñas posibles**. Usa mecánica "lock-break": una vez que un extremo se bloquea (lock), la burbuja se congela y cualquier nuevo extremo fuera del lock es rotura inmediata, no expansión. Genera cadenas de burbujas diminutas en tendencias y burbujas más amplias solo en consolidación real. Tiene auto-confirmación si supera Max Build Bars.

### MA 500
Media móvil simple de 500 períodos. Se usa como referencia de dirección institucional / tendencia de fondo. Si el precio está por encima = contexto alcista; por debajo = contexto bajista.

---

## Indicador 2: `ArpaBox_StructureBoxes_v1.pine`

### Structure Engine (ZigZag + Structure Boxes)
Motor principal del indicador. Detecta pivots (highs/lows) con `ta.pivothigh` / `ta.pivotlow` y los clasifica como **HH, HL, LH, LL**. Dibuja un ZigZag conectando los pivots. Cuando detecta un breakout estructural (HH rompe el top de la caja anterior, o LL rompe el bottom), crea una **caja de estructura** (bull=teal, bear=rojo) usando el retrace como base. Modos de retrace: Primero / Último / Más profundo. Maneja tanto pivots alternantes (HIGH→LOW) como consecutivos (HIGH→HIGH).

### AB Levels (Debug)
Herramienta de debug visual. Por cada pivot detectado (high o low), dibuja una **línea horizontal** en su precio que se extiende hasta que el precio la rompe. Sirve para visualizar niveles de liquidez y posibles puntos donde el precio reaccionará. Las líneas activas tienen un color/estilo y al romperse cambian a otro (configurable). Muestra dónde el mercado "recuerda" niveles anteriores.

### Pivot Boxes (Debug)
Herramienta de debug visual. Crea una **caja amarilla** entre cada par de pivots **opuestos** consecutivos (LOW→HIGH o HIGH→LOW). Si llegan pivots del mismo tipo seguidos (HIGH→HIGH), actualiza el paso 1 sin crear caja. La caja se extiende hasta que el precio rompe por arriba o por abajo (breakout). Sirve para comparar visualmente estas cajas simples con las cajas de estructura del motor principal y detectar dónde falla la lógica de construcción.

### Raw Pivots (Debug)
Triángulos amarillos que marcan cada pivot crudo detectado por `ta.pivothigh` / `ta.pivotlow`, sin filtros de zigzag ni clasificación. Útil para verificar que la detección base funciona correctamente.

---

## Resumen rápido

| Componente | Archivo | Propósito |
|---|---|---|
| Box Engine | Indicator_v1 | Cajas macro (acumulación/distribución) |
| Bubble Engine | Indicator_v1 | Cajas micro (burbujas lock-break) |
| MA 500 | Indicator_v1 | Tendencia institucional |
| Structure Engine | StructureBoxes_v1 | ZigZag + cajas por breakout estructural (HH/LL) |
| AB Levels | StructureBoxes_v1 | Debug: niveles horizontales de liquidez |
| Pivot Boxes | StructureBoxes_v1 | Debug: cajas entre pivots opuestos |
| Raw Pivots | StructureBoxes_v1 | Debug: marcas de pivots crudos |
