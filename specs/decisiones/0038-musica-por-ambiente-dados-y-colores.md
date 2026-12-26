# ADR-0038: Música según cómo vas, dados siempre en su sitio y diez colores nuevos

Estado: aceptada (2026-12-16). Sustituye la música de ADR-0030 y los colores de jugador de ADR-0031 y ADR-0034.

## Música
- Sale `musica.mp3` (89 MB) y entran tramos cortos en OGG (unos 8 MB): `menu`, `normal-01…10`, `ganando-01…06` y `perdiendo-01…05`. El usuario confirmó el 2026-12-16 que tiene permiso para usarlos y publicarlos.
- Es **individual**: cada jugador oye cómo va él. Suma 60 % de territorios y 40 % de ejércitos (en «Reinos», las coronas) y se compara con lo que le tocaría a partes iguales entre los vivos: ganando desde 1,35 veces si además va primero, perdiendo por debajo de 0,65. Para volver a normal hay que cruzar 1,2 o 0,8, y pasan al menos 25 s entre cambios.
- Solo usa datos públicos: no delata misiones, cartas ni pujas. Primera ronda, espectador y repetición: normal.
- Los tramos se enlazan con el reloj de Web Audio, sin corte; al cambiar de ambiente hay un fundido de 2 s. Con la música en silencio no se descarga nada.
- Los iPhone antiguos no abren OGG: solo en ellos se carga `@wasm-audio-decoders/ogg-vorbis`.

## Dados
Se descolocaban por tres causas:
- La cámara se daba por quieta al salir y volver deprisa al mismo ataque. Ahora cada enfoque empieza de cero y los dados esperan a que los dos territorios dejen de moverse.
- El tiempo transcurrido se multiplicaba entero por la velocidad, así que tocar ×2 a media tirada daba un salto. Ahora se suma cuadro a cuadro.
- Los dados se separaban después de ajustarlos a la pantalla. `batalla/disposicion.ts` separa primero y mete en pantalla después.

La flecha del ganador va a ras del tablero, por debajo de los dados, y solo ocupa el hueco entre los dos.

## Colores
- Los eligió el usuario: azul `#348ACB`, rojo `#D83B35`, verde `#399447`, rosa `#DF6397`, naranja `#ED812B`, turquesa `#24AFA5`, amarillo `#EBC52C`, morado `#9147B8`, negro `#292929` y blanco `#E8E8E8`. Son los mismos en modo claro y oscuro. Turquesa, negro y blanco ocupan el sitio de celeste, café y lima; los identificadores del motor no cambian, así que las partidas guardadas siguen valiendo.
- Lo demás se ajustó a ellos: sobre blanco y amarillo el texto y los números pasan a oscuro (`conColor`), lo neutral y lo que está sin dueño es piedra cálida en vez de gris, y en «Reinos» el blanco y el negro se apagan menos sobre el pergamino.

## Consecuencias
- El MP3 sigue en el historial de git; quitarlo exige reescribirlo.
- La música suena también en la versión publicada.

Nota (2026-12-26): cada tramo da ahora dos vueltas antes de cambiar de ambiente; ver ADR-0051.
