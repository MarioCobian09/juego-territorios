# Pendientes que deja la Fase 0

Hallazgos menores de las revisiones de la Fase 0 que no se arreglaron, con la fase en la que conviene resolverlos. Se guardan aquí porque el registro de trabajo de los subagentes no se versiona.

## Para decidir con el grupo
- **Misiones desequilibradas** (ver [`calibracion.md`](../mapas/calibracion.md)):
  - las de dos continentes ganan poco (0,53–0,66 respecto del equilibrio);
  - «ocupar» y «eliminar» ganan de más (1,4–1,6).
  
  Con bots que no persiguen su misión las cifras son solo indicativas. Conviene decidir después de jugar con personas.

## Fase 1 (cliente)
- Si el defensor tiene un solo ejército, en `defender-chooses` no tiene nada que elegir. Debería resolverse al instante, sin esperar 5 s.
- `attackOdds` necesita un tope para pilas enormes antes de que la interfaz lo llame; la memoria crece como (A+1)·(D+1).
- Definir cómo obtiene el cliente `validActions` y las sugerencias sin el `GameState` completo: o se envían por el canal privado, o se cambian las firmas para que reciban el estado público y la mano propia.
- SPEC-UX-003 CA-1 (un jugador nuevo completa su turno sin leer reglas) es una prueba de usabilidad.

## Fase 2 (servidor)
- `toPublicState` muestra un `cardCount` falso en el lobby para ids de jugador como `"constructor"`. Arreglo: usar `Object.hasOwn` o reservar los nombres de `Object.prototype`.
- `UPDATE_CONFIG` solo compara `maxPlayers` con los jugadores de la sala. Las restricciones por modo (por ejemplo, misiones o cuartel general con 2 jugadores) se rechazan recién en `START_GAME`.
- `validateMap` debería comprobar que `initialArmies` alcanza para los territorios que recibe cada jugador.
- Considerar que `applyAction` restaure el RNG desde `state.rngState` en vez de recibirlo aparte. Mientras tanto vale el contrato de SPEC-ARQ-003 §4.1.
- Robustez del motor:
  - `startSetup` se atasca si no hay pasos pendientes;
  - `PLACE_NEUTRAL` agotado devuelve `WRONG_PHASE` en lugar de `INVALID_COUNT`;
  - `stopAt` mayor o igual que el origen en `AUTO_ATTACK` da `INVALID_COUNT`, y eso no está documentado en ARQ-002 §5.

## Pruebas que se pueden reforzar (sin urgencia)
- Barajado (estadística débil).
- Regla 6 del validador de mapas.
- Mezcla de símbolos por continente en `clasico`.
- `RangeError` de `tiempoAgotadoCada`.
- `applyTimeout` sin nada pendiente.
- Vigilar el tiempo de las pruebas de propiedades (unos 14 s).
