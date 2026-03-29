# Kelly Criterion — Aplicado al Trading

> Extensión del Kelly clásico al mundo real: mercados financieros, forex, sizing de posiciones.
> Este documento conecta la teoría de Kelly con la operativa ArpaBox.

---

## 1. De apuestas binarias a trades reales

El Kelly clásico asume dos resultados: ganas o pierdes. Pero un trade tiene un resultado continuo. Hay varias formas de adaptar Kelly al trading.

### Modelo simplificado: Win/Loss con R:R fijo

Si tu sistema tiene:
- **Win rate** $W$ = probabilidad de que el trade sea ganador
- **R:R ratio** $R$ = (ganancia media) / (pérdida media)

Entonces el Kelly simplificado es:

$$f^* = \frac{W \cdot R - (1 - W)}{R} = \frac{W(R + 1) - 1}{R}$$

O equivalentemente:

$$\boxed{f^* = W - \frac{1 - W}{R}}$$

**Interpretación**: la fracción de capital a arriesgar por trade.

#### Ejemplo con ArpaBox

Supongamos que el sistema tiene:
- Win rate $W = 0.55$ (55% ganadoras)
- R:R medio $R = 2.0$ (ganas 2x lo que pierdes)

$$f^* = 0.55 - \frac{0.45}{2.0} = 0.55 - 0.225 = 0.325$$

Kelly dice arriesgar el **32.5% del capital por trade**. Pero esto es demasiado agresivo en la práctica. Aquí entra el Fractional Kelly.

---

## 2. Fractional Kelly (Kelly Fraccionario)

El Kelly completo maximiza el crecimiento pero a costa de **drawdowns enormes**. En la práctica:

$$f_{\text{real}} = k \cdot f^*$$

Donde $k$ es una fracción de reducción, típicamente:

| $k$ | Comportamiento |
|---|---|
| 1.0 | Kelly completo — máximo crecimiento, máximo drawdown |
| 0.5 | Half-Kelly — 75% del crecimiento, drawdown muy reducido |
| 0.25 | Quarter-Kelly — ~50% del crecimiento, drawdowns suaves |
| 0.1 | Ultra-conservador — crecimiento lento, casi sin dolor |

### ¿Por qué funciona el Half-Kelly?

La curva de $G$ (tasa de crecimiento) vs $f$ es **cóncava y suave** cerca del máximo. Esto significa:

- Apostar **la mitad** del Kelly te cuesta solo el **25% del crecimiento** (no el 50%)
- Apostar **el doble** del Kelly da crecimiento **cero** (equivale a no apostar)
- Apostar **más del doble** del Kelly da crecimiento **negativo** (pierdes dinero a largo plazo)

**Regla de oro**: Es mucho peor sobreestimar Kelly que subestimarlo.

### ArpaBox con Half-Kelly

Con el ejemplo anterior ($f^* = 0.325$):

$$f_{\text{real}} = 0.5 \times 0.325 = 0.1625 \approx 16\%$$

Esto sigue siendo agresivo. Tu regla del **1% del capital** equivale a un Kelly fraccionario con:

$$k = \frac{0.01}{0.325} = 0.031$$

Es un Kelly al **3%**, muy conservador. Esto tiene sentido si:
1. No estás 100% seguro de tus estadísticas ($W$ y $R$ son estimaciones)
2. La distribución real no es binaria (hay fat tails, slippage, etc.)
3. Prefieres sobrevivir a optimizar

---

## 3. Kelly con múltiples outcomes (resultado continuo)

Para distribuciones continuas de retornos, la versión generalizada es:

$$f^* = \frac{\mu - r_f}{\sigma^2}$$

Donde:
- $\mu$ = retorno esperado del trade
- $r_f$ = tasa libre de riesgo (en trading intradía, aproximadamente 0)
- $\sigma^2$ = varianza de los retornos

**Esta es la versión de Merton (1969) del Kelly para mercados continuos.**

### Interpretación para un sistema de trading

Si tu sistema produce trades con:
- Retorno esperado medio $\mu = 1.2\%$ por trade
- Desviación estándar $\sigma = 3\%$

$$f^* = \frac{0.012}{0.03^2} = \frac{0.012}{0.0009} = 13.3$$

Esto significaría apalancarse 13.3x. Pero necesitas ajustar por:
- Distribución no-normal (fat tails)
- Costes de transacción
- Incertidumbre en las estimaciones

---

## 4. El problema de la estimación

Kelly requiere conocer las probabilidades reales. En un casino, las probabilidades son exactas. En el trading, **todas son estimaciones**.

### Impacto del error en la estimación

| Si crees que tu edge es... | Pero en realidad es... | Consecuencia |
|---|---|---|
| 10% | 10% | Óptimo |
| 10% | 5% | Apuestas el doble del Kelly real → crecimiento ~0 |
| 10% | 2% | Apuestas 5x Kelly real → **pierdes dinero** |
| 10% | -1% | No tienes edge → ruina segura |

**Por eso el Kelly fraccionario es imprescindible en la práctica.** No porque seas cobarde, sino porque tus estimaciones siempre tienen error.

### ¿Cuántos trades necesitas para estimar tu edge?

Para estimar un win rate del 55% con un margen de error de ±5% (intervalo de confianza del 95%):

$$n \geq \left(\frac{z_{\alpha/2}}{E}\right)^2 \cdot p(1-p) = \left(\frac{1.96}{0.05}\right)^2 \cdot 0.55 \cdot 0.45 \approx 380 \text{ trades}$$

**Necesitas ~400 trades para estar razonablemente seguro de tu win rate.** Con menos, estás adivinando.

---

## 5. Kelly para la estrategia fragmentada de ArpaBox

Tu sistema divide la entrada en 3 niveles (0.5, 0.618, 0.764). Esto cambia el cálculo de Kelly porque:

1. **No todos los niveles se activan**: si el precio solo toca 0.5, solo 1/3 de la posición se abre.
2. **El precio promedio varía**: más niveles activados = mejor precio pero demuestra más presión contraria.
3. **Cada nivel tiene diferente probabilidad de activación**.

### Modelo de Kelly fragmentado

Sea:
- $p_1$ = probabilidad de que el precio toque 0.5 y rebote (trade ganador nivel 1)
- $p_2$ = probabilidad de que toque 0.618 (se activan niveles 1 y 2)
- $p_3$ = probabilidad de que toque 0.764 (se activan los 3 niveles)
- $p_L$ = probabilidad de pérdida (cierra más allá del extremo de la caja)

El riesgo en cada escenario es diferente, y la ganancia también. El Kelly óptimo se calcula maximizando:

$$G = p_1 \log(1 + r_1 f) + p_2 \log(1 + r_2 f) + p_3 \log(1 + r_3 f) + p_L \log(1 - f)$$

Donde $r_i$ es el retorno en cada escenario. En la práctica, se resuelve numéricamente.

---

## 6. Multi-asset Kelly (Kelly de portafolio)

Si operas múltiples pares/activos simultáneamente, el Kelly generalizado para $n$ activos es:

$$\vec{f}^* = \Sigma^{-1} \vec{\mu}$$

Donde:
- $\vec{f}^*$ = vector de fracciones óptimas para cada activo
- $\Sigma^{-1}$ = inversa de la matriz de covarianza de los retornos
- $\vec{\mu}$ = vector de retornos esperados

**Activos correlacionados reducen la fracción óptima de cada uno.** Si operas EUR/USD y GBP/USD (correlación ~0.85), el Kelly combinado es mucho menor que la suma de los Kelly individuales.

---

## 7. Conexión con tu regla del 1%

Tu regla del 1% no es arbitraria. Es una implementación conservadora de Kelly que:

1. **Protege contra error de estimación** — con Kelly fraccionario al ~3%
2. **Asegura supervivencia** — necesitas ~100 pérdidas consecutivas para perder todo
3. **Permite drawdowns recuperables** — con 10 pérdidas seguidas pierdes ~10%, recuperable con ~11% de ganancia

### Cuándo podría tener sentido ajustar

| Condición | Posible ajuste |
|---|---|
| Win rate muy alto verificado (>65% en 500+ trades) | Subir a 1.5-2% |
| Win rate bajo o no verificado | Mantener o bajar a 0.5% |
| R:R muy alto (>3:1) | Considerar subir ligeramente |
| Trades correlacionados (mismo par, misma sesión) | Reducir a 0.5% por trade |
| Drawdown actual >15% | Reducir temporalmente |

---

## 8. Fórmulas de referencia rápida para ArpaBox

### Kelly simplificado (binario)

$$f^* = W - \frac{1-W}{R}$$

### Lotaje con Kelly fraccionario

$$\text{Lotaje} = \frac{\text{Capital} \times f_{\text{real}}}{\text{SL (puntos)} \times \text{Valor por punto}}$$

Donde $f_{\text{real}} = k \cdot f^*$ y $k$ típicamente entre 0.03 y 0.5.

### Crecimiento esperado a largo plazo

$$\text{Capital}_n = \text{Capital}_0 \cdot e^{n \cdot G}$$

Donde $G$ es el gain de Kelly y $n$ el número de trades.

### Trades necesarios para duplicar capital (a Kelly óptimo)

$$n_{\times 2} = \frac{\ln 2}{G}$$

Para $G = 0.029$ (moneda 60/40): $n_{\times 2} \approx 24$ trades. Para un sistema con $G = 0.005$: $n_{\times 2} \approx 139$ trades.

---

## 9. Resumen: qué te dice Kelly que no te dice el sentido común

1. **El size importa tanto como la dirección.** Acertar la dirección con size incorrecto puede perder dinero.
2. **Más del doble de Kelly es peor que no apostar.** El exceso de confianza es letal.
3. **Mismo edge, diferente riesgo = diferente apuesta.** Edge no determina size; edge/odds sí.
4. **La varianza mata.** Dos sistemas con mismo EV pero diferente varianza requieren sizes radicalmente diferentes.
5. **Tus estimaciones tienen error.** Usa siempre Kelly fraccionario.
6. **La curva de G es asimétrica cerca del óptimo.** Apostar la mitad de Kelly cuesta ~25% de crecimiento. Apostar el doble cuesta el 100%. El coste de subestimar es lineal; el de sobreestimar es cuadrático. Ante la duda, apuesta menos.
