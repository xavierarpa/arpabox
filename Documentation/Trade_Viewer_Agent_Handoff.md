# Trade Viewer — Handoff detallado para nuevo agente

**Proyecto:** ArpaBox  
**Fecha:** 2026-04-07  
**Archivo principal a modificar:** `Platforms/core/arpabox/backtest/visualize.py`

---

## 1. Objetivo de esta tarea

El `Trade Viewer` ya funciona bastante bien, pero ahora hay que dar el siguiente salto y acercarlo más a la experiencia de TradingView.

### Peticiones explícitas del usuario

1. **El botón de screenshot debe incluir también los dibujos** hechos sobre el gráfico.
   - Ahora mismo **solo exporta el chart base**.
   - Los dibujos del overlay no salen en la imagen.

2. **Crear una capa / panel de "Object Hierarchy"**
   - Debe listar cada dibujo creado.
   - Cada item necesita:
     - botón de **ojo** para mostrar/ocultar
     - botón de **papelera** para borrar
   - Debe existir también un botón global de **ocultar/mostrar todos los dibujos**.

3. **Mover las herramientas a un panel vertical izquierdo**, inspirado en TradingView.
   - El usuario adjuntó referencias visuales muy claras.
   - No hace falta clonar TradingView al 100%, pero sí acercarse a su lógica visual.

4. Esta es una tarea **larga** y el usuario pidió un enfoque **muy pensado, paso a paso**.

---

## 2. Estado actual del Trade Viewer

### Ya implementado

- `lightweight-charts` para el gráfico principal.
- Velas en **modo B&W**.
- Navegación entre trades (`Prev`, `Next`, `Fit Trade`, `Fit All`).
- Herramientas de dibujo básicas:
  - `hline`
  - `box`
  - `trendline`
- Overlay de dibujo en canvas separado: `#tvDrawCanvas`
- Screenshot button visible en toolbar superior.
- Gráfico experimental `MAE vs MFE Scatter`.

### Fixes ya resueltos que NO hay que romper

#### Altura del chart
Se corrigió un bug importante donde el chart ocupaba solo media altura.

La clave fue esta regla CSS:

```css
#tradeViewerChart canvas { max-height: none !important; }
```

**No revertir esto.**

#### B&W candlesticks
Las velas ya están en blanco/negro. Mantener este estilo salvo que el usuario pida otra cosa.

---

## 3. Problema real del screenshot

### Root cause
La función actual hace esto:

```js
function tvScreenshot() {
  if (!tvChart) return;
  const canvas = tvChart.takeScreenshot();
  ...
}
```

`tvChart.takeScreenshot()` **solo captura el contenido del chart de lightweight-charts**.

Los dibujos personalizados (`box`, `trendline`, etc.) no pertenecen al chart base; se renderizan encima en otro canvas:

```js
let tvDrawCanvas = null;
let tvDrawCtx = null;
```

Por eso el screenshot sale incompleto.

### Solución correcta
Hay que **componer ambas capas** en un canvas final:

1. capturar el base chart con `tvChart.takeScreenshot()`
2. superponer `tvDrawCanvas`
3. exportar el canvas combinado a PNG

### Implementación sugerida

```js
function tvScreenshot() {
  if (!tvChart) return;

  const baseCanvas = tvChart.takeScreenshot();
  const out = document.createElement('canvas');
  out.width = baseCanvas.width;
  out.height = baseCanvas.height;

  const ctx = out.getContext('2d');
  ctx.drawImage(baseCanvas, 0, 0);

  if (tvDrawCanvas) {
    // tvDrawCanvas ya está en devicePixelRatio, así que dibujarlo usando sus dimensiones reales
    ctx.drawImage(tvDrawCanvas, 0, 0, out.width, out.height);
  }

  const link = document.createElement('a');
  const sel = document.getElementById('tvSelect');
  const tradeName = sel && sel.selectedIndex >= 0
    ? sel.options[sel.selectedIndex].text.replace(/[^a-zA-Z0-9_-]/g, '_')
    : 'trade';

  link.download = 'ArpaBox_' + tradeName + '.png';
  link.href = out.toDataURL('image/png');
  link.click();
}
```

> Importante: probar que la exportación también mantiene el tamaño correcto en pantallas HiDPI.

---

## 4. Arquitectura actual de dibujos

Actualmente existe una implementación simple basada en estas variables globales:

```js
let tvDrawTool = null;
let tvDrawings = [];
let tvCustomPriceLines = [];
let tvDrawCanvas = null;
let tvDrawCtx = null;
let tvDrawStart = null;
let tvDrawPreview = null;
```

### Funciones actuales relevantes

- `tvInitDrawTools()`
- `tvSetDrawTool(tool)`
- `tvHandleDrawClick(param)`
- `tvHandleDrawMove(param)`
- `tvRedrawAll()`
- `tvDrawBox(...)`
- `tvDrawLine(...)`
- `tvUndoDrawing()`
- `tvClearDrawings()`

### Limitación actual
`tvDrawings` es solo un array plano de objetos sin sistema de gestión:

- no tienen `id`
- no tienen `name`
- no tienen `visible`
- no tienen `locked`
- no tienen `selected`
- no existe panel de capas
- no hay persistencia por trade más allá del render temporal

---

## 5. Objetivo de la nueva arquitectura: Object Hierarchy

Hay que evolucionar `tvDrawings` hacia un sistema de objetos gestionables.

### Estructura recomendada por dibujo

```js
{
  id: 'obj_1',
  type: 'trendline', // hline | box | trendline | text | fib | measure
  name: 'Trendline 1',
  visible: true,
  locked: false,
  selected: false,
  tradeIndex: 3,
  points: {
    time1: ...,
    price1: ...,
    time2: ...,
    price2: ...,
    price: ...
  },
  style: {
    color: '#f59e0b',
    lineWidth: 2,
    lineStyle: 'solid'
  },
  runtime: {
    priceLine: null
  }
}
```

### Recomendación clave
**Persistir los dibujos por trade**:

```js
let tvDrawingIdSeq = 1;
let tvDrawingsByTrade = {};
```

Y exponer helper:

```js
function tvGetCurrentDrawings() {
  if (tvCurrentIdx < 0) return [];
  if (!tvDrawingsByTrade[tvCurrentIdx]) tvDrawingsByTrade[tvCurrentIdx] = [];
  return tvDrawingsByTrade[tvCurrentIdx];
}
```

Así, al cambiar de trade, cada uno conserva sus anotaciones.

---

## 6. Qué debe hacer el panel `Object Hierarchy`

### Requisitos funcionales

Por cada objeto listado:

- mostrar icono según tipo
  - `―` hline
  - `▭` box
  - `／` trendline
  - luego se podrán añadir `Fib`, `Text`, etc.
- mostrar nombre editable o autogenerado
- botón `👁` para mostrar/ocultar
- botón `🗑` para borrar
- opcional `🔒` para bloquear edición futura

### Requisitos globales

- botón **Hide all / Show all**
- botón **Delete all**
- reflejar en tiempo real los cambios al crear/borrar dibujos
- si se selecciona otro trade, mostrar solo los objetos de ese trade

### UI sugerida

```html
<div class="tv-objects-panel" id="tvObjectsPanel">
  <div class="tv-objects-header">
    <span>Object Hierarchy</span>
    <div class="tv-objects-actions">
      <button onclick="tvToggleAllDrawings()">👁</button>
      <button onclick="tvClearDrawings()">🗑</button>
    </div>
  </div>
  <div class="tv-objects-list" id="tvObjectsList"></div>
</div>
```

### Render sugerido
Crear una función central:

```js
function tvRenderObjectsPanel() {
  const host = document.getElementById('tvObjectsList');
  if (!host) return;

  const drawings = tvGetCurrentDrawings();
  if (!drawings.length) {
    host.innerHTML = '<div class="tv-obj-empty">No drawings yet</div>';
    return;
  }

  host.innerHTML = drawings.map(d => `
    <div class="tv-obj-row ${d.selected ? 'selected' : ''}">
      <span class="tv-obj-type">${tvIconForType(d.type)}</span>
      <span class="tv-obj-name">${d.name}</span>
      <button onclick="tvToggleDrawingVisibility('${d.id}')">${d.visible ? '👁' : '🚫'}</button>
      <button onclick="tvDeleteDrawing('${d.id}')">🗑</button>
    </div>
  `).join('');
}
```

---

## 7. Botón global de ojo

El usuario lo pidió explícitamente.

### Comportamiento esperado
- si hay dibujos visibles → ocultar todos
- si todos están ocultos → mostrar todos

### Función sugerida

```js
function tvToggleAllDrawings() {
  const drawings = tvGetCurrentDrawings();
  if (!drawings.length) return;

  const anyVisible = drawings.some(d => d.visible !== false);
  drawings.forEach(d => {
    d.visible = !anyVisible;
  });

  tvSyncPriceLines();
  tvRedrawAll();
  tvRenderObjectsPanel();
}
```

---

## 8. Barra izquierda estilo TradingView

## Importante
No intentar clonar 1:1 todo TradingView de una sola vez. Sería demasiado grande.

### Enfoque correcto
Crear primero una **barra izquierda MVP**, inspirada en TradingView.

### Tools mínimas recomendadas para la primera fase

#### Grupo Lines
- `Cursor / Select`
- `Trendline`
- `Horizontal line`

#### Grupo Shapes
- `Rectangle / Box`

#### Grupo Text
- placeholder futuro (`Text`, `Note`)

#### Grupo Measure
- placeholder futuro (`Measure`)

#### Grupo Fib
- placeholder futuro (`Fib retracement`)

### Layout sugerido

```html
<div class="tv-workspace">
  <div class="tv-left-rail" id="tvLeftRail">
    <button class="tv-tool-btn" data-tool="select">✛</button>
    <button class="tv-tool-btn" data-tool="trendline">／</button>
    <button class="tv-tool-btn" data-tool="hline">―</button>
    <button class="tv-tool-btn" data-tool="box">▭</button>
    <button class="tv-tool-btn" data-tool="screenshot">📷</button>
  </div>

  <div class="tv-main-area">
    <!-- toolbar superior + chart -->
  </div>

  <aside class="tv-objects-panel">
    <!-- Object Hierarchy -->
  </aside>
</div>
```

### Notas de UX
- La barra izquierda puede ser compacta, vertical y oscura.
- Los botones deben tener estado `active`.
- La toolbar superior actual puede quedarse como apoyo mientras se hace la transición.

---

## 9. Recomendación de implementación por fases

## Fase 1 — Fundación sólida (hacer sí o sí)

### Objetivos
- arreglar screenshot con drawings
- crear `Object Hierarchy`
- añadir `hide/show all`
- mantener las herramientas actuales funcionando

### Entregables
- screenshot correcto
- lista de objetos visible
- toggle por objeto
- delete por objeto
- toggle global

---

## Fase 2 — Reorganización visual

### Objetivos
- mover herramientas a una barra vertical izquierda
- mantener o simplificar la toolbar superior
- mejorar la sensación tipo TradingView

### Entregables
- left rail funcional
- icons/buttons agrupados
- selected tool visible claramente

---

## Fase 3 — Herramientas nuevas de alto valor

### Prioridad alta para ArpaBox
1. `Fib retracement`
2. `Measure tool`
3. `Text / Note`

### Por qué
Son herramientas más útiles que emojis, patrones exóticos o decenas de opciones estilo TV.

El usuario está orientado a análisis real de trading, no a decoración.

---

## 10. Qué NO hacer ahora

Para no desbordar la tarea, evitar por ahora:

- copiar todas las herramientas de TV
- emojis / stickers / ideas / posts
- Elliott / Gann / patrones avanzados
- edición compleja con drag handles completos desde el primer sprint

Primero construir una base robusta.

---

## 11. Consideraciones técnicas importantes

### A. `hline` no se dibuja igual que `box` y `trendline`
Las líneas horizontales usan `createPriceLine()` del propio chart.

Eso significa que al implementar visibilidad/ocultación habrá que sincronizarlas correctamente.

### Recomendación
No confiar solo en `runtime.priceLine` para la persistencia. Mejor:

- guardar los datos base del objeto
- recrear las `priceLines` visibles cuando haga falta

Crear algo como:

```js
function tvSyncPriceLines() {
  // remove old runtime priceLines
  // recreate only visible hlines
}
```

### B. Persistencia por trade
Si el usuario cambia de trade, los dibujos de ese trade deben seguir ahí al volver.

### C. Mantener el overlay canvas
El sistema actual con `#tvDrawCanvas` es correcto para `box` y `trendline`. No conviene tirarlo.

### D. No romper el responsive
Seguir usando:

- `ResizeObserver`
- `tvSizeDrawCanvas()`
- `tvRedrawAll()`

---

## 12. Orden exacto recomendado para el agente

### Paso 1
Corregir `tvScreenshot()` para combinar:
- `tvChart.takeScreenshot()`
- `tvDrawCanvas`

### Paso 2
Crear el modelo de objeto:
- `id`
- `name`
- `visible`
- `type`
- `style`
- `tradeIndex`

### Paso 3
Sustituir el uso plano de `tvDrawings` por un acceso por trade.

### Paso 4
Añadir `Object Hierarchy` al layout del `Trade Viewer`.

### Paso 5
Añadir:
- `tvRenderObjectsPanel()`
- `tvToggleDrawingVisibility(id)`
- `tvDeleteDrawing(id)`
- `tvToggleAllDrawings()`

### Paso 6
Mover o duplicar las tools a una barra izquierda visualmente mejor.

### Paso 7
Verificar que siguen funcionando:
- `Prev / Next`
- `Fit Trade / Fit All`
- `B&W candles`
- boxes primitivas
- chart height correcto

---

## 13. Checklist de aceptación

La tarea se considerará bien resuelta si se cumple esto:

- [ ] El screenshot incluye los dibujos del usuario
- [ ] Existe panel `Object Hierarchy`
- [ ] Cada dibujo se lista en el panel
- [ ] Cada dibujo tiene `ojo` y `papelera`
- [ ] Existe `hide/show all`
- [ ] Las tools aparecen en barra izquierda o en transición hacia ese formato
- [ ] No se rompe el render del Trade Viewer
- [ ] No reaparece el bug de altura del chart
- [ ] Los dibujos siguen viéndose correctamente tras cambiar de trade y volver

---

## 14. Cómo verificar localmente

### Comando de prueba

```powershell
cd "C:\Users\Xavier Arpa\dev\arpabox\Platforms\Etoro"
python -m tools bot backtest --engine structure --period OneMinute --count 1000 --capital 10000 --risk-pct 0.01 --max-trades 3 --session extended --no-cache
```

Luego abrir el `charts.html` generado en:

```text
Logs/Etoro/backtest/<run>/charts.html
```

### Validaciones manuales

1. Seleccionar un trade
2. Dibujar una línea y una caja
3. Pulsar screenshot
4. Confirmar que salen en el PNG
5. Abrir/cerrar el ojo de un objeto
6. Borrar un objeto
7. Usar `hide/show all`
8. Cambiar de trade y volver

---

## 15. Resumen ejecutivo para el agente

### Qué hacer primero
**No empezar por clonar la barra izquierda completa.**

Empieza por:
1. screenshot correcto
2. object hierarchy
3. show/hide all

### Qué hacer después
4. left toolbar tipo TradingView
5. nuevas herramientas relevantes (`Fib`, `Measure`, `Text`)

### Filosofía correcta
- priorizar utilidad real para análisis ArpaBox
- no sobrecargar de features decorativas
- construir una base sólida antes de escalar

---

## 16. Nota final

El usuario ha mostrado bastante sensibilidad con los bugs visuales del `Trade Viewer`, especialmente con:

- altura del chart
- legibilidad
- fidelidad a la UX de TradingView

Por tanto, cualquier cambio debe probarse visualmente con cuidado y evitar regresiones de layout.
