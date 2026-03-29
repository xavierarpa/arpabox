# Procesos Estocásticos y Random Walks en Mercados

> El mercado como máquina probabilística: qué modelos existen, cuándo aplican, y dónde fallan.

---

## 1. Random Walk

Un **random walk** es un proceso donde cada paso es aleatorio e independiente del anterior.

### Random Walk aritmético

$$P_{t+1} = P_t + \epsilon_t, \quad \epsilon_t \sim \mathcal{N}(0, \sigma^2)$$

**Problema**: permite precios negativos.

### Random Walk geométrico (GBM)

$$\frac{dP}{P} = \mu \, dt + \sigma \, dW_t$$

O en forma discreta:

$$P_{t+1} = P_t \cdot e^{(\mu - \sigma^2/2)\Delta t + \sigma\sqrt{\Delta t} \cdot Z_t}$$

Donde $Z_t \sim \mathcal{N}(0, 1)$.

**Este es el modelo estándar** (Black-Scholes). Implica:
- Los **retornos logarítmicos** son normales
- Los precios son siempre positivos
- La volatilidad es constante

### Hipótesis del Mercado Eficiente (EMH)

Si el mercado es eficiente, los precios siguen un random walk y **no hay edge posible** porque toda la información está ya incorporada en el precio.

**Realidad**: la EMH es aproximadamente correcta para mercados muy líquidos y horizontes largos. Pero hay desviaciones sistemáticas:
- **Momentum**: los activos que subieron tienden a seguir subiendo (sobre horizontes de semanas a meses)
- **Mean reversion**: en horizontes cortos (intradía), hay cierta reversión
- **Microestructura**: la liquidez, el spread, y el order flow crean patrones explotables

**Tu sistema ArpaBox opera precisamente en las fisuras de la EMH**: zonas donde la microestructura (cajas, liquidez en el 50%) crea ineficiencias temporales.

---

## 2. Martingalas

Un proceso $X_t$ es una **martingala** si:

$$E[X_{t+1} | X_1, \ldots, X_t] = X_t$$

**Interpretación**: la mejor predicción del próximo valor es el valor actual. No hay tendencia.

### ¿El mercado es una martingala?

- **Precios**: aproximadamente sí, a corto plazo
- **Precios ajustados por riesgo**: teóricamente sí (es la base de la valoración de derivados)
- **Tu equity curve**: NO debería ser una martingala — si tu sistema tiene edge, tu capital debería tener tendencia positiva

### Importancia para el sizing

Si tu equity curve es una martingala ($E[\text{siguiente capital}] = \text{capital actual}$), tu sistema NO tiene edge, y cualquier sizing (incluido Kelly) es irrelevante: el resultado a largo plazo es cero.

---

## 3. Procesos de Markov

Un proceso es **markoviano** si el futuro solo depende del presente, no del pasado:

$$P(X_{t+1} | X_t, X_{t-1}, \ldots, X_1) = P(X_{t+1} | X_t)$$

### ¿El mercado es markoviano?

Parcialmente. Si fuera perfectamente markoviano, el análisis técnico clásico (patrones de velas, etc.) no funcionaría, porque el pasado sería irrelevante.

Pero hay evidencia de efectos no-markovianos:
- **Volatility clustering**: períodos de alta volatilidad tienden a seguir a otros de alta volatilidad (modelo GARCH)
- **Autocorrelación de volatilidad**: la volatilidad tiene memoria larga
- **Autocorrelación de retornos**: débil pero a veces presente

**Tu caja es un concepto no-markoviano**: usa información del pasado (los extremos de la caja, la MM500) para condicionar la decisión actual.

---

## 4. Movimiento Browniano

El movimiento browniano $W_t$ es el random walk continuo fundamental:

Propiedades:
1. $W_0 = 0$
2. Los incrementos $W_{t+s} - W_t$ son independientes de $\{W_u : u \leq t\}$
3. $W_{t+s} - W_t \sim \mathcal{N}(0, s)$
4. Las trayectorias son continuas (pero no diferenciables en ningún punto)

### Scaling del browniano

$$\text{Var}(W_t - W_s) = |t - s|$$

La desviación estándar escala con $\sqrt{t}$, no con $t$. Esto tiene implicaciones enormes:

- Si la volatilidad diaria es 1%, la volatilidad **mensual** (~20 días) es $1\% \times \sqrt{20} \approx 4.5\%$, NO $20\%$
- Si el ATR de 15 minutos es 10 pips, el ATR diario NO es $10 \times 96 = 960$ pips sino $10 \times \sqrt{96} \approx 98$ pips

**Regla fundamental**: la volatilidad escala con $\sqrt{T}$ para procesos sin correlación. Si escala más rápido, hay momentum. Si escala más lento, hay mean reversion.

---

## 5. Volatility Clustering (GARCH)

La volatilidad del mercado NO es constante. Viene en clusters:

$$\sigma_t^2 = \omega + \alpha \epsilon_{t-1}^2 + \beta \sigma_{t-1}^2$$

Donde:
- $\omega$ = volatilidad base
- $\alpha$ = qué tan rápido reacciona a shocks recientes
- $\beta$ = persistencia de la volatilidad

**Valores típicos**: $\alpha \approx 0.05-0.15$, $\beta \approx 0.80-0.95$, $\alpha + \beta \approx 0.95-0.99$.

### Implicaciones para ArpaBox

1. **Después de un movimiento grande, espera más movimiento grande**: las cajas formadas después de alta volatilidad tenderán a tener más volatilidad. Ajusta expectativas de SL.

2. **Después de calma, espera calma**: las cajas en períodos de baja volatilidad serán más estrechas. El SL será más ajustado y el R:R potencialmente mejor.

3. **Las rupturas de caja durante alta volatilidad son más violentas**: usa slippage más amplio en tu cálculo.

---

## 6. Mean Reversion vs. Momentum

### Mean Reversion (reversión a la media)

El precio tiende a volver a un nivel "justo":

$$P_{t+1} - P_t = \theta(\mu - P_t) + \sigma \epsilon_t$$

Donde $\theta$ = velocidad de reversión, $\mu$ = media.

**Tu sistema explota mean reversion dentro de la caja**: el retroceso al 50% es literalmente reversión a la media de la caja.

### Momentum

El precio tiende a continuar en la misma dirección:

$$P_{t+1} - P_t = \alpha(P_t - P_{t-1}) + \sigma \epsilon_t$$

**Tu sistema también explota momentum**: la condición de operar a favor de la MM500 es apostar por la continuación del momentum macro.

### La dualidad

ArpaBox combina ambos:
- **Momentum a nivel macro** (MM500 → la tendencia continúa)
- **Mean reversion a nivel micro** (50% de la caja → el retroceso es temporal)

Esta combinación es más robusta que apostar solo por uno de los dos. En términos formales, el sistema explota la **descomposición multiescala** del precio: la señal de baja frecuencia (tendencia) se mantiene mientras la señal de alta frecuencia (retroceso) oscila alrededor de puntos de equilibrio conocidos (el 50% de la caja). Es la misma idea detrás de los filtros de Fourier o wavelets: separar componentes por escala temporal.

---

## 7. Colas pesadas y el modelo de Mandelbrot

Benoît Mandelbrot observó que los retornos de mercado tienen distribución **Lévy-estable** con colas más pesadas que la normal.

### Momentos finitos vs. infinitos

| Distribución | Varianza | Curtosis | Uso |
|---|---|---|---|
| Normal | Finita | 3 (mesocúrtica) | Modelo clásico |
| t-Student (ν > 2) | Finita | > 3 | Mejor para mercados |
| Lévy-estable (α < 2) | Infinita | No existe | Mandelbrot |
| Normal inversa gaussiana | Finita | > 3 | Ajuste financiero |

### Parámetro de cola (tail exponent)

Para retornos de mercado, el tail exponent $\alpha$ suele estar entre 2 y 5:

$$P(|r| > x) \sim x^{-\alpha}$$

Con $\alpha \approx 3$ para muchos mercados. Esto implica:
- La varianza existe (requiere $\alpha > 2$) pero converge lentamente
- La curtosis puede no existir (requiere $\alpha > 4$)
- Eventos extremos son **mucho** más frecuentes que lo predicho por la normal

---

## 8. Tiempo de primer pasaje

¿Cuánto tarda el precio en alcanzar un nivel determinado?

Para un browniano con drift $\mu$ y volatilidad $\sigma$, el tiempo esperado de primer pasaje al nivel $a$ es:

$$E[T_a] = \frac{a}{\mu} \quad \text{(si } \mu > 0 \text{ y } a > 0\text{)}$$

Y la distribución del tiempo es:

$$f_{T_a}(t) = \frac{|a|}{\sigma\sqrt{2\pi t^3}} \exp\left(-\frac{(a - \mu t)^2}{2\sigma^2 t}\right)$$

### Aplicación: tiempo en alcanzar SL o TP

Si tu TP está a $a$ pips y tu SL a $-b$ pips, con drift $\mu$ y volatilidad $\sigma$:

$$P(\text{TP antes que SL}) = \frac{1 - e^{-2\mu b/\sigma^2}}{e^{2\mu a/\sigma^2} - e^{-2\mu b/\sigma^2}}$$

Para $\mu = 0$ (sin drift):

$$P(\text{TP primero}) = \frac{b}{a + b}$$

**Si R:R = 2:1 ($a = 2b$) y sin drift**: $P(\text{TP}) = 1/3$. Necesitas edge (drift) para que el R:R alto funcione.

---

## 9. Implicaciones para la evaluación del sistema

| Propiedad del mercado | Impacto en ArpaBox | Acción |
|---|---|---|
| Volatility clustering | SL puede ser barrido en clusters | Considerar ATR variable |
| Fat tails | Slippage en eventos extremos | Mantener riesgo bajo (1%) |
| Mean reversion intradía | El 50% de la caja funciona | Es la base del sistema |
| Momentum macro | MM500 captura tendencia | Es la base del filtro direccional |
| Scaling de √t | Pasar de 15M a 4H multiplica la volatilidad por ~4, no por 16 | Ajustar expectativas entre timeframes |
