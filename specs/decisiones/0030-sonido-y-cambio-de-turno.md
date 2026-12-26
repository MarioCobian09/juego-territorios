# ADR-0030: Sonido sintetizado y cambio de turno

| Campo | Valor |
|---|---|
| Estado | Aceptada (la música, sustituida por ADR-0038) |
| Fecha | 2026-12-12 |
| Relacionadas | SPEC-UX-002, ADR-0010, ADR-0029 |

## Contexto
Empieza la parte de «se siente vivo» de la Fase 3. El usuario pidió efectos futuristas, suaves y minimalistas, una batalla que se oiga desde lejos, música de fondo con volumen y un cambio de turno menos brusco, con la carta ganada a la vista.

## Decisión
- **Efectos por código** (`src/audio/efectos.ts`, Web Audio) en vez de archivos con Howler.js: sin descargas, sin licencias y cada sonido se ajusta con números. Cada uno es una receta de tonos y ruido filtrado; las explosiones llevan un eco compartido.
- **Cuándo suena:** lo que nace de un gesto, donde ocurre (tocar, colocar, dados); lo que pasa solo (fase, menús, bots), en `useSonidos.ts`. El audio se activa con el primer toque y se calla con la pestaña oculta. El sonido nunca detiene el juego: si falla, se ignora.
- **Música:** `apps/client/public/audio/musica.mp3`, dentro del repositorio (89 MB; decisión del dueño el 2026-12-14, aunque el repositorio es público y la licencia no está confirmada). Si no está, el juego funciona igual. Se lee por partes, en bucle, y sigue donde iba al recargar.
- **Ajustes (⚙)** sustituye al botón ✕: volumen de música (25 %) y efectos (60 %), silencio y «Salir al inicio». Se guardan en el navegador. No detiene la partida.
- **Sin relieve:** se probó levantar los dos territorios como piezas 3D y se descartó; el usuario los prefiere al nivel del mapa, con lo demás oscurecido.
- **Giro e inclinación cuadro a cuadro** (`mapa/postura.ts`), con la curva de la cámara, en vez de una transición de CSS: el primer tramo del zoom se veía borroso.
- **Solo los dos que pelean en color** (`resaltarPelea`): se aplica al pintar. Antes se heredaba del estado previo, que venía sin oscurecer cuando el defensor elegía sus dados.
- **Números del combate** pegados a los lados de la tarjeta de fase mientras dura la tirada; bajan con cada dado roto. Los círculos del mapa se ocultan en ese momento.
- **Cambio de turno:** «Recompensa» (la carta ganada; boca arriba solo para su dueño, de los demás se ve el dorso) y una franja con el jugador que empieza y el orden de turnos. No detiene la partida ni atrapa toques. Con movimiento reducido no aparece. En línea sustituye a la ventana de jugadores, que queda solo en la colocación inicial.
- **Cambio de fase:** el nombre anterior sale hacia un lado y entra el nuevo.
- **HUD:** «Finalizar» (más delgado) y las pestañas tienen el mismo ancho que la tarjeta de fase; la tarjeta del rival mide lo mismo que la del jugador también en el teléfono en horizontal; los círculos del mapa no pasan de 1,35 veces su tamaño.
- **En la pelea lo demás se apaga más** (26 % en vez de 45 %): los colores claros, como el naranja, seguían pareciendo encendidos.
- **Selector al colocar, con ratón:** el − / + aparece con solo pasar el cursor por cualquier parte de un territorio propio (no hace falta acertar al círculo) y se queda en él hasta pasar por otro. Antes, con un país tocado, el cursor ya no abría los demás.
- **Explosión y marcha rehechas:** cañonazo con estampido, golpe grave, rumor y dos rebotes; la marcha son varias botas casi a la vez, sin tono.
- **Final de la partida:** la última batalla termina de verse y el mapa final queda a la vista 1,6 s antes de pasar a resultados; en el modo de misiones, los resultados revelan la misión de cada jugador.
- **Cuarteles a la vista** (SPEC-REG-003 §4): estrella sobre el círculo, con el color de quien lo fundó. Faltaba: el modo se podía jugar, pero nadie veía qué capturar.
- **Prueba `corepack pnpm e2e:modos`:** juega misiones, cuartel general y límite de rondas hasta la pantalla final en un navegador real.
- **Jugador eliminado** (SPEC-UX-002): al acabar la batalla, franja «Beto ha sido eliminado», quién lo hizo y cuántas cartas se lleva, con un golpe grave; no detiene la partida. Al eliminado se le abre además una ventana con «Seguir mirando» y «Salir al inicio». En un mismo dispositivo, la ventana sale solo cuando ya no queda ningún humano. Si la eliminación acaba la partida, se pasa directo a resultados.
- **«Detener»** (ataque «Hasta ganar») va encima de los controles de zoom y de los nombres de los territorios; en el teléfono, más abajo que antes, para no tapar los dados. Mientras hay nombres de ataque no se muestra «Turno de …», que en línea se pintaba encima.
- **Ventana «Jugadores» en línea:** si el turno cambiaba antes de que se cerrara sola, quedaba abierta tapando el mapa. Ahora se cierra siempre.
- **Prueba `e2e:multi`** al día con el diseño de ADR-0029 (horizontal, HUD nuevo) y plazo de 1 minuto: con 30 s las animaciones se comían buena parte del turno.

## Consecuencias
- La música viaja con el repositorio: cada clon descarga 89 MB más, y quitarla después del historial exige reescribirlo.
- Antes de publicarlo fuera de casa hay que confirmar la licencia de la música y conviene un archivo más corto o comprimido.

**Cambio (ADR-0048):** la carta que gana otro jugador ya no se anima; es una línea en la franja de turno.
