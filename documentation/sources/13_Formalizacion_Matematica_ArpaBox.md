# ArpaBox — Formalización Matemática del Sistema

> Todo lo que el sistema hace, expresado en el lenguaje de la probabilidad y la teoría de la información.

---

## 1. Definición formal del sistema

Sea:
- $P_t$ = precio del activo en tiempo $t$
- $\text{MA}_{500}(t) = \frac{1}{500}\sum_{i=0}^{499} P_{t-i}$ = media móvil de 500 periodos
- $\text{Box}(H, L)$ = caja con techo $H$ y suelo $L$
- $M = (H + L)/2$ = punto medio (50%)
- $F_{618} = H - 0.618(H - L)$ para BUY, $L + 0.618(H - L)$ para SELL
- $F_{764} = H - 0.764(H - L)$ para BUY, $L + 0.764(H - L)$ para SELL

### Condición de entrada (Señal A, BUY)

$$\text{Enter} \iff \begin{cases} P_t > \text{MA}_{500}(t) & \text{(tendencia)} \\ P_t \in [F_{764}, M] & \text{(zona de retroceso)} \\ R(P_t) = 1 & \text{(señal de rechazo)} \\ t \in \mathcal{T}_{\text{liquid}} & \text{(horario válido)} \end{cases}$$

Donde $R(P_t)$ es un indicador binario de rechazo (pin bar, envolvente, etc.) y $\mathcal{T}_{\text{liquid}}$ = {09:00-10:00 London, 15:30-16:30 NY}.

---

## 2. Probabilidad condicional del trade

Usando notación bayesiana, la probabilidad de trade ganador:

$$P(\text{win}) = P(\text{win} | \text{todos los filtros})$$

Descomponiendo por la regla de cadena:

$$P(\text{win} | T, B, H, S) = \frac{P(S | \text{win}, T, B, H) \cdot P(\text{win} | T, B, H)}{P(S | T, B, H)}$$

Donde $T$ = tendencia, $B$ = caja, $H$ = horario, $S$ = señal de rechazo.

En la práctica, estimamos $P(\text{win} | T, B, H, S) = W$ directamente del historial.

---

## 3. Distribución de resultados por trade

Modelo simplificado con 3 escenarios de entrada fragmentada:

| Escenario | Prob. | Entradas activas | Resultado |
|---|---|---|---|
| Rebote en 50% | $p_1$ | Solo nivel 1 | +$R_1 \cdot f/3$ |
| Toca 618, rebota | $p_2$ | Niveles 1 y 2 | +$R_2 \cdot 2f/3$ |
| Toca 764, rebota | $p_3$ | Los 3 niveles | +$R_3 \cdot f$ |
| Pérdida (SL) | $p_L$ | Las que se abrieron | $-f \cdot k/3$ (donde $k$ = niveles activos) |

Con la restricción: $p_1 + p_2 + p_3 + p_L = 1$.

### Expected Value del sistema

$$E = \sum_{i=1}^{3} p_i \cdot G_i - p_L \cdot L_{\text{media}}$$

Donde $G_i$ = ganancia en escenario $i$, $L_{\text{media}}$ = pérdida media ponderada.

---

## 4. Kelly óptimo para el sistema fragmentado

El gain de Kelly para el sistema completo:

$$G(f) = \sum_{i=1}^{3} p_i \ln(1 + R_i f_i) + p_L \ln(1 - f_L)$$

Donde $f_i$ y $f_L$ dependen de cuántos niveles se activan y del allocation a cada uno.

Para la asignación equitativa (1/3 por nivel), con riesgo total $f$:

$$G(f) = p_1 \ln\left(1 + R_1 \frac{f}{3}\right) + p_2 \ln\left(1 + R_2 \frac{2f}{3}\right) + p_3 \ln(1 + R_3 f) + p_L \ln(1 - f)$$

Se maximiza numéricamente: $f^* = \arg\max_f G(f)$.

---

## 5. Información extraída por trade

### Entropía del resultado sin información

$$H_0 = -0.5 \log_2 0.5 - 0.5 \log_2 0.5 = 1 \text{ bit}$$

### Entropía del resultado con el sistema

$$H_1 = -W \log_2 W - (1-W) \log_2(1-W)$$

### Información mutua: lo que el sistema sabe

$$I = H_0 - H_1 = 1 + W \log_2 W + (1-W) \log_2(1-W)$$

### Gain máximo (Kelly-Shannon)

$$G_{\max} = I$$

| $W$ | $I$ (bits) | $G_{\max}$ |
|---|---|---|
| 0.52 | 0.0011 | 0.11% |
| 0.55 | 0.0072 | 0.72% |
| 0.58 | 0.0185 | 1.85% |
| 0.60 | 0.0290 | 2.90% |
| 0.65 | 0.0659 | 6.59% |

*Nota: estos valores son para apuesta pareja (1:1). Para R:R > 1:1, el gain es mayor porque el edge efectivo aumenta. Con R:R 2:1, un win rate del 55% produce edge = 0.65 (no 0.10), lo que implica $G_{\max}$ sustancialmente superior al de la tabla.*

### Variance drag

El crecimiento geométrico real siempre es menor que el aritmético esperado:

$$G \approx E[r] - \frac{\sigma^2}{2}$$

Con tu riesgo del 1% ($f = 0.01$), la varianza es tan baja que el drag es despreciable (~0.005%). Con Kelly completo ($f = 0.325$), el drag devora una parte significativa del retorno. **Esta es la razón matemática profunda por la que tu regla del 1% funciona: minimiza el variance drag.**

---

## 6. Métricas de rendimiento formales

### Sharpe Ratio del sistema

$$S = \frac{E[r]}{\sigma_r} \cdot \sqrt{N_{\text{trades/año}}}$$

Donde $r$ = retorno por trade.

### Sortino Ratio

$$\text{So} = \frac{E[r]}{\sigma_{\text{down}}} \cdot \sqrt{N}$$

Donde $\sigma_{\text{down}}$ solo incluye retornos negativos.

### CAGR (Compound Annual Growth Rate)

$$\text{CAGR} = \left(\frac{V_{\text{final}}}{V_0}\right)^{1/T} - 1$$

### MAR Ratio (CAGR / Max Drawdown)

$$\text{MAR} = \frac{\text{CAGR}}{\text{MDD}}$$

---

## 7. Modelo de equity curve

Con fracción fija $f$ y trades independientes:

$$V_n = V_0 \prod_{i=1}^{n} (1 + r_i)$$

Donde $r_i = f \cdot R$ si trade $i$ es ganador, $r_i = -f$ si es perdedor.

El logaritmo del capital:

$$\ln V_n = \ln V_0 + \sum_{i=1}^{n} \ln(1 + r_i)$$

Por el CLT, para $n$ grande:

$$\ln V_n \sim \mathcal{N}\left(\ln V_0 + n \cdot E[\ln(1+r)],\; n \cdot \text{Var}[\ln(1+r)]\right)$$

Es decir, el **capital sigue una distribución log-normal**, y el **log del capital sigue una normal**.

### Crecimiento medio (drift)

$$\mu_{\ln} = E[\ln(1+r)] = W \ln(1 + fR) + (1-W) \ln(1 - f)$$

### Volatilidad del equity

$$\sigma_{\ln} = \sqrt{W \ln^2(1+fR) + (1-W)\ln^2(1-f) - \mu_{\ln}^2}$$

### Probabilidad de alcanzar un objetivo

Para alcanzar un múltiplo $M$ del capital (ej: $M = 2$ para duplicar):

$$P(V_n \geq M \cdot V_0) = \Phi\left(\frac{n \cdot \mu_{\ln} - \ln M}{\sigma_{\ln}\sqrt{n}}\right)$$

---

## 8. La desigualdad fundamental de tu sistema

**Tu sistema es rentable si y solo si:**

$$W \cdot R > 1 - W$$

$$\iff W > \frac{1}{1 + R}$$

Para R:R = 2:1: $W > 1/3 = 33.3\%$. Cualquier win rate por encima del 33% con R:R 2:1 produce edge positivo.

Tu estimación de $W \approx 55\%$ está **muy por encima** del breakeven. El exceso es el edge:

$$\text{Edge} = W - \frac{1}{1+R} = 0.55 - 0.333 = 0.217$$

**21.7 puntos porcentuales de margen** antes de llegar al breakeven. Esto te da enorme margen de error en la estimación.

---

## 9. Condición de crecimiento geométrico positivo

El capital crece si y solo si:

$$\mu_{\ln} > 0$$

$$W \ln(1 + fR) + (1-W) \ln(1-f) > 0$$

Para $f = 0.01$, $R = 2$, $W = 0.55$:

$$0.55 \ln(1.02) + 0.45 \ln(0.99) = 0.55 \times 0.0198 + 0.45 \times (-0.01005)$$
$$= 0.01089 - 0.00452 = 0.00637 > 0 \quad \checkmark$$

**Crecimiento garantizado** (estadísticamente) con estos parámetros.

### ¿Cuándo deja de crecer?

$$W_{\text{mín}}(f, R) = \frac{-\ln(1-f)}{\ln(1+fR) - \ln(1-f)}$$

Para $f = 0.01$, $R = 2$:

$$W_{\text{mín}} = \frac{0.01005}{0.0198 + 0.01005} = \frac{0.01005}{0.02985} = 0.337$$

**Necesitas win rate > 33.7% para crecer con estos parámetros.** Tienes margen enorme.

---

## 10. Glosario de símbolos

| Símbolo | Significado |
|---|---|
| $W$ | Win rate (probabilidad de trade ganador) |
| $R$ | Reward-to-Risk ratio |
| $f$ | Fracción del capital arriesgada por trade |
| $f^*$ | Fracción óptima de Kelly |
| $G$ | Gain de Kelly (tasa de crecimiento por trade) |
| $E$ | Edge (ganancia esperada por unidad arriesgada) |
| $\sigma$ | Desviación estándar |
| $H$ | Entropía |
| $I$ | Información mutua |
| $V_n$ | Capital después de $n$ trades |
| MDD | Maximum Drawdown |
| MAE | Maximum Adverse Excursion |
| MFE | Maximum Favorable Excursion |
