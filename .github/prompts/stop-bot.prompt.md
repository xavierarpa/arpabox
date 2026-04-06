---
description: 'Detiene el bot de trading ArpaBox que está corriendo en segundo plano'
agent: agent
tools:
  - run_in_terminal
---

El usuario quiere detener el bot de trading que está corriendo en segundo plano.

## Pasos

1. Busca procesos Python activos que estén ejecutando el bot: usa `Get-Process python* | Select-Object Id, ProcessName, CommandLine` o revisa las terminales activas
2. Identifica el proceso del bot (busca `-m tools bot` o `-m tools agent` en la línea de comando)
3. Pide confirmación al usuario mostrando qué proceso se va a matar
4. Detén el proceso con `Stop-Process -Id {PID}` o envía Ctrl+C a la terminal correspondiente

## Alternativa

Si el bot se lanzó en una terminal de VS Code, simplemente envía la señal de interrupción (KeyboardInterrupt) — el bot tiene un handler que cierra posiciones y desconecta limpiamente.
