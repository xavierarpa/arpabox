# ArpaBox — BoxEngine: Teoría Completa

> Documento de referencia basado en la implementación actual de `BoxEngine.pine` (Pine Script v5).
> Los `.md` anteriores (pseudocódigo, reglas) pueden estar desactualizados.  **Este archivo es la fuente de verdad.**

---

## 1. ¿Qué es una Caja?

Una **caja** es una zona de precio donde el mercado dejó de hacer nuevos extremos y retrocedió: **consolidación**.

El BoxEngine detecta estas zonas de forma autónoma y las clasifica en tres fases:

| Fase | Color | Significado |
|------|-------|-------------|
| **BUILDING** | Púrpura | Se detectó un swing; la caja se está formando, los bordes pueden expandirse |
| **CONFIRMED** | Azul | El precio retrocedió lo suficiente; zona de consolidación válida, esperando ruptura |
| **BROKEN** | Gris | Una mecha superó un borde; la caja se congela y nace la siguiente |

Cada caja **nace de un swing** (pivot) y **muere cuando una mecha perfora uno de sus bordes**.  En ese instante se congela y nace la siguiente caja, encadenando el ciclo infinitamente.

---

## 2. Máquina de Estados

```
NONE ──→ BUILDING ──→ CONFIRMED ──→ BROKEN ─┐
  ▲                                           │
  └───────────────────────────────────────────┘
```

- **NONE → BUILDING**: Se detecta un swing low o swing high.
- **BUILDING → CONFIRMED**: El lock se activa y la mecha retrocede al nivel de confirmación.
- **CONFIRMED → BROKEN**: Una mecha perfora el top o el bottom.
- **BROKEN → BUILDING**: Inmediatamente se crea una nueva caja (continuación o reversión).

> No existe transición BUILDING → BROKEN directa.  Una caja siempre debe confirmarse antes de romperse.

---

## 3. Decisiones de Diseño Clave

### 3.1 Mechas vs Close

El precio tiene dos capas:

**Mecha (high / low)**: Representa el alcance real del precio en la barra.  Es el territorio máximo que tocó.  Se usa para:

- Definir bordes de la caja (`bx_top` / `bx_bottom`)
- Evaluar si el precio retrocedió al `confirmLvl` (confirmación)
- Detectar ruptura (break)

> Una mecha que perfora un borde ES una ruptura real del nivel, aunque el precio cierre dentro.

**Close**: Representa dónde el mercado "aceptó" el precio al final de la barra.  Es el consenso.  Se usa **solo** para:

- `bx_extreme`: el cierre más alto/bajo, que servirá de anchor para la siguiente caja en caso de **reversión**.

> El close es más estable que la mecha como punto de referencia para iniciar la siguiente caja.

### 3.2 Lock — Cuándo el extremo "dejó de avanzar"

El lock se activa cuando pasan `lookback` barras sin que el **borde** (high/low) se expanda.

Regla fundamental: **solo la expansión de borde resetea el lock**.

- Una barra puede hacer un nuevo close extremo (supera el close anterior) pero su mecha NO superar el borde actual.
- Si el close reseteara el lock, la caja nunca confirmaría en esos escenarios.
- El close extreme es información pasiva para el anchor futuro; no afecta la detección de consolidación.

### 3.3 Congelación tras CONFIRMED

Una vez confirmada, la caja **deja de crecer** visual y lógicamente.  Solo espera ruptura.

Si el live update siguiera expandiendo bordes, la caja absorbería toda la acción de precio posterior, perdiendo su significado como zona de consolidación definida.

### 3.4 Continuación vs Reversión

Cuando una caja rompe, la siguiente nace inmediatamente:

| Tipo | Condición | Anchor nueva caja | Dirección nueva caja |
|------|-----------|-------------------|---------------------|
| **Continuación** | Break en la misma dirección que la caja | Retrace más profundo (`bx_retrace`) | Misma dirección |
| **Reversión** | Break contra la dirección de la caja | Extremo de la caja vieja (`bx_top` o `bx_bottom`) | Dirección opuesta |

**¿Por qué el retrace para continuación?**  Porque el retrace marca dónde el precio encontró soporte/resistencia real dentro de la consolidación — es el punto natural desde donde construir la siguiente caja.

**¿Por qué el extremo para reversión?**  Porque el techo (o suelo) de la caja vieja es el punto lógico desde el cual el mercado cambió de sentido.

---

## 4. Parámetros

| Parámetro | Tipo | Default | Descripción |
|-----------|------|---------|-------------|
| **Swing Lookback** | `int` | `1` | Velas a cada lado para detectar swing high/low.  `1` = más sensible (ventana de 3 barras).  Valores más altos filtran ruido pero pierden pivots. |
| **Confirm Ratio** | `float` | `0.50` | Proporción del rango (top − bottom) que el precio debe retroceder para confirmar.  `0.50` = 50%.  Valores más bajos confirman más rápido; más altos requieren retroceso más profundo. |

---

## 5. Anatomía de una Caja

```
bx_top ─────────────────────────────── borde superior (high más alto)
│                                    │
│    bx_confirmLvl ┈┈┈┈┈┈┈┈┈┈┈┈┈┈   │  nivel confirm ratio (línea amarilla punteada)
│                                    │
bx_bottom ──────────────────────────── borde inferior (low más bajo / anchor en DIR_UP)
▲                                    ▲
bx_startIdx                          time (borde derecho)
```

### Variables de estado

| Variable | Propósito |
|----------|-----------|
| `bx_phase` | Fase actual: `PHASE_NONE` (0), `PHASE_BUILDING` (1), `PHASE_CONFIRMED` (2) |
| `bx_dir` | Dirección: `DIR_UP` (1) o `DIR_DOWN` (-1) |
| `bx_top` | Borde superior — definido por el high más alto (mechas) |
| `bx_bottom` | Borde inferior — definido por el low más bajo (mechas) |
| `bx_anchor` | Precio del swing que originó la caja |
| `bx_extreme` | Close más extremo (para anchor en reversión) |
| `bx_extremeIdx` | Timestamp del close extremo |
| `bx_confirmLvl` | Nivel de confirmación: `top - rango*ratio` (DIR_UP) o `bottom + rango*ratio` (DIR_DOWN) |
| `bx_retrace` | Retrace más profundo post-confirmación (para anchor en continuación) |
| `bx_retraceIdx` | Timestamp del retrace más profundo |
| `bx_startIdx` | Timestamp del inicio de la caja (borde izquierdo) |
| `bx_barsSince` | Barras sin expansión de borde (high/low) |
| `bx_locked` | `true` = borde no ha avanzado en `lookback` barras |

---

## 6. Fases en Detalle

### 6.1 PHASE_NONE — Buscar Anchor

La caja necesita un punto de origen: un **pivot** (swing).

- **Swing low** = low de la barra central es el menor en una ventana de `2*lookback + 1` barras → genera caja `DIR_UP`.
- **Swing high** = high de la barra central es el mayor en la ventana → genera caja `DIR_DOWN`.

El swing se detecta `lookback` barras en el **pasado** (no en la barra actual), porque necesitamos las barras posteriores para confirmar que es un mínimo/máximo local.  Esto introduce un retardo inherente e inevitable.

**Caso ambiguo**: Si se detectan swing low Y swing high en la misma barra, se ignoran ambos — no hay dirección clara.

**Inicialización**: Al encontrar un swing válido:
- `bx_top = bx_bottom = bx_anchor = precio del swing`
- La caja nace como un **punto** y crecerá con las barras siguientes.
- `bx_locked = false`, `bx_barsSince = 0`
- Pasa a `PHASE_BUILDING`

### 6.2 PHASE_BUILDING — Expandir, Lock, Confirmar

La fase más compleja.  Tres sub-pasos en orden estricto cada barra confirmada:

#### 6.2a — EXPANDIR

Dos seguimientos independientes:

1. **Borde** (`bxBorderExp`): ¿La mecha superó el borde actual?
   - `DIR_UP`: `high > bx_top` → `bx_top = high`
   - `DIR_DOWN`: `low < bx_bottom` → `bx_bottom = low`
   - Si expandió → afecta al lock (se resetea)

2. **Close Extreme** (`bxNewExt`): ¿El close hizo nuevo máximo/mínimo?
   - Se registra para tener un punto de referencia estable como anchor futuro
   - **NO afecta al lock**

> Una barra puede cerrar más alto que la anterior (nuevo close extreme) pero su mecha no superar el borde actual.  En ese caso, el mercado NO está empujando más allá del territorio conocido — no hay razón para resetear el lock.

#### 6.2b — LOCK

```
SI borde expandió → barsSince = 0, locked = false   (reset)
SI borde NO expandió → barsSince += 1               (avanza)

SI barsSince >= lookback → locked = true
```

Cuando `locked = true`, el mercado lleva `lookback` barras sin conquistar nuevo territorio.  El extremo se "bloquea".

#### 6.2c — CONFIRMAR

Solo se evalúa si `locked = true`.

Se recalcula `confirmLvl` (puede haber cambiado si el borde se expandió antes del lock):

```
DIR_UP:   confirmLvl = top - (top - bottom) * ratio
DIR_DOWN: confirmLvl = bottom + (top - bottom) * ratio
```

Evaluación por mecha:

```
DIR_UP:   ¿low <= confirmLvl?   → CONFIRMED
DIR_DOWN: ¿high >= confirmLvl?  → CONFIRMED
```

> Se usan mechas, no close, porque un wick que toca el nivel ya demuestra que el precio exploró esa zona — hubo interés real en ese precio.

Al confirmar:
- Fase pasa a `PHASE_CONFIRMED`
- Se dibuja línea vertical blanca punteada (marca visual del momento exacto)
- Se inicializa `bx_retrace` con el low/high actual (primer candidato para anchor)

### 6.3 PHASE_CONFIRMED — Ruptura y Transición

La caja está confirmada.  Ya no crece.  Espera ruptura.

#### Paso 6: Retrace

Mientras espera, se rastrea el **punto más profundo** al que llegó el precio:
- `DIR_UP`: low más bajo → `bx_retrace`
- `DIR_DOWN`: high más alto → `bx_retrace`

#### Paso 7: Detectar Ruptura

Por **mecha** (consistente con la confirmación):

| Dirección caja | Break UP (`high > top`) | Break DOWN (`low < bottom`) |
|---------------|------------------------|---------------------------|
| `DIR_UP` | **Continuación** (+1) | **Reversión** (-1) |
| `DIR_DOWN` | **Reversión** (-1) | **Continuación** (+1) |

#### Paso 8: Transición

Tres acciones atómicas:

**A) Cerrar caja vieja:**
- Fijar borde derecho en la barra actual
- Cambiar color a BROKEN (gris)
- Soltar referencias gráficas (`:= na`) para no modificarla más

**B) Crear caja nueva:**

| | Continuación (`bxBreak == 1`) | Reversión (`bxBreak == -1`) |
|---|---|---|
| **Anchor** | `bx_retrace` (retrace más profundo) | Borde opuesto de la caja vieja (`bx_top` o `bx_bottom`) |
| **Dirección** | Misma que la caja anterior | Opuesta a la caja anterior |
| **startIdx** | `bx_retraceIdx` | `bx_extremeIdx` |
| **Borde opuesto** | High/low de la barra de ruptura | High/low de la barra de ruptura |
| **Extreme** | Close de la barra de ruptura | Close de la barra de ruptura |

**C) Calcular `confirmLvl`** de la nueva caja.

---

## 7. Live Update (cada tick)

Bloque que se ejecuta en **cada tick**, no solo en barras confirmadas.  Propósito puramente visual.

| Fase | Comportamiento |
|------|---------------|
| **BUILDING** | Borde derecho se extiende.  Top/bottom se expanden con la mecha actual (preview provisorio).  `confirmLvl` se recalcula. |
| **CONFIRMED** | Borde derecho se extiende.  Top/bottom **NO cambian** — caja congelada verticalmente. |

> Los valores del live update son provisionales.  La lógica real solo opera sobre barras confirmadas (`barstate.isconfirmed`).

---

## 8. Fórmulas

### Nivel de Confirmación

```
height = top - bottom

DIR_UP:   confirmLvl = top    - height * ratio
DIR_DOWN: confirmLvl = bottom + height * ratio
```

Con `ratio = 0.50`, el `confirmLvl` queda exactamente en el centro del rango: la mitad de la caja.

### Detección de Swing

Un swing es un extremo local en una ventana de `2 * lookback + 1` barras:

```
Swing Low:  low[lookback]  == MIN(low[0..2*lookback])
Swing High: high[lookback] == MAX(high[0..2*lookback])
```

Se detecta con retardo de `lookback` barras (inherente — necesitas ver lo que vino después para confirmar un pivot).

---

## 9. Flujo Visual Completo

```
Barra N: Swing low detectado
         → BUILDING, anchor = low[lb], top = bottom = anchor
         
Barra N+1..M: Mechas expanden top (DIR_UP)
               barsSince se resetea cada vez que high > bx_top
               
Barra M+1..M+lb: Sin expansión de borde
                  barsSince alcanza lookback → LOCKED
                  
Barra K: low <= confirmLvl (con lock activo)
         → CONFIRMED, línea vertical blanca
         → bx_retrace = low actual
         
Barra K+1..P: Precio oscila dentro de la caja
              bx_retrace rastrea el low más profundo
              
Barra P+1: high > bx_top  → BREAK UP (continuación)
           Caja vieja → BROKEN (gris)
           Nueva caja: anchor = bx_retrace, dir = DIR_UP
           
           ó
           
           low < bx_bottom → BREAK DOWN (reversión)
           Caja vieja → BROKEN (gris)
           Nueva caja: anchor = bx_top, dir = DIR_DOWN
```

---

## 10. Elementos Visuales

| Elemento | Descripción |
|----------|-------------|
| **Rectángulo (box)** | Zona de la caja.  Color según fase (púrpura/azul/gris). |
| **Línea punteada amarilla** | Nivel de `confirmLvl`.  El precio debe alcanzar esta línea para confirmar. |
| **Línea vertical blanca punteada** | Marca la barra exacta donde ocurrió la confirmación. |

---

## 11. Consideraciones Importantes

1. **Toda la lógica opera sobre barras confirmadas** (`barstate.isconfirmed`).  Esto evita que mechas intrabarra temporales disparen transiciones.

2. **No existe fase BUILDING → BROKEN**.  Toda caja debe confirmarse antes de poder romperse.

3. **Una caja no puede romperse durante BUILDING**.  Si el precio revierte violentamente antes de confirmar, la caja sigue en BUILDING hasta que (a) confirme y luego rompa, o (b) el script se reinicie.

4. **El retardo de `lookback` barras en la detección de swings es inherente** al concepto de pivot.  No es un bug — es lo que da certeza al punto de giro.

5. **El encadenamiento es infinito**: cada ruptura genera inmediatamente una nueva caja, sin pasar por PHASE_NONE.  Solo la primera caja del chart necesita esperar un swing desde NONE.
