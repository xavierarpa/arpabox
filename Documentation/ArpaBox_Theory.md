# Arpa Box Theory — Por qué funciona

## La lógica central

La estrategia no predice el mercado. **Filtra ruido hasta que la probabilidad está clara**, luego entra con riesgo mínimo. Cada regla tiene una razón mecánica.

---

## 1. MM500 — El filtro macro

La media móvil de 500 periodos captura **semanas o meses de comportamiento institucional**. Para que el precio esté consistentemente por encima de ella, se necesita compra sostenida de grandes actores (fondos, bancos, market makers).

En términos de teoría de la información, la MM500 reduce la entropía del resultado: pasar de 50/50 (máxima incertidumbre) a ~55/45 ya extrae ~0.007 bits de información por trade. Parece poco, pero esa fracción de bit es suficiente para que Kelly genere crecimiento compuesto positivo.

> Operar contra la MM500 es operar contra el flujo de capital mayor. No solo “cae la probabilidad”: matemáticamente, inviertes el signo de tu edge y Kelly te dice que no apuestes nada.

---

## 2. La Caja — Zonas de equilibrio

Después de un movimiento fuerte, el mercado **consolida**: los participantes negocian en un rango mientras se redistribuyen posiciones. Ese rango = caja.

La caja no es arbitraria. Es donde el mercado ha demostrado que **tanto compradores como vendedores tienen interés**. Los extremos (techo/suelo) son niveles donde uno de los dos ganó con fuerza.

---

## 3. El 50% — El punto de mayor liquidez

El centro de la caja es el nivel de **equilibrio percibido**. Aquí ocurren dos cosas:

- **Órdenes de mercado se acumulan**: los traders que compraron en el suelo colocan más compras si el precio retrocede a "precio justo".
- **Stop hunts terminan aquí**: los market makers mueven el precio hasta este nivel para recoger stops antes de continuar la tendencia.

El retroceso al 50% es el mercado **recargando energía** en dirección a la tendencia. Cuando rebota desde ahí, los que entraron en los extremos vuelven a empujar.

> Fibonacci 0.618 y 0.764 son retrocesos más profundos del mismo concepto. Más profundo = más energía acumulada = mejor R:R, pero solo si la estructura no se rompe.

---

## 4. SL en el extremo de la caja

Si el precio **cierra más allá del extremo**, la estructura que justificaba la entrada ya no existe. La tesis es inválida. Salir rápido es racional, no opcional.

La regla del **1% del capital** asegura que ninguna operación puede destruir la cuenta. Además:

$$\text{Lotaje} = \frac{\text{Capital} \times 0.01}{\text{SL en puntos} \times \text{valor por punto}}$$

SL físico pequeño → lotaje mayor → mismo riesgo, mayor beneficio potencial.

---

## 5. Horarios de alta liquidez

En las aperturas de Londres (09:00) y Nueva York (15:30), el volumen real aumenta:

- Los spreads se reducen → las entradas son más precisas.
- Los movimientos son **dirigidos por instituciones**, no por ruido especulativo.
- Fuera de estos horarios el mercado puede moverse aleatoriamente. La misma estructura puede fallar porque no hay volumen real que la respete.

---

## 6. Prohibido operar en 1M

En 1 minuto cada vela son 60 segundos de ruido. El spread alone puede representar el 50% del SL. El cerebro humano en esa velocidad toma decisiones emocionales, no racionales.

---

## 7. Mover SL a breakeven

Una vez el precio avanza, la tesis se está cumpliendo. Mover el SL a la entrada **convierte el trade en asimétrico puro**: pérdida máxima = 0, ganancia potencial abierta mientras la estructura se mantenga.

> Nota: la ganancia no es literalmente ilimitada. Está acotada por la duración de la tendencia, la volatilidad del instrumento y la formación de nuevas cajas. Pero la asimetría es real: el riesgo queda en cero y el potencial sigue activo.

---

## 8. Estrategia fragmentada (0.5 / 0.618 / 0.764)

Dividir el 1% de riesgo en 3 entradas escalonadas permite:

- Garantizar **al menos una entrada** si el precio solo toca el 0.5 y se va.
- Mejorar el **precio promedio** si el precio profundiza más.
- Reducir la pérdida total si la operación es negativa (solo las entradas tocadas sufren, las no tocadas no abren).

---

## Resumen lógico

| Regla | Razón |
|---|---|
| Solo a favor MM500 | Operar con el flujo institucional dominante |
| Caja del último máx/mín | Identificar zona de equilibrio activa |
| Entrada en el 50% | Mayor concentración de órdenes y liquidez |
| SL en extremo de caja | Si se rompe, la tesis es inválida |
| 1% de capital | Asimetría: pérdida controlada, ganancia potencial grande |
| Solo en apertura Londres/NY | Volumen real → movimientos con dirección |
| No 1M | Ruido > señal en timeframes extremadamente bajos |
| SL a BE cuando avanza | Convierte el trade en riesgo cero |
| Entradas fragmentadas | Asegura entrada mínima y mejora precio promedio |

---

> **La estrategia funciona porque espera que el mercado muestre su mano antes de entrar, entra donde más órdenes hay, y limita el daño a un porcentaje fijo del capital. No adivina. Confirma.**
>
> **Principio de fondo**: cada filtro del sistema (MM500, caja, horario, señal) reduce una fracción de la entropía del resultado. Ningún filtro individual es poderoso — pero la combinación condicional produce un edge suficiente para que, con Kelly fraccionario y suficientes trades, el crecimiento geométrico sea estadísticamente inevitable.
