# Teoría de la Información y Trading

> La conexión profunda entre Shannon, Kelly, y la calidad de tus señales de trading.

---

## 1. Información de Shannon

Claude Shannon (1948) definió la **información** como la reducción de incertidumbre. La unidad es el **bit**.

### Entropía

La **entropía** de una variable aleatoria $X$ con posibles valores $x_1, \ldots, x_n$ es:

$$H(X) = -\sum_{i=1}^{n} p_i \log_2 p_i$$

Es la **incertidumbre media** antes de observar $X$.

| Escenario | Entropía | Significado |
|---|---|---|
| Moneda justa ($q = 0.5$) | 1 bit | Máxima incertidumbre |
| Moneda sesgada ($q = 0.6$) | 0.971 bits | Algo de información |
| Moneda sesgada ($q = 0.9$) | 0.469 bits | Mucha predictibilidad |
| Moneda determinista ($q = 1$) | 0 bits | Sin incertidumbre |

### Entropía del mercado

El mercado en un punto dado tiene una entropía. Si la probabilidad de subida/bajada es 50/50, la entropía es máxima (1 bit) y **no hay información explotable**. Cada filtro que aplicas (MM500, caja, horario) **reduce la entropía** del resultado, es decir, hace el resultado más predecible.

---

## 2. Información Mutua

La **información mutua** entre dos variables $X$ (lo que puedes observar) e $Y$ (el resultado del trade) mide cuánta información útil te da $X$ sobre $Y$:

$$I(X;Y) = H(Y) - H(Y|X)$$

- $H(Y)$ = incertidumbre total sobre el resultado
- $H(Y|X)$ = incertidumbre residual después de observar tu señal
- $I(X;Y)$ = reducción de incertidumbre = **información útil**

### Ejemplo: MM500 como canal de información

Sin MM500: P(trade ganador) = 50%. $H(Y) = 1$ bit.
Con MM500: P(ganador | a favor MM500) = 55%. $H(Y|X) = 0.993$ bits.

$$I(\text{MM500}; Y) = 1 - 0.993 = 0.007 \text{ bits}$$

Parece poco, pero ese 0.007 bits es suficiente para hacer dinero con Kelly.

---

## 3. El resultado profundo de Kelly: $G_{\max} = R$

Kelly demostró que la tasa máxima de crecimiento del capital es exactamente igual a la tasa de transmisión del canal:

$$\boxed{G_{\max} = R = 1 + p \log_2 p + q \log_2 q}$$

Para un canal binario simétrico con tasa de error $p$:
- $R$ = tasa de transmisión del canal
- $G_{\max}$ = tasa de crecimiento por apuesta

**Esto conecta dos ideas aparentemente separadas**:
1. Shannon: ¿cuánta información puede pasar por un cable ruidoso?
2. Kelly: ¿cuánto dinero puedo ganar con una señal imperfecta?

**La respuesta es la misma.** Tu ganancia máxima está limitada por la **calidad de tu información**.

### La analogía del conspirador

Imagina que apuestas en una moneda y un cómplice te dice el resultado antes de apostar, pero el canal de comunicación tiene ruido (probabilidad $p$ de error):

| Calidad del canal | $p$ | $R$ (bits) | $G_{\max}$ | Interpretación |
|---|---|---|---|---|
| Perfecto | 0 | 1.000 | 100% | Doblas cada ronda |
| Muy bueno | 0.05 | 0.714 | 71.4% | |
| Bueno | 0.10 | 0.531 | 53.1% | |
| Mediocre | 0.20 | 0.278 | 27.8% | |
| Marginal | 0.40 | 0.029 | 2.9% | Moneda 60/40 |
| Inútil | 0.50 | 0 | 0% | Sin información |

---

## 4. Señal vs. Ruido en Trading

### Signal-to-Noise Ratio (SNR)

$$\text{SNR} = \frac{\text{Señal}}{\text{Ruido}} = \frac{|\mu|}{\sigma}$$

Donde $\mu$ = retorno esperado por trade, $\sigma$ = desviación estándar.

En trading, el SNR suele ser bajo (0.05 – 0.5). **El mercado es más ruido que señal.** Tu sistema debe:
1. **Maximizar la señal**: elegir setups con máximo edge
2. **Minimizar el ruido**: filtrar timeframes ruidosos (no 1M), operar en horarios de liquidez
3. **Integrar sobre tiempo**: muchos trades para que la señal emerja del ruido (LLN)

### Bits de información por trade

Si tu sistema gana el 55% de las veces en un juego binario, la información que extraes del mercado por trade es:

$$I = 1 + 0.45 \log_2 0.45 + 0.55 \log_2 0.55 = 0.007 \text{ bits}$$

Necesitas muchos trades para acumular bits suficientes. En ~100 trades, acumulas ~0.7 bits, que es suficiente para crecer considerablemente.

---

## 5. Capacidad del canal y límites del sistema

### Capacidad del canal (Channel Capacity)

La capacidad de un canal binario simétrico es:

$$C = 1 + p \log_2 p + (1-p) \log_2(1-p)$$

**No puedes extraer más información del mercado de la que el mercado contiene.** Si la verdadera probabilidad en tu setup es 55%, la capacidad es ~0.007 bits/trade. No importa cuántos indicadores adicionales añadas; si no aportan información nueva sobre el resultado, no mejoran $G_{\max}$.

### Indicadores redundantes vs. complementarios

Si añades un indicador que está correlacionado al 100% con la MM500, no añade información. Si añades un indicador que aporta información **independiente**, la capacidad total aumenta.

**Pregunta clave**: cuando añades un filtro, ¿mejora tu win rate? Si no, es redundante. Si sí, está aportando información nueva.

---

## 6. Entropía Condicional y Filtros de ArpaBox

Tu cadena de filtros reduce sucesivamente la entropía:

```
H(resultado)                          = 1.000 bits  (50/50, sin info)
H(resultado | tendencia MM500)        = 0.993 bits  (~55/45)
H(resultado | MM500 + caja)           = 0.975 bits  (~58/42)
H(resultado | MM500 + caja + horario) = 0.954 bits  (~61/39)
H(resultado | todo + señal rechazo)   = 0.934 bits  (~64/36)
```

Cada filtro reduce la entropía un poco. La información total extraída:

$$I_{\text{total}} = 1.000 - 0.934 = 0.066 \text{ bits}$$

Y por tanto: $G_{\max} = 0.066$ → crecimiento de ~6.6% por trade en el óptimo de Kelly.

*(Nota: estos números son ilustrativos. Los valores reales dependen de tus estadísticas.)*

---

## 7. Redundancia y robustez

Hay un trade-off en los filtros:
- **Más filtros** → menos entropía → más información → mayor $G_{\max}$
- **Más filtros** → menos oportunidades → menos trades por día

El throughput total es:

$$\text{Throughput} = G_{\max} \times \text{trades por unidad de tiempo}$$

Un sistema con $G = 0.03$ y 5 trades/día puede ser mejor que uno con $G = 0.06$ y 1 trade/día:

$$0.03 \times 5 = 0.15 > 0.06 \times 1 = 0.06$$

**No solo importa la calidad de la información, sino la frecuencia con que puedes explotarla.**

---

## 8. Compresión de datos y pattern recognition

Shannon también demostró que los datos pueden comprimirse hasta su entropía pero no más. Esto tiene un análogo en trading:

- **Patrones reales** (cajas, tendencias, niveles de soporte) = información comprimible = hay estructura
- **Ruido** (movimientos aleatorios) = incompresible = no hay estructura

Si puedes describir la acción del precio de forma compacta ("tendencia alcista con retroceso al 50% de la caja"), hay información explotable. Si necesitas describir cada tick, es puro ruido.

**Tu sistema ArpaBox es fundamentalmente un compresor**: reduce toda la acción del precio a una señal binaria (entrar o no entrar) basándose en patrones estructurales.**

---

## 9. Entropy Rate del mercado

El **entropy rate** mide la tasa a la que el mercado genera nueva información:

$$h = \lim_{n \to \infty} \frac{1}{n} H(X_1, X_2, \ldots, X_n)$$

Si el mercado fuera un random walk perfecto, $h$ sería máximo. La diferencia entre $h$ y el máximo teórico es la **predicibilidad residual** del mercado.

Estudios empíricos sugieren que esta diferencia es pequeña pero no cero, lo cual justifica que los sistemas de trading puedan funcionar, pero que sus edges sean modestos.

---

## 10. Resumen práctico

| Concepto | Aplicación |
|---|---|
| Entropía | Cuánta incertidumbre hay en el resultado de tu trade |
| Información mutua | Cuánta incertidumbre reducen tus señales |
| $G_{\max} = R$ | Tu ganancia máxima = calidad de tu información |
| SNR | Tu señal es débil; necesitas muchos trades |
| Filtros redundantes | No ayudan; solo los filtros independientes añaden valor |
| Throughput | Calidad × Frecuencia = rendimiento real |
