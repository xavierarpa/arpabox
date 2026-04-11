# Sources — Índice de Conocimiento Matemático y Probabilístico

> Base de conocimiento para el sistema ArpaBox.  
> Cada documento es autocontenido y referenciable independientemente.

---

## Documentos

### Fundamentos de Kelly

| # | Archivo | Contenido |
|---|---|---|
| 01 | [01_Kelly_Criterion.md](01_Kelly_Criterion.md) | Derivación completa del Kelly Criterion: moneda sesgada, dados cargados, fórmula edge/odds, conexión con Shannon, experimento de Haghani. Fuente: Stanford (Ben Lynn). |
| 02 | [02_Kelly_Aplicado_Trading.md](02_Kelly_Aplicado_Trading.md) | Kelly adaptado al trading: fórmula Win/Loss, Fractional Kelly, Kelly continuo (Merton), error de estimación, Kelly fragmentado, multi-asset Kelly, conexión con la regla del 1%. |

### Fundamentos teóricos

| # | Archivo | Contenido |
|---|---|---|
| 03 | [03_Utilidad_Logaritmica_Bernoulli.md](03_Utilidad_Logaritmica_Bernoulli.md) | Utilidad de Bernoulli (1738): paradoja de San Petersburgo, log-wealth, Jensen, media geométrica vs aritmética, Shannon's Demon, diversificación, seguros. |
| 04 | [04_Expected_Value_Edge.md](04_Expected_Value_Edge.md) | Valor esperado, edge, expectancy, profit factor, ley de grandes números, edge compuesto, edge decay. |
| 07 | [07_Teoria_Informacion_Trading.md](07_Teoria_Informacion_Trading.md) | Shannon y trading: entropía, información mutua, G=R, señal vs ruido, capacidad del canal, filtros como reductores de entropía. |

### Riesgo y varianza

| # | Archivo | Contenido |
|---|---|---|
| 05 | [05_Risk_of_Ruin_Drawdowns.md](05_Risk_of_Ruin_Drawdowns.md) | Probabilidad de ruina, drawdowns, rachas perdedoras, recuperación no-lineal, MAE/MFE, Calmar/Sharpe/Sortino ratios. |
| 06 | [06_Varianza_Volatilidad_Distribuciones.md](06_Varianza_Volatilidad_Distribuciones.md) | Varianza, desviación estándar, ATR, distribuciones (normal, log-normal, fat tails, Pareto), autocorrelación. |
| 12 | [12_Desigualdades_Cotas_Probabilisticas.md](12_Desigualdades_Cotas_Probabilisticas.md) | Markov, Chebyshev, Chernoff, Hoeffding, Jensen, AM-GM, CLT, variance drag. |

### Modelos y simulación

| # | Archivo | Contenido |
|---|---|---|
| 09 | [09_Simulacion_MonteCarlo.md](09_Simulacion_MonteCarlo.md) | Simulación Monte Carlo: algoritmo, bootstrap, stress testing, equity curves, walk-forward, pseudocódigo Python. |
| 11 | [11_Procesos_Estocasticos_Random_Walks.md](11_Procesos_Estocasticos_Random_Walks.md) | Random walks, martingalas, Markov, browniano, GARCH, mean reversion vs momentum, tiempo de primer pasaje. |

### Factor humano y actualización

| # | Archivo | Contenido |
|---|---|---|
| 08 | [08_Sesgos_Cognitivos_Probabilisticos.md](08_Sesgos_Cognitivos_Probabilisticos.md) | Gambler's fallacy, overconfidence, confirmation bias, loss aversion, sunk cost, anchoring, Dunning-Kruger. |
| 10 | [10_Pensamiento_Bayesiano.md](10_Pensamiento_Bayesiano.md) | Teorema de Bayes, distribución Beta, prior/posterior, detección de cambio de régimen, Bayesian Kelly, regla de Laplace. |

### Síntesis

| # | Archivo | Contenido |
|---|---|---|
| 13 | [13_Formalizacion_Matematica_ArpaBox.md](13_Formalizacion_Matematica_ArpaBox.md) | Todo el sistema ArpaBox en notación formal: condiciones de entrada, probabilidad condicional, Kelly fragmentado, modelo de equity curve, condiciones de crecimiento. |

---

## Conceptos clave por tema

### Si necesitas saber cuánto arriesgar
→ 01_Kelly, 02_Kelly_Aplicado, 13_Formalizacion

### Si necesitas validar que tu sistema funciona
→ 04_Expected_Value, 09_MonteCarlo, 10_Bayesiano

### Si estás en drawdown y dudas
→ 05_Risk_of_Ruin, 08_Sesgos_Cognitivos

### Si quieres entender por qué el sistema funciona
→ 03_Bernoulli, 07_Teoria_Informacion, 11_Procesos_Estocasticos

### Si quieres cotas teóricas ("¿qué es lo peor que puede pasar?")
→ 12_Desigualdades, 05_Risk_of_Ruin

---

## Fuentes principales

- Ben Lynn, Stanford: [Kelly Criterion](https://theory.stanford.edu/~blynn/pr/kelly.html), [Utility](https://theory.stanford.edu/~blynn/pr/utility.html)
- John Larry Kelly Jr. (1956): *A New Interpretation of Information Rate*
- Daniel Bernoulli (1738): *Specimen Theoriae Novae de Mensura Sortis*
- Claude Shannon (1948): *A Mathematical Theory of Communication*
- Haghani & Dewey (2016): *Rational Decision-Making Under Uncertainty*
- William Poundstone: *Fortune's Formula*
- Haghani & White: *The Missing Billionaires*
- Kahneman & Tversky: Prospect Theory
- Benoît Mandelbrot: *The (Mis)behavior of Markets*
