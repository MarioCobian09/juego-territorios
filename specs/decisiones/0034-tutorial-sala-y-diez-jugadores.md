# ADR-0034: tutorial en el turno, sala por pestañas, zonas en el mapa y hasta 10 jugadores

Estado: aceptada (2026-12-15). Pedido del usuario tras probar la versión de ADR-0033.

## Tutorial mientras se juega
- Sustituye a la guía del inicio («Cómo se juega») y a las pistas de abajo: nadie las leía y explicaban fuera de contexto.
- Cada navegador guarda `sabeJugar` (al principio, falso) y las lecciones ya hechas (`territorios:tutorial`). Solo sale **en el turno propio**: oscurece la pantalla, ilumina lo que toca pulsar y lo explica. Lo oscuro deja pasar los toques: enseña, no bloquea.
- Una lección se da por aprendida al hacer lo que pide (o con «Ocultar»). La primera explica cómo se gana en el modo elegido. «Saltar tutorial» lo quita para siempre; en Ajustes se puede volver a ver.
- Código: `apps/client/src/ui/tutorial/` (`lecciones.ts` es una función pura del paso del turno).

## Zonas con bono en el mapa
- El botón 🏅 (o tocar una placa «+N») pinta el mapa por zona en vez de por dueño; la insignia conserva el color del dueño. Al elegir una zona, el resto se apaga y se listan los territorios que faltan y quién los tiene. La tabla de antes sigue en «Tabla».

## Sala en línea
- Código y enlace arriba, pestañas Jugadores / Partida / Chat y un pie fijo con «Empezar» o «Listo». En pantalla ancha los jugadores se ven siempre. La configuración va en apartados plegables que enseñan lo elegido. Solo se desplaza cada sección por dentro.

## Hasta 10 jugadores
- `MAX_JUGADORES = 10`; el tope real lo pone cada mapa (`players.max`). Los mapas de antes siguen en 6.
- Cuatro colores más: amarillo, morado, café y lima, cada uno con su emblema.
- No viene en el reglamento, así que se prolongan sus tablas: ejércitos iniciales 7→22 y 8 a 10→20; objetivo corto de Cuartel General, la mitad de los jugadores (7 y 8→4, 9 y 10→5).

## Mapas inventados
- `tools/mapas/ficticio.mjs` genera un mapa completo a partir de manchas de tierra, zonas con nombres y una semilla. La misma semilla da siempre el mismo mapa. Se eligió generarlos **al preparar el juego** y no durante la partida: así cada mapa pasa las mismas pruebas de geometría que los demás y todos los navegadores lo tienen igual.
- Los tres primeros: SPEC-MAP-007.
