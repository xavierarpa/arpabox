# Cockpit — Backend bloqueado al iniciar y frontend con loading infinito

> Fecha: 2026-04-26
> Estado: análisis + plan (sin código aún)

## 1. Síntomas observados

- Al levantar el backend (`cockpit/backend npm run dev`) la consola imprime:

  ```
  ArpaBox Cockpit → http://localhost:8000
  [MT5] Cleared stale bridge port for Xavi MT5 - Demo MetaQuotes: port 8890 ✗ (EA not responding)
  [MT5] Cleared stale bridge port for Xavi MT5 - Demo FTMO: port 8891 ✗ (EA not responding)
  [TerminalManager] Terminal c5c370ab launcher exited (code=0)
  [TerminalManager] c5c370ab: stopped → unhealthy
  ```

  …y se queda ahí. No vuelve a haber logs durante decenas de segundos / minutos.

- MT5 abre una ventana con el diálogo de **Login** (server `MetaQuotes-Demo`, login `106055837`) en lugar de auto-conectar silenciosamente.

- En el frontend, la página **Accounts** se queda con el spinner indefinidamente. La petición `GET /api/accounts` nunca recibe respuesta.

- Comprobado con `Get-NetTCPConnection -LocalPort 8000`: el proceso Node escucha en `::8000` pero hay decenas de sockets en estado **CLOSE_WAIT** y varios **Established** atascados. Una `Invoke-WebRequest` a `/api/health` o `/api/accounts` con timeout de 30 s también expira → el servidor está aceptando TCP pero **no procesa requests**.

## 2. Diagnóstico

Hay tres problemas que se combinan.

### 2.1 [Causa raíz] El event loop de Node se bloquea durante el auto-arranque MT5

`cockpit/backend/src/index.ts` lanza al final del bootstrap:

```ts
void (async () => {
  await autoRegisterMt5Accounts();
  await autoConnectMt5AccountsOnStartup();
})();
```

`autoConnectMt5AccountsOnStartup` recorre **secuencialmente** las cuentas MT5 habilitadas y, para cada una, llama a `autoConnect → terminalManager.provision → terminalManager.launch`.

Dentro de `cockpit/backend/src/mt5/terminal-manager.ts` esas funciones usan llamadas **síncronas** que **bloquean el event loop completo de Node**:

| Función | Línea | Llamada | Timeout |
|---|---|---|---|
| `compileEA` | ~390 | `execFileSync('powershell.exe', …, Start-Process MetaEditor64 -Wait)` | **60 000 ms** |
| `killPortableProcess` | ~247 | `execFileSync('powershell.exe', …, Get-CimInstance Win32_Process)` | 15 000 ms |

Mientras `execFileSync` está activo, **ninguna petición HTTP se procesa**, lo que explica por qué:

- `/api/health`, `/api/accounts`, etc. expiran.
- Hay tantos `CLOSE_WAIT` (clientes que cerraron mientras el server estaba congelado).
- El frontend ve la API completamente colgada.

Con dos cuentas MT5 (`MetaQuotes` + `FTMO`), el peor caso es:

```
acc1.compileEA   60s  (bloqueante)
acc1.killPortable 15s (bloqueante)
acc1.waitForHealth 60s (no bloqueante pero secuencial)
acc2.compileEA   60s  (bloqueante)
acc2.killPortable 15s (bloqueante)
acc2.waitForHealth 60s
```

Es decir, hasta ~4 minutos en los que el HTTP API queda muerto en cada arranque.

### 2.2 El portable provisionado no auto-loguea

La captura del MT5 muestra el diálogo **Login** con login `106055837` y server `MetaQuotes-Demo`. Esto significa que el `.ini` generado por `generateIniFile` no llevó password válida o que el usuario nunca llegó a guardarla en `arpabox.credentials.toml`.

Consecuencia: el EA **nunca** levanta su servidor HTTP ⇒ `waitForHealth` agota los 60 s y la cuenta queda `unhealthy`. Esto se repite en cada arranque del backend (no solo en el primero) porque `autoRegisterMt5Accounts` ya borró el `bridgePort` previo al ver el EA caído.

### 2.3 El frontend no tiene timeout ni feedback de error

`AccountsComponent.loadAccounts()` (`cockpit/frontend/src/app/pages/accounts/accounts.component.ts`) hace:

```ts
this.api.getAccounts().subscribe({
  next: data => { ... loading.set(false); },
  error: () => { ... loading.set(false); },
});
```

`HttpClient` de Angular **no tiene timeout por defecto**. Mientras el backend esté bloqueado, la petición nunca termina (ni `next` ni `error`) y `loading` se queda en `true` para siempre. El usuario solo ve el spinner.

## 3. Por qué “antes funcionaba”

Antes:
- O bien las cuentas MT5 ya tenían un EA corriendo y `bridgePort` válido en `arpabox.credentials.toml` → la fase `autoRegisterMt5Accounts` reutilizaba el puerto sano y `autoConnect` salía rápido por la rama `existing.status === 'running'` (sin tocar `compileEA` ni `killPortableProcess`).
- O bien aún no había dos cuentas MT5 habilitadas, así que el coste se notaba menos.

Ahora MT5 se cerró desde el último uso, los EA no responden, `autoRegisterMt5Accounts` limpia los puertos, y `autoConnect` cae en la rama de **provisión completa** que es la que usa `execFileSync`. Esa rama es la que mata el server.

## 4. Plan de acción

### Fase A — Desbloquear el event loop (prioritario, lo soluciona todo)

1. **Sustituir `execFileSync` por equivalentes asíncronos** en `cockpit/backend/src/mt5/terminal-manager.ts`:
   - `compileEA`: usar `execFile` envuelto en `promisify` o `spawn` con promesa que resuelve en `exit`. Mantener el timeout via `AbortController` o `setTimeout`.
   - `killPortableProcess`: idem (es solo un script PowerShell breve).
2. Verificar que ya no quedan `*Sync` en el path caliente del arranque (`grep -nE "execFileSync|spawnSync|execSync" cockpit/backend/src`).

Resultado esperado: aunque la auto-provisión MT5 tarde minutos, `/api/*` responde de inmediato y el frontend carga la lista de cuentas.

### Fase B — Hacer que el arranque MT5 no se atragante con cuentas mal configuradas

3. **Paralelizar `autoConnectMt5AccountsOnStartup`** con `Promise.all` (o `Promise.allSettled`). Hoy es un `for` con `await` ⇒ una cuenta lenta retrasa a las demás.
4. **Recortar `waitForHealth` en arranque** a 15-20 s (no 60 s). Si el EA no respondió en 15 s lo más probable es que sea un fallo de login y nada va a cambiar esperando más.
5. **Saltarse la (re)provisión** si el `portableDir` ya existe y tiene `bridge.set` válido — solo relanzar terminal64 con `/portable /config:bridge.ini`. La recompilación del EA solo debería ocurrir si el `.ex5` falta o el `.mq5` es más nuevo.

### Fase C — Frontend más resiliente

6. En `accounts.component.ts`, añadir un **timeout** (p.ej. `timeout(10_000)` de RxJS) sobre `getAccounts()` para que el spinner se cierre con un mensaje "Backend no responde" en vez de quedarse infinito.
7. Mostrar un banner / toast si `health` falla, con botón **Reintentar**.

### Fase D — MT5 portable: que no aparezca el diálogo de Login

8. Validar que `arpabox.credentials.toml` tiene `password` no vacía para cada cuenta MT5 habilitada **antes** de intentar auto-provisionar. Si no la hay, devolver `failed` con un mensaje claro y no abrir el portable a medias.
9. Revisar `generateIniFile` para asegurar que la sección `[Login]` se escribe con `Login=`, `Password=`, `Server=` y `AutoConfiguration=false`. (Ya hay sospecha de que el portable se lanza sin password.)
10. Si el server no admite la cuenta (Demo creada hace meses, password caducada), exponerlo en la UI Accounts en vez de dejar un MT5 zombie con dialog modal.

## 5. Orden de ejecución sugerido

1. Fase A (1, 2) → arregla el síntoma visible (frontend en loading) en cuanto se reinicia el backend.
2. Fase C (6, 7) → defensa en profundidad para que nunca más se vea spinner infinito.
3. Fase B (3, 4, 5) → arranque rápido y limpio.
4. Fase D (8, 9, 10) → calidad: que no salten ventanas modales en el escritorio del usuario.

## 6. Verificación

- `curl http://localhost:8000/api/health` debe responder `<200ms` durante el arranque del backend, incluso con 2+ cuentas MT5 sin EA.
- `Get-NetTCPConnection -LocalPort 8000` no debe acumular `CLOSE_WAIT`.
- La pestaña **Accounts** del cockpit debe pintar las dos cuentas en menos de 2 s tras abrir el front.
- Si la cuenta no auto-loguea, debe aparecer en la tabla con un badge `bridge: failed` y mensaje, **sin** spinner global.
