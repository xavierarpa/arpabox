# Utilidad Logarítmica de Bernoulli

> Fuente: Ben Lynn, Stanford — [Daniel Bernoulli's Utility](https://theory.stanford.edu/~blynn/pr/utility.html)
> Paper original: Daniel Bernoulli (1738), *Specimen Theoriae Novae de Mensura Sortis*

---

## 1. El problema: la Paradoja de San Petersburgo

Juego: lanza una moneda hasta que salga cara. Si sale cara en el flip $n$, cobras $2^n$ dólares.

Valor esperado:

$$E = \frac{1}{2} \cdot 1 + \frac{1}{4} \cdot 2 + \frac{1}{8} \cdot 4 + \cdots = \frac{1}{2} + \frac{1}{2} + \frac{1}{2} + \cdots = \infty$$

Según el EV, deberías pagar **cualquier cantidad** por jugar. Pero nadie pagaría más de ~$20.

La resolución real es simple: **en la realidad, las recompensas son finitas**. El mayor jackpot de lotería en EEUU fue ~$2 mil millones ($< 2^{31}$). Si capamos en el flip 32, el EV = $16.50.

---

## 2. La contribución real de Bernoulli: Log Wealth

Lo que Bernoulli aportó de verdad no fue resolver la paradoja (no la resolvió). Su contribución fue definir cómo medir el poder del dinero.

### Los dos axiomas de Bernoulli (Sección 10)

Ante un pequeño incremento de riqueza:

1. **El incremento de utilidad es proporcional al incremento de riqueza.**
2. **El incremento de utilidad es inversamente proporcional a la riqueza actual.**

Matemáticamente:

$$dy = k \frac{dx}{x}$$

Integrando:

$$y = k \ln x + c$$

Eligiendo $k = 1$, $c = 0$:

$$\boxed{u(x) = \ln x}$$

**La utilidad es el logaritmo de la riqueza.**

### ¿Por qué es inversamente proporcional?

Bernoulli lo ilustra con un argumento de divisas: si Alice tiene 1 millón AUD y Bob tiene 1 millón GBP, y 1 GBP = 2 AUD, entonces:
- Si Alice recibe 1 GBP, su incremento de utilidad es el doble que el de Bob al recibir 1 GBP
- Alice tiene la mitad de riqueza que Bob (en GBP)
- Generalizando: incremento de utilidad ∝ 1/riqueza actual

**Experiencia personal**: el autor nota que con el tiempo, lo que consideraba "cambio de bolsillo" fue aumentando conforme su riqueza creció. Un cupón de $5 le importaba menos. Bernoulli predijo esto matemáticamente.

---

## 3. Implicaciones prácticas

### 3.1 Doble o nada: mal negocio

Tienes 100 ducados. ¿Apuestas 50 a cara o cruz justa?

$$E[\ln V] = \frac{\ln 50 + \ln 150}{2} = \ln \sqrt{50 \times 150} = \ln 86.6$$

Es como **perder** ~13 ducados sin hacer nada. Una apuesta justa es una **pérdida** en utilidad logarítmica.

¿Cuánto necesitas ganar para que doble-o-nada sea aceptable?

$$\frac{\ln(x/2) + \ln(2x)}{2} = \ln x$$

Respuesta: debes ganar el **doble** (no solo recuperar) para compensar el riesgo de perder la mitad.

**Para un "neutral al riesgo" real (según Bernoulli): doble-o-mitad, NO doble-o-nada.**

### 3.2 Apuesta óptima en doble-o-mitad

Empezando con 100 ducados, maximizar:

$$\frac{\ln(100 - x/2) + \ln(100 + x)}{2}$$

Resultado: $x = 50$. Arriesga la mitad, espera un 50% de ganancia, arriesga un 25% de ruina.

### 3.3 No pongas todos los huevos en una cesta

Tienes 4000 huevos seguros y 8000 para transportar. Cada cesta tiene 10% de fallo catastrófico.

- EV = $4000 + 0.9 \times 8000 = 11200$ huevos (sin importar nº de cestas)
- 1 cesta: utilidad equivalente a 10751 huevos
- 2 cestas: utilidad equivalente a 11034 huevos
- $n \to \infty$ cestas: utilidad → 11200 (pero nunca alcanza)

**Diversificar siempre mejora la utilidad logarítmica, aunque el EV sea idéntico.** Esto es la desigualdad AM-GM en acción.

### 3.4 Seguros: cuándo comprar

Barco con mercancía de 10000 rublos, 5% de probabilidad de naufragio. Seguro: 800 rublos.

- Sin seguro: $0.95 \ln(x + 10000) + 0.05 \ln x$
- Con seguro: $\ln(x + 9200)$

El seguro vale la pena si tu riqueza actual $x < 5043$. Si eres más rico, puedes autoasegurarte.

**Conclusión**: los pobres deben comprar seguros, los ricos no. Esto es consecuencia directa de la utilidad logarítmica.

---

## 4. La desigualdad de Jensen y la concavidad de log

La función $\ln$ es **cóncava**. Por la desigualdad de Jensen:

$$E[\ln X] \leq \ln E[X]$$

**El log del valor esperado siempre es mayor que el valor esperado del log.**

Esto explica por qué:
- Apostar en un juego justo (EV = 0) siempre **reduce** la utilidad esperada
- Diversificar siempre **mejora** la utilidad esperada
- El crecimiento geométrico siempre es menor que el crecimiento aritmético

### Aplicación directa al trading

Si tu sistema tiene EV positivo pero alta varianza, la desigualdad de Jensen te dice que tu **crecimiento real** será menor que lo que el EV promete. Con varianza suficientemente alta, puedes tener EV positivo y aún así perder dinero a largo plazo.

---

## 5. Media geométrica vs. media aritmética

Dos personas: Smith tiene $1, Jones tiene $10000.

- Media aritmética: $(1 + 10000)/2 = 5000.5$
- Media geométrica: $\sqrt{1 \times 10000} = 100$

$100$ es mucho más representativa: es igualmente difícil llegar de $1 a $100 que de $100 a $10000 (necesitan la misma tasa de crecimiento: 100×).

**En trading, siempre usa la media geométrica para evaluar rendimientos:**

$$\bar{R}_{\text{geom}} = \left(\prod_{i=1}^{n} (1 + r_i)\right)^{1/n} - 1$$

Donde $r_i$ es el retorno de cada trade. No la media aritmética.

---

## 6. Shannon's Demon

El concepto de Bernoulli se puede aplicar a portafolios. Si un activo hace un "random walk geométrico" (doble-o-mitad), mantener un ratio fijo de cash/activo genera ganancias.

Supongamos 50% cash, 50% activo que cada periodo sube 100% o baja 50% con igual probabilidad:

| Periodo | Activo | Cash | Total | Rebalancear a 50/50 |
|---|---|---|---|---|
| 0 | 100 | 100 | 200 | - |
| 1 (sube) | 200 | 100 | 300 | 150/150 |
| 2 (baja) | 75 | 150 | 225 | 112.5/112.5 |

Sin rebalanceo: 200 → 200 (el activo doble-y-mitad vuelve al mismo sitio). Con rebalanceo: 200 → 225. **Ganancia del 12.5% gratis** por la concavidad de log.

Este es el "Shannon's Demon" y es la justificación matemática del rebalanceo de portafolio.

---

## 7. Historia: de Bernoulli a Kelly

| Año | Evento |
|---|---|
| 1738 | Bernoulli publica sobre utilidad logarítmica |
| 1951 | Henry Latané aplica log-wealth a portafolios de acciones |
| 1954 | Leonard Savage: "la curva log es el prototipo de función de utilidad" |
| 1956 | John Larry Kelly Jr. publica el Kelly Criterion |
| 1959 | Harry Markowitz dedica un capítulo a maximizar log-wealth |
| 1960s | Paul Samuelson arremete contra log-wealth (economist pushback) |
| 1998 | LTCM colapsa (un insider tenía 80% de su riqueza en el fondo) |
| 2016 | Haghani & Dewey demuestran que los "expertos" no saben dimensionar |

> **La historia muestra un patrón**: cada vez que se ignora el log-wealth, hay catástrofes. LTCM, FTX, y miles de traders individuales han demostrado la misma lección que Bernoulli enseñó en 1738.

---

## 8. Conexión con ArpaBox

Tu sistema ya implementa ideas de Bernoulli implícitamente:

| Principio de Bernoulli | Implementación ArpaBox |
|---|---|
| Nunca apostar todo (log de 0 = -∞) | SL al 1% del capital |
| Diversificar reduce riesgo sin reducir EV | Entradas fragmentadas (0.5/0.618/0.764) |
| La utilidad marginal decrece | No operar más de 3 trades al día |
| Más información = mejor decisión | Filtro MM500 + horarios de liquidez |
| Rebalanceo mejora retornos | Mover SL a breakeven (rebalanceo implícito) |

> La lección de fondo de Bernoulli, escrita en 1738 y validada incontables veces desde entonces: **no maximices el valor esperado de tu riqueza; maximiza el valor esperado del logaritmo de tu riqueza.** La diferencia entre ambos objetivos es la diferencia entre un trader que explota y uno que sobrevive.
