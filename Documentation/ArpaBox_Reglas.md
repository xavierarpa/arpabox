# Arpa Box — Reglas de Operativa

## Antes de abrir cualquier trade

- [ ] ¿Estoy en horario válido? → **09:00–10:00** (Londres) o **15:30–16:30** (Nueva York)
- [ ] ¿Hay noticias importantes próximas? (CPI, FOMC, Powell) → Si sí, **no operar**
- [ ] ¿Estoy en modo óptimo mentalmente? → Si no, **no operar**

---

## Paso 1 — Identificar la tendencia (4H → 1H → 15M)

### Jerarquía de timeframes

| Timeframe | Función |
|---|---|
| **4H** | Determinar la tendencia macro (MM500 + estructura de máximos/mínimos) |
| **1H** | Construir la caja y detectar niveles de entrada |
| **15M** | Confirmar el rechazo/señal de entrada con precisión |

1. Abre el par en **4H**. Localiza la **MM500**.
2. ¿El precio está **por encima**? → Solo **BUY**.  
   ¿El precio está **por debajo**? → Solo **SELL**.
3. Confirma que el precio lleva creando **máximos y mínimos en la misma dirección**.
4. Baja a **1H** para definir la caja. Baja a **15M** solo para confirmar la vela de rechazo.

> Si la tendencia no es clara → **no operar**.

---

## Paso 2 — Dibujar la Caja

1. Identifica el **último máximo relevante** y el **último mínimo relevante**.
2. Dibuja un rectángulo entre ambos extremos → esa es la **Caja**.
3. Marca el **nivel del 50%** (mitad vertical de la caja).
4. Añade niveles Fibonacci dentro de la caja: **0.5 / 0.618 / 0.764**.

---

## Paso 3 — Esperar la señal

Solo entras si ocurre una de estas dos:

### Señal A — Retroceso al 50% *(la principal)*
- El precio ha roto en dirección de la tendencia y ahora **retrocede hacia el 50%** de la caja.
- Esperas que el precio llegue a esa zona y muestre **rechazo**. Señales válidas de rechazo:

| Señal | Qué significa |
|---|---|
| **Vela con mecha larga** en el 50% | El precio intentó pasar pero fue rechazado con fuerza. La mecha muestra dónde estaban las órdenes. |
| **Vela envolvente** a favor de la tendencia | Una vela grande que "engulla" la vela anterior, indica que los compradores/vendedores tomaron control en esa zona. |
| **Pin bar / martillo** apuntando hacia la tendencia | Cola larga hacia el retroceso, cierre a favor. El mercado probó el nivel y lo rechazó. |
| **Cierre de vela fuera del 50%** tras haberlo tocado | El precio entró en la zona pero cerró por encima (BUY) o por debajo (SELL), mostrando que el nivel aguantó. |

> Lo que **no es** rechazo: el precio simplemente llega al 50% y se detiene sin reacción clara. Si no hay vela con estructura definida, **no entrar**. Esperar la siguiente vela.

### Señal B — Ruptura + cruce de MM
- El precio **rompe el extremo de la caja** en dirección de la tendencia **y** cruza la MM500.
- Ambas condiciones deben cumplirse. Una sola no basta.

> Si no ocurre ninguna señal → **no operar. Esperar la siguiente caja.**

---

## Paso 4 — Calcular el SL y el lotaje

1. El **SL va en el extremo opuesto de la caja** (suelo en BUY, techo en SELL).
2. Calcula la distancia en puntos entre tu entrada y el SL.
3. Calcula el lotaje para que esa distancia equivalga al **1% de tu capital**:

$$\text{Lotaje} = \frac{\text{Capital} \times 0.01}{\text{Puntos de SL} \times \text{valor por punto}}$$

> Nunca arriesgar más del 1%. Nunca.

---

## Paso 5 — Entrar

### Entrada simple
- Coloca la orden en el **50%** (Señal A) o en la ruptura confirmada (Señal B).

### Entrada fragmentada *(opcional, mayor precisión)*
Divide el 1% de riesgo en **3 órdenes** escalonadas:
- Orden 1 → en **0.5**
- Orden 2 → en **0.618**
- Orden 3 → en **0.764**

Si el precio solo toca el 0.5 y se va, tienes al menos una entrada. Si profundiza más, mejoras el precio promedio. Si ninguna entrada se activa, no hay pérdida.

> Si una vela **cierra más allá del 0.764** → entrada invalidada. Cancelar órdenes.

---

## Paso 6 — Gestión del trade

### Cuando el precio avanza a tu favor
1. **Mover SL a la entrada (breakeven)** → trade sin riesgo.
2. Cuando se forme una **nueva caja** → mover SL al extremo de esa nueva caja.

### Cuándo salir
- **Opción conservadora**: cerrar cuando el precio rompe el techo/suelo de la caja actual.
- **Opción pro-tendencia**: mantener abierto mientras la tendencia siga y la MM500 apoye. Salida automática por SL.

---

## Reglas que no se negocian

| Prohibido | Por qué |
|---|---|
| Operar contra la MM500 | Vas contra el flujo institucional |
| Operar fuera de horario | El movimiento no tiene volumen real |
| Operar en 1M | Ruido puro, decisiones emocionales |
| Rescatar operaciones malas | Una entrada mala debe cerrarse, no defenderse |
| Hacer más de 3 operaciones al día | Más operaciones = más errores, no más ganancias |
| Entrar sin señal A o B | Sin señal no hay ventaja estadística |

---

## Señales de cambio de tendencia *(dejar de operar en esa dirección)*

- El precio rompe el extremo de la última caja en dirección contraria.
- La MM500 se aplana o gira.
- Deja de crear máximos/mínimos en la misma dirección.

Cuando ocurre → **esperar nueva estructura antes de operar**.

---

## Invalidación inmediata del trade

Si alguna de estas condiciones ocurre **después de colocar las órdenes pero antes de que se ejecuten**, cancela todas:

- El precio **cierra más allá del 0.764** → la estructura de retroceso está rota.
- La **MM500 es cruzada en contra** (el precio pasa al otro lado de la MA en 4H).
- **Noticia de alto impacto** entra en ventana de 30 minutos.
- El **spread se dispara** por encima de 2× el spread normal del par.

> Cancelar no es perder. Es preservar capital para la siguiente oportunidad válida.
