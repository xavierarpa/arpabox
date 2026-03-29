# Desigualdades Fundamentales y Cotas Probabilísticas

> Las herramientas que te dicen "incluso en el peor caso, esto es lo máximo que puede pasar".

---

## 1. Desigualdad de Markov

Para una variable aleatoria $X \geq 0$:

$$P(X \geq a) \leq \frac{E[X]}{a}$$

**Uso**: cota superior grosera cuando solo conoces la media.

**Ejemplo**: si el drawdown medio es 5%, ¿cuál es la probabilidad de drawdown > 25%?

$$P(\text{DD} \geq 25\%) \leq \frac{5\%}{25\%} = 20\%$$

Cota floja pero útil cuando no tienes más información.

---

## 2. Desigualdad de Chebyshev

Para cualquier variable aleatoria con media $\mu$ y varianza $\sigma^2$:

$$P(|X - \mu| \geq k\sigma) \leq \frac{1}{k^2}$$

| $k$ (desviaciones) | Cota Chebyshev | Cota normal (referencia) |
|---|---|---|
| 1 | 100% (trivial) | 31.7% |
| 2 | 25% | 4.6% |
| 3 | 11.1% | 0.27% |
| 4 | 6.25% | 0.006% |
| 5 | 4% | 0.00006% |

**Uso**: cuando NO sabes si la distribución es normal, Chebyshev da una cota que siempre funciona.

**Para trading**: si tu retorno medio por trade es $\mu = +65$ y $\sigma = 149$, la probabilidad de un trade que pierda más de $3\sigma = 447$ es $\leq 11\%$ (y probablemente mucho menor).

---

## 3. Cota de Chernoff (Chernoff Bound)

Para la suma de variables aleatorias independientes de Bernoulli $X_1, \ldots, X_n$ con $P(X_i = 1) = p$, y $S_n = \sum X_i$:

$$P(S_n \geq (1+\delta) np) \leq \left(\frac{e^\delta}{(1+\delta)^{(1+\delta)}}\right)^{np}$$

$$P(S_n \leq (1-\delta) np) \leq e^{-np\delta^2/2}$$

**Uso**: cotas exponencialmente más ajustadas que Chebyshev para sumas de Bernoullis (como contar trades ganadores).

### Ejemplo: probabilidad de racha perdedora extrema

Si $W = 0.55$ y haces 100 trades, ¿cuál es la probabilidad de tener ≤ 40 ganadores ($\delta = 0.273$)?

$$P(S_{100} \leq 40) \leq e^{-55 \times 0.273^2 / 2} = e^{-2.05} \approx 0.13$$

Cota: ~13%. La probabilidad real es ~1.5%. La cota es conservadora pero más ajustada que Chebyshev.

---

## 4. Desigualdad de Jensen

Para una función **cóncava** $\phi$ (como $\log$):

$$\phi(E[X]) \geq E[\phi(X)]$$

**Esto es EL resultado fundamental detrás de Kelly y Bernoulli.**

Aplicaciones directas:

### 4.1 Log de la media > media del log

$$\log E[V_n] \geq E[\log V_n]$$

El retorno "promedio" (aritmético) siempre sobreestima el retorno real (geométrico). La diferencia es proporcional a la varianza:

$$E[\log V] \approx \log E[V] - \frac{\sigma^2}{2E[V]^2}$$

Esto es el **variance drag**: la varianza reduce el crecimiento geométrico.

### 4.2 Diversificación siempre ayuda

$$\log\left(\frac{1}{n}\sum_i X_i\right) \geq \frac{1}{n}\sum_i \log X_i$$

El log-wealth de un portafolio diversificado es siempre mayor que el promedio de los log-wealth individuales (para misma distribución).

---

## 5. Desigualdad AM-GM

$$\frac{x_1 + x_2 + \cdots + x_n}{n} \geq \sqrt[n]{x_1 \cdot x_2 \cdots x_n}$$

Con igualdad solo cuando todos los $x_i$ son iguales.

**Aplicación**: la media aritmética de retornos siempre sobreestima la media geométrica. La diferencia crece con la varianza.

Si tus retornos anuales son +50% y -30%:
- Media aritmética: $(50 + (-30))/2 = +10\%$
- Media geométrica: $\sqrt{1.5 \times 0.7} - 1 = \sqrt{1.05} - 1 = +2.5\%$

**El retorno real es 2.5%, no 10%.** Esto es la desigualdad AM-GM en acción.

### Variance Drag formal

$$R_{\text{geométrico}} \approx R_{\text{aritmético}} - \frac{\sigma^2}{2}$$

Con $R_{\text{arit}} = 10\%$ y $\sigma = 30\%$:

$$R_{\text{geom}} \approx 10\% - \frac{0.09}{2} = 10\% - 4.5\% = 5.5\%$$

**La volatilidad destruye retornos compuestos.** Por eso reducir la varianza (Kelly fraccionario, diversificación) es tan importante.

---

## 6. Teorema del Límite Central

Para variables independientes e idénticamente distribuidas $X_1, \ldots, X_n$ con media $\mu$ y varianza $\sigma^2$:

$$\frac{\bar{X}_n - \mu}{\sigma/\sqrt{n}} \xrightarrow{d} \mathcal{N}(0, 1)$$

**Importancia**: sin importar la distribución de los trades individuales (pueden ser binarios, fat-tailed, etc.), la **media** de suficientes trades converge a una normal.

### ¿Cuántos es "suficientes"?

Depende de la forma de la distribución:
- Normal → ya funciona con $n = 1$
- Binomial → funciona bien con $n \geq 30$
- Fat tails → puede requerir $n \geq 100-1000$

Para tu sistema binario (ganar o perder), $n \geq 30$ es suficiente para que la distribución de la media muestral sea aproximadamente normal.

---

## 7. Desigualdad de Doob (Maximal Inequality)

Para una supermartingala (equity curve con edge positivo), el drawdown máximo está acotado:

$$P\left(\max_{1 \leq k \leq n} |M_k - M_0| \geq a\right) \leq \frac{E[(M_n - M_0)^2]}{a^2}$$

**Traducción**: la probabilidad de un drawdown grande está acotada por la varianza total dividida por el cuadrado del drawdown.

---

## 8. Desigualdad de Hoeffding

Para variables acotadas en $[a_i, b_i]$:

$$P(\bar{X} - E[\bar{X}] \geq t) \leq \exp\left(-\frac{2n^2t^2}{\sum_{i=1}^n (b_i - a_i)^2}\right)$$

**Uso en trading**: si tus retornos por trade están acotados (SL y TP definen límites), Hoeffding da cotas muy ajustadas para la probabilidad de que tu retorno medio se desvíe del EV.

### Ejemplo

Trades acotados entre -1% (SL) y +2% (TP), $n = 200$ trades:

$$P(\bar{X} - E[\bar{X}] \geq 0.5\%) \leq \exp\left(-\frac{2 \times 200^2 \times 0.005^2}{200 \times 0.03^2}\right) = \exp\left(-\frac{2}{0.18}\right) = e^{-11.1} \approx 0.000015$$

Probabilidad negligible de que la media se desvíe más de 0.5% del EV en 200 trades.

---

## 9. Tabla resumen de aplicabilidad

| Desigualdad | Requiere | Fuerza de la cota | Uso principal |
|---|---|---|---|
| Markov | $X \geq 0$, media | Muy floja ($1/a$) | Cota rápida y grosera |
| Chebyshev | Media y varianza | Floja ($1/k^2$) | Cuando no conoces la distribución |
| Chernoff | Independencia | Exponencial | Contar trades ganadores/perdedores |
| Hoeffding | Independencia + acotación | Exponencial | Retornos con SL/TP definidos |
| Jensen | Concavidad de $f$ | Exacta (dirección) | Log-wealth, variance drag |
| AM-GM | $x_i > 0$ | Exacta (dirección) | Media geométrica vs aritmética |
| CLT | Independencia + varianza finita | Asintótica | Distribución del retorno medio |

---

## 10. Guía de decisión rápida

**¿Qué desigualdad uso?**

- Solo sé la media → **Markov** (cota burdísima pero siempre válida)
- Sé media y varianza → **Chebyshev** (funciona con cualquier distribución)
- Trades independientes con SL/TP acotado → **Hoeffding** (exponencialmente más ajustada)
- Contando trades ganadores vs. perdedores → **Chernoff** (la más útil en la práctica)
- Quiero entender por qué la media geométrica < aritmética → **Jensen / AM-GM**
- Quiero saber cuántos trades necesito para convergencia → **CLT**

En la operativa real de ArpaBox, las más relevantes son Chernoff (para acotar rachas perdedoras), Jensen (para entender el variance drag), y el CLT (para saber cuándo tus estadísticas son fiables).
