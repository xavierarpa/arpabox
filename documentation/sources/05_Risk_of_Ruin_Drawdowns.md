# Riesgo de Ruina y Drawdowns

> Matemáticas de la supervivencia: cuánto puedes perder antes de que tu sistema (o tu psicología) se destruya.

---

## 1. Probabilidad de Ruina (Risk of Ruin)

La **probabilidad de ruina** es la probabilidad de que tu capital llegue a $0$ (o a un nivel inaceptable) antes de alcanzar un objetivo.

### Fórmula clásica de ruina (apuesta fija, juego binario)

Para un juego con probabilidad de ganar $q$, perder $p = 1 - q$, ganancia/pérdida fija de $1$ unidad, empezando con $n$ unidades:

$$P(\text{ruina}) = \begin{cases} \left(\frac{p}{q}\right)^n & \text{si } q > p \\ 1 & \text{si } q \leq p \end{cases}$$

| Capital (unidades) | $q = 0.51$ | $q = 0.55$ | $q = 0.60$ |
|---|---|---|---|
| 10 | 67% | 15% | 1.7% |
| 20 | 45% | 2.4% | 0.03% |
| 50 | 14% | 0.01% | ~0% |
| 100 | 1.9% | ~0% | ~0% |

**Insight**: Con edge del 10% ($q = 0.55$), basta con 20 unidades de capital para que la ruina sea ~2.4%. Con edge del 2% ($q = 0.51$), necesitas 100 unidades.

### Para fracción fija del capital (Kelly-like)

Cuando arriesgas un porcentaje fijo $f$ del capital (como ArpaBox con 1%), nunca llegas a exactamente $0$ — el capital se hace asintóticamente pequeño. La ruina se redefine como caer por debajo de un umbral (ej: 50% del capital inicial).

Para fracción fija:

$$P(\text{drawdown} \geq D) \approx \left(\frac{1 - f^*}{1 - f}\right)^{D/f}$$

Donde $f^*$ es el Kelly óptimo y $f$ es la fracción que realmente usas.

---

## 2. Drawdown máximo esperado

### ¿Qué es un drawdown?

$$\text{Drawdown}(t) = \frac{\text{Peak}(t) - \text{Capital}(t)}{\text{Peak}(t)}$$

Es la caída porcentual desde el máximo histórico del capital. El **Maximum Drawdown (MDD)** es el peor drawdown observado.

### Drawdown esperado según Kelly

| Fracción usada ($f/f^*$) | Drawdown esperado max | Prob. de DD > 50% |
|---|---|---|
| 2.0 (doble Kelly) | ~100% | ~100% |
| 1.0 (Kelly completo) | ~50-80% | significativa |
| 0.5 (half-Kelly) | ~25-40% | baja |
| 0.25 (quarter-Kelly) | ~10-20% | muy baja |
| ~0.03 (regla 1% ArpaBox) | ~5-10% | despreciable |

### Fórmula aproximada del MDD esperado

Para un sistema con $n$ trades, fracción $f$, win rate $W$:

$$E[\text{MDD}] \approx f \cdot \sqrt{2n \cdot W(1-W)} \cdot \frac{1}{\text{Expectancy}}$$

No hay fórmula cerrada exacta; se estima mejor con simulación Monte Carlo (ver documento 09).

---

## 3. Rachas perdedoras (Losing Streaks)

La probabilidad de tener $k$ pérdidas consecutivas en $n$ trades con loss rate $L = 1 - W$:

### Probabilidad exacta de racha de $k$

$$P(\text{al menos } k \text{ seguidas}) \approx 1 - (1 - L^k)^{n - k + 1}$$

Para win rate 55% ($L = 0.45$):

| Racha | Prob. en 100 trades | Prob. en 500 trades | Prob. en 1000 trades |
|---|---|---|---|
| 3 seguidas | 99% | ~100% | ~100% |
| 5 seguidas | 64% | 99% | ~100% |
| 7 seguidas | 10% | 41% | 66% |
| 10 seguidas | 0.4% | 2% | 4% |

**Conclusión**: con 500 trades, necesitas sobrevivir a rachas de 5-7 pérdidas seguidas. Esto es **normal**, no un fallo.

### Impacto en el capital (riesgo 1%)

| Racha perdedora | Capital restante |
|---|---|
| 5 trades | $0.99^5 = 95.1\%$ |
| 7 trades | $0.99^7 = 93.2\%$ |
| 10 trades | $0.99^{10} = 90.4\%$ |
| 20 trades | $0.99^{20} = 81.8\%$ |

**Tu regla del 1% hace que incluso 20 pérdidas seguidas solo cuesten ~18% del capital.** Esto es recuperable.

---

## 4. Recuperación del drawdown

Después de un drawdown de $D\%$, necesitas una ganancia de:

$$\text{Ganancia necesaria} = \frac{D}{1 - D}$$

Esta fórmula se deriva de resolver $(1-D)(1+g) = 1$, es decir, $g = D/(1-D)$. Es una hipérbola: el coste marginal de cada punto adicional de drawdown **se acelera**.

| Drawdown | Ganancia para recuperar | Coste marginal (cada +10% de DD) |
|---|---|---|
| 5% | 5.3% | — |
| 10% | 11.1% | +5.8pp |
| 20% | 25.0% | +13.9pp |
| 30% | 42.9% | +17.9pp |
| 50% | 100% | +57.1pp |
| 70% | 233% | +133pp |
| 90% | 900% | +667pp |

**La recuperación es no-lineal.** Un drawdown del 50% necesita duplicar el capital. Un drawdown del 90% necesita 10x. Por eso la prevención del drawdown es exponencialmente más importante que la recuperación.

### Tiempo de recuperación

Con Expectancy $E$ y riesgo por trade $f$, el número esperado de trades para recuperar un drawdown de $D$:

$$n_{\text{recuperación}} \approx \frac{-\ln(1 - D)}{f \cdot E}$$

Para $D = 10\%$, $f = 1\%$, $E = 0.35$:

$$n \approx \frac{0.105}{0.0035} = 30 \text{ trades}$$

---

## 5. Drawdown psicológico vs. matemático

El drawdown matemático es un número. El drawdown psicológico es una espiral:

| Drawdown | Reacción típica | Riesgo real |
|---|---|---|
| 0-5% | "Normal, sigo el plan" | Bajo |
| 5-10% | "Hmm, reviso los últimos trades" | Bajo |
| 10-15% | "¿Algo cambió?" Empieza la duda | Medio |
| 15-25% | "El sistema no funciona" — sobrecompensación | Alto |
| 25-50% | Revenge trading, abandono del sistema, o parálisis | Muy alto |
| >50% | Ruina psicológica antes que financiera | Catastrófico |

**La mayor amenaza del drawdown no es la pérdida de capital. Es la pérdida de disciplina que causa más pérdida de capital.**

---

## 6. Maximum Adverse Excursion (MAE)

El **MAE** de un trade es cuánto se movió el precio en tu contra antes de (si lo hizo) volver a ser rentable.

¿Para qué sirve?
1. **Validar el placement del SL**: si el 90% de tus trades ganadores tienen MAE < 20 pips pero tu SL está a 40 pips, tu SL es demasiado amplio
2. **Detectar entradas prematuras**: si el MAE medio es alto, estás entrando demasiado temprano
3. **Optimizar el SL**: el SL óptimo es justo por encima del MAE del percentil 90 de trades ganadores

### Distribución típica MAE/MFE

Para un buen sistema:
- MAE de ganadores: concentrado cerca de 0 (el precio no va muy en contra antes de ganar)
- MFE (Maximum Favorable Excursion) de perdedores: concentrado cerca de 0 (los perdedores nunca estuvieron muy a favor)

**Un sistema sano muestra separación clara entre las distribuciones MAE de ganadores y perdedores.**

---

## 7. Calmar Ratio y otras métricas de riesgo ajustado

### Calmar Ratio

$$\text{Calmar} = \frac{\text{Retorno anualizado}}{\text{Maximum Drawdown}}$$

| Calmar | Interpretación |
|---|---|
| < 1.0 | Malo: el drawdown fue mayor que el retorno anual |
| 1.0 – 2.0 | Decente |
| 2.0 – 5.0 | Bueno |
| > 5.0 | Excelente (o sample size pequeño) |

### Sharpe Ratio

$$\text{Sharpe} = \frac{E[R] - r_f}{\sigma_R}$$

Donde $E[R]$ = retorno esperado, $r_f$ = tasa libre de riesgo, $\sigma_R$ = desviación estándar del retorno.

### Sortino Ratio (mejor para trading)

$$\text{Sortino} = \frac{E[R] - r_f}{\sigma_{\text{downside}}}$$

Solo penaliza la volatilidad negativa. Un sistema que tiene ganancias muy variables pero pérdidas controladas tiene mejor Sortino que Sharpe.

---

## 8. Regla práctica de supervivencia

Para sobrevivir a largo plazo, tu sistema necesita:

$$\frac{\text{Capital en unidades de riesgo}}{\text{Racha perdedora máxima esperada}} > 3$$

Donde "unidades de riesgo" = capital / riesgo por trade.

Con riesgo 1%: 100 unidades. Racha esperada máxima en 500 trades con W=55%: ~7. Ratio: $100/7 \approx 14$. **Estás con margen de sobra.**

Si el ratio cae por debajo de 3, reduce el riesgo por trade.

---

## 9. Conexión con Kelly

Kelly y riesgo de ruina están directamente conectados:

- **Kelly completo** → drawdowns del 50-80% son probables → ruina psicológica casi segura
- **Half-Kelly** → drawdowns del 25-40% → difícil pero sobrevivible
- **Tu regla 1%** (~3% Kelly) → drawdowns del 5-10% → completamente manejable

La fracción de Kelly que usas determina directamente tu perfil de drawdown. **Elegir la fracción correcta es tanto una decisión matemática como psicológica.**
