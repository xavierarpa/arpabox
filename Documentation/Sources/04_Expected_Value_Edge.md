# Expected Value, Edge y Expectancy

> Base matemática para cuantificar si un sistema de trading tiene ventaja real.

---

## 1. Valor Esperado (Expected Value)

El valor esperado de una variable aleatoria $X$ con $n$ posibles resultados es:

$$E[X] = \sum_{i=1}^{n} p_i \cdot x_i$$

Para un trade binario (ganar o perder):

$$E[\text{trade}] = W \cdot \text{Ganancia media} - L \cdot \text{Pérdida media}$$

Donde $W$ = win rate, $L = 1 - W$ = loss rate.

### Ejemplo

- Win rate: 55%
- Ganancia media: $200
- Pérdida media: $100

$$E = 0.55 \times 200 - 0.45 \times 100 = 110 - 45 = +65 \text{ por trade}$$

**Si el EV es positivo, tienes edge. Si es negativo, el mercado te come.**

---

## 2. Edge (Ventaja)

El **edge** es el EV normalizado por la apuesta. Es lo que te queda después de que el mercado se haya llevado su parte.

$$\text{Edge} = \frac{E[\text{trade}]}{\text{Riesgo por trade}}$$

Para apuestas con odds $b$:1 y probabilidad de ganar $q$:

$$\text{Edge} = bq - p = bq - (1 - q) = q(b + 1) - 1$$

### Edge en el contexto de ArpaBox

Tu edge viene de tres fuentes:
1. **Filtro estructural** (MM500 + caja): elimina trades con probabilidad < 50%
2. **Timing** (horarios de liquidez): los movimientos institucionales son más predecibles
3. **Entrada en zona de liquidez** (50%): mayor concentración de órdenes

El edge **no** viene de predecir el futuro. Viene de **operar solo cuando la probabilidad está a tu favor y rechazar cuando no lo está**.

---

## 3. Expectancy (Esperanza del sistema)

La **Expectancy** es la medida estándar para evaluar un sistema de trading. Es el EV por dólar arriesgado:

$$\boxed{\text{Expectancy} = W \times R - (1 - W)}$$

Donde $R$ = ratio de ganancia/pérdida medias (profit factor por trade).

**Interpretación**: si Expectancy = 0.35, ganas $0.35 por cada $1 que arriesgas, a largo plazo.

### Tabla de referencia

| Win Rate | R:R 1:1 | R:R 1.5:1 | R:R 2:1 | R:R 3:1 |
|---|---|---|---|---|
| 40% | -0.20 | +0.10 | +0.30 | +0.70 |
| 45% | -0.10 | +0.22 | +0.45 | +0.90 |
| 50% | 0.00 | +0.25 | +0.50 | +1.00 |
| 55% | +0.10 | +0.38 | +0.65 | +1.20 |
| 60% | +0.20 | +0.50 | +0.80 | +1.40 |
| 65% | +0.30 | +0.62 | +0.95 | +1.60 |

**ArpaBox estimado** ($W \approx 0.55$, $R \approx 2.0$): Expectancy $= 0.55 \times 2.0 - 0.45 = 0.65$. Por cada $1 arriesgado, recuperas $1.65. El sistema tiene un margen considerable antes de llegar a expectancy cero ($W_{\min} = 33\%$ para $R = 2$).

**Zoom**: la diagonal donde Expectancy = 0 separa sistemas rentables de perdedores. Con R:R 2:1, necesitas solo 34% de win rate para ser rentable. Con R:R 1:1, necesitas más del 50%.

---

## 4. Profit Factor

$$\text{Profit Factor} = \frac{\text{Ganancias brutas}}{\text{Pérdidas brutas}} = \frac{W \times \text{Ganancia media}}{L \times \text{Pérdida media}}$$

| Profit Factor | Interpretación |
|---|---|
| < 1.0 | Sistema perdedor |
| 1.0 – 1.5 | Marginal, probablemente no sobrevive costes reales |
| 1.5 – 2.0 | Bueno |
| 2.0 – 3.0 | Muy bueno |
| > 3.0 | Excelente (o sample size insuficiente) |

---

## 5. Expectancy por unidad de tiempo

No solo importa cuánto ganas por trade, sino **cuántas oportunidades tienes**:

$$E[\text{sistema/día}] = \text{Expectancy} \times \text{Riesgo por trade} \times \text{Trades por día}$$

Un sistema con Expectancy = 0.10 y 10 trades/día es mejor que uno con Expectancy = 0.50 y 1 trade cada 3 días.

Pero cuidado: más trades = más costes (spread, comisiones, slippage) y más fatiga mental.

---

## 6. Ley de los Grandes Números

El EV solo se manifiesta en el largo plazo. La Ley de los Grandes Números (LLN) dice:

$$\bar{X}_n = \frac{1}{n} \sum_{i=1}^{n} X_i \xrightarrow{n \to \infty} E[X]$$

La media muestral converge al valor esperado conforme $n \to \infty$.

### ¿Cuánto tarda en "activarse" la LLN?

Depende de la **varianza** del sistema. Alta varianza = más trades necesarios para que el edge se manifieste.

Para un sistema con win rate $W$ y pérdida/ganancia fijas, la probabilidad de estar en pérdida después de $n$ trades:

$$P(\text{pérdida tras } n \text{ trades}) \approx \Phi\left(-\frac{E \cdot \sqrt{n}}{\sigma}\right)$$

Donde $\Phi$ es la CDF normal y $\sigma$ es la desviación estándar por trade.

| Trades | Prob. estar en pérdida (edge 5%, σ=1) | Prob. (edge 10%, σ=1) |
|---|---|---|
| 10 | 44% | 38% |
| 50 | 36% | 24% |
| 100 | 31% | 16% |
| 500 | 13% | 1.3% |
| 1000 | 6% | 0.1% |

**Incluso con edge real, puedes estar en pérdida durante los primeros 100 trades.** Esto es normal, no un fallo del sistema.

---

## 7. EV ≠ Resultado más probable

Un error frecuente: confundir valor esperado con el resultado que más probablemente ocurrirá.

### Ejemplo

Lanzas 100 monedas con q=0.6. EV = 60 caras. Pero:
- P(exactamente 60 caras) ≈ 8%
- P(55-65 caras) ≈ 73%
- P(50-70 caras) ≈ 97%

El EV es el **centro de gravedad** de la distribución, no el pico. Y en distribuciones asimétricas (como retornos de trading), el EV puede estar lejos del resultado más frecuente.

---

## 8. Edge compuesto: cuando el edge se multiplica

Tu sistema ArpaBox combina múltiples filtros que no son independientes. El edge compuesto no es la suma de los edges individuales:

$$\text{Edge}_{\text{total}} \neq \text{Edge}_{\text{MM500}} + \text{Edge}_{\text{caja}} + \text{Edge}_{\text{horario}}$$

Más bien, cada filtro **condiciona** la probabilidad:

$$P(\text{win} | \text{MM500} \cap \text{caja} \cap \text{horario} \cap \text{señal})$$

Si la MM500 filtra del 50% al 55%, la caja del 55% al 58%, el horario del 58% al 62%, y la señal del 62% al 65%, el edge final es:

$$\text{Edge} = 0.65 \times R - 0.35$$

Cada filtro mejora la probabilidad condicionada, no es un boost aditivo.

---

## 9. Edge decay (deterioro del edge)

Todo edge se degrada con el tiempo porque:
1. **Otros descubren la misma estrategia** → más competencia por el mismo setup
2. **Las condiciones del mercado cambian** → lo que funcionaba en tendencia no funciona en rango
3. **Los market makers se adaptan** → modifican sus algoritmos

**Implicación**: debes trackear tu edge periódicamente. Si la Expectancy cae significativamente en los últimos 100 trades vs los 100 anteriores, investiga.

---

## 10. Fórmulas de referencia

$$\text{Edge} = W \cdot b - (1-W) \quad \text{(para odds } b\text{:1)}$$

$$\text{Expectancy} = W \cdot R - (1-W)$$

$$\text{Kelly } f^* = \frac{\text{Expectancy}}{R} = W - \frac{1-W}{R}$$

$$\text{Profit Factor} = \frac{W \cdot R}{1 - W}$$

$$E[\text{capital tras } n \text{ trades}] = C_0 \cdot (1 + f \cdot \text{Expectancy})^n$$
