# Arpa Bubble Box — Cajas Fractales Internas

> Extensión del Arpa Box Engine que construye **sub-cajas dentro de cada caja principal**,
> revelando la estructura fractal del precio en escalas menores.

---

## 1) Concepto

Cada caja principal (la que ya construye el Box Engine) contiene movimientos internos
que, por sí mismos, forman cajas más pequeñas. La **Bubble Box** aplica la misma
lógica de construcción de cajas (ancla → expansión → confirmación) pero **dentro**
del rango temporal y de precio de la caja padre activa.

Visualmente, es como ver "burbujas" dentro de la caja principal:

```
┌───────────── Caja Principal (CONFIRMED) ─────────────┐
│                                                       │
│   ┌─── Bubble 1 ───┐   ┌── Bubble 2 ──┐             │
│   │                 │   │              │              │
│   │    sub-rango    │   │  sub-rango   │   ...        │
│   │                 │   │              │              │
│   └─────────────────┘   └──────────────┘             │
│                                                       │
└───────────────────────────────────────────────────────┘
```

**¿Por qué es útil?**
- Permite ver **zonas de decisión internas** sin cambiar de temporalidad.
- Identifica micro-rangos donde el precio consolidó antes de moverse.
- Los niveles del 50% de cada bubble son potenciales puntos de entrada/salida.
- Confirma la validez de la caja padre: una caja sana tiene bubbles bien definidas.

---

## 2) Reglas de Construcción

### 2.1) Cuándo se activa el motor de bubbles

El motor de bubbles corre **mientras la caja principal está en fase BUILDING o CONFIRMED**.
Cuando la caja principal se rompe (BROKEN) o se descarta (DISCARDED), todas las bubbles
activas dentro de ella se finalizan.

### 2.2) Parámetros independientes

Las bubbles usan sus propios parámetros, típicamente más sensibles que la caja padre:

| Parámetro          | Caja Principal | Bubble (default) |
|--------------------|----------------|------------------|
| Swing Lookback     | 3              | 1                |
| Confirm Ratio      | 0.50           | 0.50             |
| Min Box Height     | 0.0            | 0.0              |
| Max Build Bars     | 200            | 50               |

El **Swing Lookback = 1** para bubbles significa que son más reactivas a cada micro-swing,
capturando movimientos más pequeños y frecuentes.

### 2.3) Ciclo de vida de una bubble

1. **Ancla**: Se detecta un swing low/high dentro del rango temporal de la caja activa.
2. **Expansión**: La bubble crece mientras el precio hace nuevos extremos en su dirección.
3. **Lock + Confirmación**: Tras `bubbleLookback` barras sin nuevo extremo, se bloquea el techo
   y se evalúa el retrace (igual que la caja principal).
4. **Rotura**: Si el precio rompe la bubble confirmada, se finaliza y se spawna la siguiente.

### 2.4) Diferencias con la caja principal

- Las bubbles **no spawnan sub-bubbles** (solo 2 niveles: principal + bubble).
- Cuando la caja principal pasa de BUILDING → CONFIRMED, las bubbles siguen corriendo.
- Cuando la caja principal se rompe → todas las bubbles pendientes se finalizan.
- Las bubbles se dibujan con colores más transparentes y bordes más finos para
  distinguirlas visualmente de la caja padre.

### 2.5) Independencia de dirección

Las bubbles pueden ir en **cualquier dirección** dentro de la caja principal.
Una caja UP puede contener bubbles DOWN (retrocesos internos) y viceversa.
Esto es precisamente lo que revela la estructura fractal.

---

## 3) Visualización

| Elemento              | Caja Principal         | Bubble                        |
|-----------------------|------------------------|-------------------------------|
| Color BUILDING        | Morado (75% transp.)   | Verde claro (85% transp.)     |
| Color CONFIRMED       | Azul (70% transp.)     | Teal/cyan (80% transp.)       |
| Color BROKEN          | Gris (80% transp.)     | Gris claro (90% transp.)      |
| Borde                 | 1px sólido             | 1px punteado                  |
| Línea 50%             | Amarilla dashed        | Blanca dotted (más fina)      |
| Labels                | Tamaño tiny            | No (demasiado ruido)          |

### Toggle

Se añade un input checkbox: **"Mostrar Bubble Boxes"** (`i_showBubbles`).
Cuando está desactivado, no se ejecuta el motor de bubbles ni se dibuja nada interno.

---

## 4) Implementación (Pine Script)

### 4.1) State Variables

Se necesita un segundo juego de variables de estado con prefijo `bub_`:

```
var int   bubPhase       = PHASE_NONE
var int   bubDir         = 0
var float bubTop         = na
var float bubBottom      = na
var float bubAnchor      = na
var float bubExtreme     = na
var int   bubExtremeIdx  = na
var float bubConfirmLvl  = na
var float bubRetrace     = na
var int   bubRetraceIdx  = na
var int   bubStartIdx    = na
var int   bubBuildBars   = 0
var int   bubBarsSinceEx = 0
var bool  bubTopLocked   = false
var box   bubBoxDraw     = na
var line  bubMidLine     = na
```

### 4.2) Lógica

Después de procesar la caja principal en cada barra confirmada:

```
if (activePhase == BUILDING or activePhase == CONFIRMED) and i_showBubbles
    // Ejecutar motor de bubble con parámetros bubble
    // Misma máquina de estados: NONE → BUILDING → CONFIRMED → BROKEN
    // Cuando caja principal cambia a BROKEN/NONE → resetear bubble a NONE
```

### 4.3) Reseteo

Cuando la caja principal se finaliza (BROKEN, DISCARDED, o spawn nueva):
- Si `bubBoxDraw` existe → finalizar visualmente (color broken) o eliminar
- Resetear `bubPhase := PHASE_NONE`

---

## 5) Ejemplo Visual

En un chart 1D de ETH:

```
Caja Principal UP: $4,100 → $5,500 (CONFIRMED)
├── Bubble 1 UP:   $4,100 → $4,600 (BROKEN ↑)
├── Bubble 2 UP:   $4,400 → $5,100 (BROKEN ↑)  
├── Bubble 3 DOWN: $5,500 → $4,800 (BROKEN ↓)
└── Bubble 4 UP:   $4,500 → $4,900 (BUILDING...)
```

Cada bubble muestra cómo el precio se movió internamente antes del siguiente impulso.
Los 50% de cada bubble son zonas donde el precio tomó decisiones importantes.
