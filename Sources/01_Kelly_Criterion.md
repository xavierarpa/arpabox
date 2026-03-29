# Kelly Criterion — Fundamentos

> Fuente principal: Ben Lynn, Stanford — [The Kelly Criterion](https://theory.stanford.edu/~blynn/pr/kelly.html)
> Paper original: John Larry Kelly Jr. (1956), *A New Interpretation of Information Rate*

---

## ¿Qué es el Kelly Criterion?

El Kelly Criterion es una fórmula matemática que determina la **fracción óptima del capital** que se debe apostar (o invertir) en cada oportunidad para **maximizar el crecimiento geométrico del capital a largo plazo**.

No maximiza la ganancia esperada de una sola apuesta. Maximiza la **tasa de crecimiento compuesto** a lo largo de muchas apuestas.

---

## La intuición: por qué no apostar todo

### Caso trivial: moneda segura

Si una moneda **siempre** cae cara, apuesta todo cada vez:

$$V_n = 2^n \cdot V_0$$

Tu riqueza se duplica en cada ronda. Apostar todo es óptimo.

### Caso real: moneda sesgada

Una moneda cae cara con probabilidad $q = 0.6$ y cruz con $p = 0.4$. Si apuestas todo cada vez:

$$E[V_n] = (2q)^n \cdot V_0 = 1.2^n \cdot V_0$$

El valor esperado crece. Pero el **log-wealth** esperado es:

$$E[\log V_n] = q^n (n \log 2 + \log V_0) + (1 - q^n) \log 0 = -\infty$$

**Casi seguramente te arruinas**, porque una sola pérdida destruye todo el capital. El valor esperado sube porque un escenario astronómicamente improbable (ganar TODAS) domina la media. Pero la mediana y la moda son $0$.

> Warren Buffett: *"Para ganar dinero que no tenían y no necesitaban, arriesgaron lo que sí tenían y sí necesitaban. Eso es una insensatez."*

---

## Derivación formal

### Definición del Gain (tasa de crecimiento)

Kelly define la **ganancia** como:

$$G = \lim_{n \to \infty} \frac{1}{n} \log_2 \frac{V_n}{V_0}$$

Donde:
- $V_n$ = riqueza después de $n$ apuestas
- $V_0$ = riqueza inicial
- $\log_2$ = logaritmo base 2 (para poder interpretar $G$ como porcentaje de crecimiento)

**Interpretación**: Si $G = 0.42$, tu riqueza crece un 42% por apuesta en el largo plazo.

### Apostando fracción constante $f$

Si apuestas la fracción $f$ de tu riqueza en cada ronda de una apuesta pareja (1:1):

$$V_n = (1 + f)^W (1 - f)^L \cdot V_0$$

Donde $W$ = victorias, $L$ = derrotas. El gain es:

$$G = \lim_{n \to \infty} \left( \frac{W}{n} \log_2(1 + f) + \frac{L}{n} \log_2(1 - f) \right)$$

Por la Ley de los Grandes Números, $W/n \to q$ y $L/n \to p$, así que **casi seguramente**:

$$G = q \log_2(1 + f) + p \log_2(1 - f)$$

### Maximización

Derivamos respecto a $f$ e igualamos a cero:

$$\frac{dG}{df} = \frac{q}{(1+f) \ln 2} - \frac{p}{(1-f) \ln 2} = 0$$

$$q(1-f) = p(1+f)$$

$$q - qf = p + pf$$

$$f^* = q - p$$

**Para la moneda con $q = 0.6$, $p = 0.4$:**

$$f^* = 0.6 - 0.4 = 0.2$$

Apuesta el **20% del capital** cada vez. El gain máximo es:

$$G_{\max} = 1 + p \log_2 p + q \log_2 q$$

Para $p = 0.4$, $q = 0.6$: $G_{\max} \approx 0.029$ (2.9% por apuesta).

---

## Caso general: odds no parejas

### Dados cargados (odds $b$:1)

Si ganas con probabilidad $q$ y cobras $b$ veces tu apuesta (odds de $b$:1):

$$G = q \log_2(1 + bf) + p \log_2(1 - f)$$

Maximizando:

$$f^* = \frac{bq - p}{b} = \frac{bq - (1 - q)}{b}$$

### Fórmula Edge/Odds

Kelly demostró que la fracción óptima se puede expresar de forma elegante:

$$\boxed{f^* = \frac{\text{edge}}{\text{odds}}}$$

Donde:
- **Edge** = ganancia esperada por unidad apostada = $bq - p$
- **Odds** = pago por unidad apostada si ganas = $b$

### Ejemplo: dado cargado

Un dado muestra 6 con probabilidad $q = 0.2$ (en vez de $1/6$). Odds = 5:1.

- Edge = $5 \times 0.2 - 0.8 = 0.2$ (misma que la moneda sesgada)
- Odds = 5
- $f^* = 0.2 / 5 = 0.04$ → apuesta solo el **4% del capital**

**Mismo edge, mayor riesgo → menor fracción.** La intuición es perfecta: la fracción óptima es proporcional a la recompensa e inversamente proporcional al riesgo.

---

## Propiedades fundamentales del Kelly

| Propiedad | Descripción |
|---|---|
| **Maximiza el crecimiento geométrico** | No la ganancia esperada de una sola apuesta |
| **Evita la ruina** | Nunca apuesta el 100% si hay probabilidad de perder |
| **Es óptima a largo plazo** | Con suficientes apuestas, supera cualquier otra estrategia constante |
| **$f^* = 0$ si no hay edge** | Si $q \leq p$ en apuesta pareja, no apuesta nada |
| **$f^* = 1$ solo si $q = 1$** | Solo apuesta todo si la victoria es segura |
| **La curva de $G$ es cóncava** | Apostar más que Kelly reduce el crecimiento, apostar el doble de Kelly da $G = 0$ |

---

## La paradoja de Kelly

Desde la definición clásica de "neutral al riesgo" (acepta cualquier apuesta con EV positivo), deberías apostar todo tu capital en cualquier apuesta con ventaja, por mínima que sea.

Pero si lo haces... **casi seguramente te arruinas**.

Esto es más paradójico que la paradoja de San Petersburgo. El juego de Kelly justifica rigurosamente lo que el sentido común ya sabe: **no arriesgues todo lo que tienes, aunque las probabilidades estén a tu favor**.

---

## Tabla de referencia rápida

| Escenario | $q$ | $p$ | Odds | Edge | $f^*$ | $G_{\max}$ |
|---|---|---|---|---|---|---|
| Moneda 60/40 | 0.60 | 0.40 | 1:1 | 0.20 | 20.0% | 2.9% |
| Moneda 55/45 | 0.55 | 0.45 | 1:1 | 0.10 | 10.0% | 0.72% |
| Moneda 51/49 | 0.51 | 0.49 | 1:1 | 0.02 | 2.0% | 0.03% |
| Dado cargado q=0.2 | 0.20 | 0.80 | 5:1 | 0.20 | 4.0% | 0.55% |
| Dado cargado q=1/3 | 0.333 | 0.667 | 5:1 | 1.0 | 20.0% | ~11.9% |

---

## Relación con la Teoría de la Información

Kelly descubrió algo profundo: el gain máximo es exactamente la **tasa de transmisión** $R$ de un canal binario ruidoso de Shannon que invierte bits con probabilidad $p$:

$$G_{\max} = R = 1 + p \log_2 p + q \log_2 q$$

Esto es también la **información mutua** entre la entrada y la salida del canal.

Shannon definió la información con logaritmos base 2 de probabilidades por razones abstractas que nada tenían que ver con dinero, utilidad o juegos de azar. Y sin embargo, **encaja perfectamente con estos juegos**.

Kelly generalizó esto: para cualquier sistema de apuestas basado en información recibida por un canal con tasa de transmisión $R$:

$$G_{\max} = R$$

**La ganancia máxima posible es exactamente la calidad de tu información.**

---

## El experimento de Haghani y Dewey

Victor Haghani y Richard Dewey dieron $25 a 61 profesionales con formación cuantitativa/financiera. Simularon una moneda con $q = 0.6$ y les dejaron apostar libremente durante 30 min (~300 flips). Pago máximo: $250.

Con Kelly óptimo, ~95% debería haber alcanzado el máximo.

**Resultados reales:**
- Solo **21%** alcanzó $250
- **33%** perdió dinero (peor que apostar una cantidad fija mínima)
- **28%** se arruinó completamente

**Conclusión**: Incluso entre "expertos", la mayoría no sabe dimensionar posiciones correctamente. Encontrar apuestas favorables es inútil si no sabes cuánto apostar.

> Fuente: Haghani & Dewey, *"Rational Decision-Making Under Uncertainty: Observed Betting Patterns on a Biased Coin"* (SSRN, 2016)
