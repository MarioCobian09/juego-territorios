# ADR-0039: Orden de preparación, crear partida y ajustes en vivo

Estado: aceptada (2026-12-20).

## Preparación
- Orden: misión → territorios → capital → ejércitos → se revelan las capitales → turno 1. La misión se anuncia con una carta y se puede ver sobre el mapa.
- La capital puede elegirse en secreto o automática (`hqChoice`).
- El servidor responde con `ack` a cada jugada (colocar en secreto ya no bloquea al cliente) y publica quién terminó (`setupDone`), nunca qué ni dónde.

## Crear partida
Modo, mapa, jugadores y preparación, con tarjetas; «Rápida», «Clásica» o «A mi manera»; solo se muestran las opciones que sirven y un resumen «Así empezará».

## Ajustes en vivo
El anfitrión cambia en Ajustes los dados del defensor y el tiempo por turno, y puede cerrar el turno o la fase (`SET_TURN_TIMER`, `CONFIG_CHANGED`).
