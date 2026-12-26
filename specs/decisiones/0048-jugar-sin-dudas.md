# ADR-0048: Preparación clara, poderes en el mapa y ver todo lo que pasa

Estado: aceptada (2026-12-25). Pedido por el usuario tras probar el juego. Cambia ADR-0030, ADR-0031, ADR-0040 y ADR-0046 en lo que se dice.

## Antes de jugar
- La preparación va en filas siempre visibles; «Rápida» y «Clásica» quedan como botones pequeños «Rellenar como».

## Poderes
- Van en una barra abajo, con su estado (listo, recargando, ya puesto, funciona solo). Sin listas de nombres de territorios: se elige tocando el mapa, que apaga lo que no se puede elegir.
- Sobre cada arsenal o fortaleza listos flota un botón pequeño (se toca más grande de lo que se ve).
- Tocar un lugar dice qué es y qué hace; la primera vez que se consigue uno, un aviso corto lo explica.
- Mover tropas se puede cancelar (✕) y la cantidad sube y baja. Cada territorio conserva siempre al menos 1.

## Ver lo que pasa
- Los bots esperan a que se vea cada cosa: aviso de turno, dados, misiles, fábricas, escudos y traslados (las esperas se suman, `engine/presentacion.ts`). En local, también antes de la primera jugada tras tu turno.
- Las tropas que mueven otros se ven viajar (convoy, barco o avión); cruzan el borde del mapa si ese es el camino corto.
- La carta que gana otro es solo una línea en la franja de turno.
- El conteo de refuerzos y la franja no salen mientras aún se ven dados.

## Cuando alguien se va
- Si se desconecta: 5 s de margen y votación de 30 s (bot o saltar turnos).
- Si sigue conectado pero no mira (otra app, pantalla apagada) cuando le toca: 25 s y la misma votación. El cliente avisa con `presence` y `seen`.

## Estadísticas
- Se quita el botón y la ventana en partida: los datos ya se ven en Jugadores y en los resultados. El botón Jugadores usa su dibujo.
