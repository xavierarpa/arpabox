# Varianza, Volatilidad y Distribuciones en Trading

> La varianza es lo que separa la teoría de lo que ocurre en tu cuenta real.

---

## 1. Varianza y Desviación Estándar

### Varianza de un sistema de trading

Para $n$ trades con retornos $r_1, r_2, \ldots, r_n$:

$$\bar{r} = \frac{1}{n} \sum_{i=1}^{n} r_i$$

$$\sigma^2 = \frac{1}{n-1} \sum_{i=1}^{n} (r_i - \bar{r})^2$$

$$\sigma = \sqrt{\sigma^2}$$

Donde $\sigma$ es la **desviación estándar** = cuánto varían los retornos respecto a la media.

### ¿Por qué importa?

Dos sistemas pueden tener el mismo EV pero varianza radicalmente distinta:

| Sistema | EV por trade | σ por trade | Experiencia |
|---|---|---|---|
| A | +$50 | $80 | Montaña rusa, rachas fuertes, difícil de operar |
| B | +$50 | $20 | Curva suave, confianza alta, fácil de seguir |

Ambos ganan lo mismo a largo plazo, pero Sistema B es **infinitamente más operable** porque:
1. Necesitas menos trades para que el edge se manifieste
2. Los drawdowns son menores
3. El Kelly óptimo es mayor (puedes arriesgar más por trade)

---

## 2. Varianza en sistemas binarios (ArpaBox)

Para un sistema con win rate $W$, ganancia fija $G$ y pérdida fija $L$:

$$E[r] = W \cdot G - (1-W) \cdot L$$

$$\sigma^2 = W \cdot (G - E[r])^2 + (1-W) \cdot (-L - E[r])^2$$

Simplificando para R:R = $G/L$:

$$\sigma^2 = W(1-W)(G + L)^2$$

**La varianza es máxima cuando $W = 0.5$ y mínima cuando $W$ está cerca de 0 o 1.** Pero como necesitamos $W > 0.5$ para tener edge, en la práctica la varianza es alta.

### Ejemplo ArpaBox

Con $W = 0.55$, $R = 2:1$, riesgo = $100:

- $G = 200$, $L = 100$, $E[r] = 0.55 \times 200 - 0.45 \times 100 = +65$
- $\sigma^2 = 0.55 \times 0.45 \times (200 + 100)^2 = 0.2475 \times 90000 = 22275$
- $\sigma = 149.25$

**La desviación estándar ($149) es más del doble del EV ($65).** Esto es normal. Es por eso que rachas perdedoras son inevitables.

---

## 3. El Ratio Varianza/Edge²

Un ratio clave para evaluar la "operabilidad" de un sistema:

$$\text{Trades para 95\% confianza de estar en positivo} \approx \left(\frac{1.96 \sigma}{E}\right)^2$$

Para ArpaBox: $(1.96 \times 149 / 65)^2 \approx (4.49)^2 \approx 20$ trades. Con 20 trades, tienes ~95% de probabilidad de estar en positivo. Esto es bastante bueno.

Si la varianza fuera el doble: necesitarías ~80 trades. Si fuera 5x: ~500 trades.

---

## 4. Volatilidad del mercado

### Volatilidad histórica

$$\sigma_{\text{hist}} = \sigma(\ln r_t) \cdot \sqrt{T}$$

Donde $r_t = P_t / P_{t-1}$ y $T$ = factor de anualización (252 para trading days, o el timeframe correspondiente).

### ATR (Average True Range)

Medida práctica de volatilidad intradía:

$$\text{TR}_t = \max\left(H_t - L_t,\; |H_t - C_{t-1}|,\; |L_t - C_{t-1}|\right)$$

$$\text{ATR}(n) = \frac{1}{n} \sum_{i=1}^{n} \text{TR}_i$$

**Uso**: el ATR te dice el movimiento "normal" de un activo. Si tu SL es menor que 0.5 ATR, será alcanzado por ruido normal. Si es mayor que 2 ATR, estás dejando dinero en la mesa.

**Regla heurística para SL**:
- Mínimo: 0.5 × ATR del timeframe de entrada
- Ideal: 1.0 – 1.5 × ATR
- Máximo: 2.5 × ATR

> En ArpaBox, el SL está en el extremo de la caja, que naturalmente tiende a estar entre 1.0-2.0× ATR del timeframe de la caja. Si el SL resulta ser < 0.5 ATR, la caja es demasiado pequeña (ruido). Si es > 2.5 ATR, la caja es demasiado grande (el R:R se deteriora).

---

## 5. Distribuciones relevantes para trading

### 5.1 Distribución Normal (Gaussiana)

$$f(x) = \frac{1}{\sigma\sqrt{2\pi}} e^{-\frac{(x-\mu)^2}{2\sigma^2}}$$

**Propiedades**:
- 68% de datos dentro de ±1σ
- 95% dentro de ±2σ
- 99.7% dentro de ±3σ

**Problema**: los retornos del mercado **NO** son normales. Tienen fat tails.

### 5.2 Distribución Log-Normal

Si $\ln X \sim \mathcal{N}(\mu, \sigma^2)$, entonces $X$ es log-normal.

Los precios de activos se modelan frecuentemente como log-normales (modelo de Black-Scholes). Esto implica que los **retornos logarítmicos** son normales.

### 5.3 Fat Tails (Distribuciones de colas pesadas)

En la realidad, los mercados exhiben:
- **Leptocurtosis**: más eventos en los extremos de lo que predice la normal
- **Skewness**: asimetría en la distribución

Eventos que la distribución normal dice que son "imposibles":

| Evento | Prob. normal | Frecuencia real |
|---|---|---|
| Movimiento de 3σ | 1 en 370 | ~1 en 50 |
| Movimiento de 4σ | 1 en 31,574 | ~1 en 500 |
| Movimiento de 5σ | 1 en 3.4M | ~1 en 5,000 |
| Movimiento de 10σ | 1 en 10^23 | Ha ocurrido varias veces |

**Black Monday (1987)**: caída del 22% en un día = movimiento de ~25σ. Probabilidad normal: 10^{-135}. Pero ocurrió.

### 5.4 Distribución de Pareto / Power Law

Muchos fenómenos de mercado siguen leyes de potencia:

$$P(X > x) \sim x^{-\alpha}$$

Donde $\alpha$ (tail index) determina qué tan "pesadas" son las colas:
- $\alpha > 3$: varianza finita, se comporta casi como normal
- $2 < \alpha < 3$: varianza finita pero convergencia lenta
- $\alpha < 2$: varianza infinita, la media muestral no converge

Los mercados financieros tienen $\alpha \approx 3$ típicamente, lo cual está justo en el borde.

---

## 6. Implicaciones para ArpaBox

### 6.1 Tu SL te protege de fat tails

Al tener un SL fijo en el extremo de la caja, **truncas la distribución de pérdidas**. No importa si hay un movimiento de 10σ: tu pérdida máxima es el SL (+ slippage).

Pero el slippage en eventos extremos puede ser significativo:
- Gaps: el precio puede abrir más allá de tu SL
- Liquidez: durante flash crashes, no hay contrapartida

**Por eso el 1% de riesgo es conservador**: incluso con slippage del 50% sobre tu SL, la pérdida real sería 1.5%.

### 6.2 Tus ganancias pueden beneficiarse de fat tails

Si dejas correr ganadores (opción pro-tendencia), capturas los movimientos de cola positivos. Esto crea una distribución asimétrica a tu favor:
- Pérdidas: truncadas por SL → cola izquierda cortada
- Ganancias: libres → cola derecha intacta

**Esta asimetría artificialmente creada es el fundamento de un buen sistema de trading.**

---

## 7. Coefficient of Variation (CV)

$$\text{CV} = \frac{\sigma}{|\mu|}$$

Mide cuánta varianza tienes por unidad de retorno. Es como un "Sharpe Ratio" simplificado.

| CV | Interpretación |
|---|---|
| < 1 | Señal fuerte, poca varianza relativa al retorno |
| 1 – 3 | Normal para trading |
| > 3 | Mucha varianza para el retorno que generas |
| > 5 | Básicamente estas jugando a la lotería |

---

## 8. Autocorrelación de retornos

¿Los retornos de tus trades son independientes? Si no lo son, las fórmulas de varianza cambian.

**Autocorrelación positiva** (racha de ganadores → más ganadores): la varianza real es **mayor** que la calculada asumiendo independencia.

**Autocorrelación negativa** (ganador → perdedor): la varianza real es **menor**.

Para verificar:

$$\rho_k = \frac{\sum_{i=1}^{n-k}(r_i - \bar{r})(r_{i+k} - \bar{r})}{\sum_{i=1}^{n}(r_i - \bar{r})^2}$$

Si $|\rho_1| > 2/\sqrt{n}$, la autocorrelación es significativa. Si la hay, debes ajustar:
- El Kelly (reducirlo si autocorrelación positiva)
- Las estimaciones de drawdown (serán peores de lo calculado)
- Tu psicología (las rachas serán más largas de lo "normal")
