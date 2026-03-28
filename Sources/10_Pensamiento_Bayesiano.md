# Pensamiento Bayesiano en Trading

> Cómo actualizar tus creencias con evidencia nueva, en vez de aferrarte a tu primera impresión.

---

## 1. Teorema de Bayes

$$P(H|E) = \frac{P(E|H) \cdot P(H)}{P(E)}$$

Donde:
- $P(H)$ = **prior** — tu creencia inicial sobre la hipótesis
- $P(E|H)$ = **likelihood** — probabilidad de la evidencia dado que la hipótesis es cierta
- $P(E)$ = **evidencia marginal** — probabilidad total de la evidencia
- $P(H|E)$ = **posterior** — tu creencia actualizada

**En palabras**: creencia nueva = (creencia vieja × verosimilitud de la evidencia) / normalización.

---

## 2. Bayes aplicado al trading

### 2.1 ¿Mi sistema funciona?

**Hipótesis**: $H$ = "mi sistema tiene edge real (W > 0.5)".

**Prior**: antes de operar, ¿qué probabilidad le das? Sé honesto. La mayoría de sistemas no funcionan. Un prior razonable: $P(H) = 0.3$ (30%).

**Evidencia**: tras 50 trades, observas 30 ganadores (60%).

**Likelihood**:
- Si $H$ es verdad (digamos W = 0.55): $P(\text{30/50} | W=0.55) \approx 0.068$
- Si $H$ es falsa (W = 0.50): $P(\text{30/50} | W=0.50) \approx 0.042$

**Posterior**:

$$P(H|E) = \frac{0.068 \times 0.3}{0.068 \times 0.3 + 0.042 \times 0.7} = \frac{0.0204}{0.0204 + 0.0294} = 0.41$$

De 30% a 41%. **50 trades con 60% win rate apenas mueven la aguja.** Necesitas más datos.

### Tras 200 trades con 55% win rate (110 ganadores):

- $P(110/200 | W=0.55) \approx 0.056$
- $P(110/200 | W=0.50) \approx 0.006$

$$P(H|E) = \frac{0.056 \times 0.3}{0.056 \times 0.3 + 0.006 \times 0.7} = \frac{0.0168}{0.0168 + 0.0042} = 0.80$$

Ahora sí: 80% de confianza. **200 trades con resultados consistentes son evidencia fuerte.**

---

## 3. Actualización continua de parámetros

### Beta distribution para el win rate

Si modelas tu win rate como una variable aleatoria, la distribución conjugada es la **Beta**:

$$W \sim \text{Beta}(\alpha, \beta)$$

Donde $\alpha$ = victorias + 1, $\beta$ = derrotas + 1.

**Prior**: sin datos, $\text{Beta}(1, 1)$ = distribución uniforme (cualquier win rate es igualmente probable).

**Actualización**: tras $w$ victorias y $l$ derrotas:

$$W | \text{datos} \sim \text{Beta}(1 + w, 1 + l)$$

**Propiedades útiles**:
- Media: $\frac{\alpha}{\alpha + \beta} = \frac{1 + w}{2 + w + l}$
- Varianza: $\frac{\alpha\beta}{(\alpha+\beta)^2(\alpha+\beta+1)}$
- IC 95%: se puede calcular con la función inversa de la Beta

### Ejemplo visual

| Trades | W:L | Media posterior | IC 95% | Confianza |
|---|---|---|---|---|
| 0 | 0:0 | 50% | [2.5%, 97.5%] | Ninguna |
| 20 | 12:8 | 57% | [35%, 77%] | Baja |
| 50 | 28:22 | 55% | [41%, 69%] | Moderada |
| 100 | 56:44 | 55% | [45%, 65%] | Buena |
| 200 | 112:88 | 55% | [48%, 62%] | Alta |
| 500 | 277:223 | 55% | [51%, 59%] | Muy alta |

**La distribución posterior se estrecha con más datos.** Esto te dice cuánta confianza puedes tener en tu estimación.

---

## 4. Prior informativo vs. no informativo

### Prior no informativo

$\text{Beta}(1, 1)$: "no sé nada, cualquier win rate es posible".

### Prior informativo débil

$\text{Beta}(5, 5)$: "espero algo cercano al 50%, con incertidumbre". Equivale a 10 trades "virtuales" de experiencia previa.

### Prior informativo fuerte

$\text{Beta}(55, 45)$: "creo que el win rate está alrededor del 55%". Equivale a 100 trades previos.

**¿Cuándo usar priors informativos?**
- Si tu backtesting es extenso y confiable, úsalo como prior
- Si cambias a un mercado nuevo, usa prior débil
- Si no tienes datos, prior no informativo

**Cuidado**: un prior muy fuerte hace que ignores la evidencia nueva. Si tu prior dice 55% basado en backtest, pero en live llevas 100 trades con 42%, el posterior será ~48%. Escucha los datos.

---

## 5. Bayes para detección de cambio de régimen

### Modelo: ¿mi win rate ha cambiado?

**Dos hipótesis**:
- $H_0$: el win rate sigue siendo $W_0$ (sin cambio)
- $H_1$: el win rate ha cambiado a $W_1$ (deterioro)

**Bayes Factor**:

$$BF = \frac{P(\text{datos} | H_1)}{P(\text{datos} | H_0)}$$

| $BF$ | Evidencia |
|---|---|
| < 1 | Favoring $H_0$ (no ha cambiado) |
| 1 – 3 | Anecdótica |
| 3 – 10 | Moderada a favor de cambio |
| 10 – 30 | Fuerte |
| > 30 | Muy fuerte, casi seguro que cambió |

### Implementación práctica

Compara tus últimos 50 trades con el esperado:

```
w_reciente = victorias en últimos 50 trades
w_esperado = 50 × W_estimado

Si w_reciente < w_esperado - 2σ:
    BF probablemente > 10
    → Reducir riesgo, re-evaluar
```

---

## 6. Bayesian Kelly

Combina la incertidumbre bayesiana con Kelly. En vez de usar un punto fijo $W$, integra sobre la distribución posterior de $W$:

$$f_{\text{Bayes}}^* = \arg\max_f \int G(f, W) \cdot p(W|\text{datos}) \, dW$$

Donde $G(f, W) = W \log(1 + fR) + (1-W)\log(1-f)$.

**Efecto**: el Bayesian Kelly siempre es **menor** que el Kelly clásico calculado con la media posterior, porque incorpora la incertidumbre adicional. Es como un Kelly fraccionario automático.

### Aproximación práctica

$$f_{\text{Bayes}}^* \approx f^*(\hat{W}) - \frac{\sigma_W^2}{2} \cdot f''(\hat{W})$$

Donde $\hat{W}$ es la media posterior y $\sigma_W^2$ es la varianza posterior.

**La corrección bayesiana reduce el Kelly cuando tienes poca certeza.** Con 20 trades, la reducción puede ser del 30-50% respecto al Kelly ingenuo. Con 500 trades, la reducción es < 5%.

---

## 7. Odds ratio y probabilidades pre-test/post-test

### Para evaluar señales de trading

Antes de cualquier señal: $P(\text{trade ganador}) = W_0$ (prior del mercado).

Después de observar una señal (ej: rechazo en el 50%):

$$\text{Odds posterior} = \text{Odds prior} \times \text{Likelihood Ratio}$$

Donde:

$$LR = \frac{P(\text{señal} | \text{ganador})}{P(\text{señal} | \text{perdedor})}$$

**Si una señal aparece tanto en ganadores como en perdedores con la misma frecuencia, $LR = 1$ y la señal no aporta información.** Solo las señales con $LR \neq 1$ mejoran tu predicción.

---

## 8. Probabilidad predictiva posterior

Tras $w$ victorias y $l$ derrotas, la probabilidad de que el **próximo** trade sea ganador:

$$P(\text{siguiente es ganador} | \text{datos}) = \frac{w + 1}{w + l + 2}$$

Esto es la **regla de sucesión de Laplace**. Nótese que:
- Con 0 trades: $P = 1/2$ (máxima incertidumbre)
- Converge a $w/(w+l)$ con muchos trades
- Con pocos trades, está "regularizada" hacia 0.5

---

## 9. Resumen para la operativa

| Concepto | Aplicación |
|---|---|
| Prior | Tu creencia inicial sobre el win rate del sistema |
| Actualización | Con cada trade, tu estimación se affina |
| IC bayesiano | Cuánta confianza tienes en tus números |
| Bayesian Kelly | Kelly ajustado automáticamente por incertidumbre |
| Bayes Factor | Detección temprana de deterioro del sistema |
| Regla de Laplace | Estimación conservadora del win rate con pocos datos |

**Principio clave**: cuantos menos datos tienes, más conservador debes ser. Bayes cuantifica exactamente cuánto.
