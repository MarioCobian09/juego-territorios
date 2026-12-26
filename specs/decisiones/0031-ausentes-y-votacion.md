# ADR-0031: Votación sobre ausentes, elegir con ✓, colores vivos y vista del mapa

| Campo | Valor |
|---|---|
| Estado | Aceptada (los colores, sustituidos por ADR-0038) |
| Fecha | 2026-12-13 |
| Relacionadas | SPEC-ARQ-001 §6, SPEC-ARQ-002, ADR-0027, ADR-0029 |

## Contexto
Observaciones del usuario jugando en línea con amigos (reparto por elección). Si alguien se iba, los demás esperaban hasta 2 minutos (o el plazo del turno) antes de que el servidor jugara por él, y después se perdían sus turnos. Pidió que entre todos se vote si se le salta o entra un bot.

## Decisión
- **Cuándo se vota:** a los 10 s de perder la conexión (margen para recargar o cambiar de red); enseguida si salió a propósito. La votación dura 20 s y no detiene la partida.
- **Quién vota:** los humanos conectados que siguen en juego (si no queda ninguno, los eliminados que miran). Cada uno puede cambiar su voto. Los espectadores solo la ven.
- **Resultado:** se cierra con más de la mitad, cuando votaron todos o al vencer. Con empate o sin votos, juega un bot: la partida sigue sin regalar los turnos. Si no hay nadie conectado, no se vota.
- **«Que juegue un bot»:** el servidor juega por ese asiento como con cualquier bot, también al defender y al colocar. **«Saltar sus turnos»:** sus decisiones se resuelven por plazo 1 s después de que le toquen.
- **El asiento no se pierde:** `substitute` va aparte de `isBot`, así que el token sigue valiendo. Al volver, en cualquier momento, recupera el mando y se cierra la votación.
- **Anfitrión sustituido:** otro conectado pasa a ser anfitrión (y sigue siéndolo aunque el primero vuelva).
- **Reinicio del servidor:** como todos faltan a la vez, hay 20 s más de margen y se descartan las votaciones a medias.
- **El motor no participa:** las reglas de la votación son funciones puras en `engine/ausencias.ts`; los plazos son del servidor. La acción `VOTE_ABSENT` no pasa por `validActions` ni por el cerrojo del cliente.
- **Elegir territorio y cuartel:** se toca el territorio y sale un ✓ a su lado, como al mover tropas. El panel con el botón amarillo queda oculto (se abre con ☰); la tarjeta inferior dice qué hay que hacer o el nombre elegido.
- **Colores de jugador más fuertes:** azul, rojo, verde, rosa, naranja y celeste vivos. Se deja la paleta Okabe-Ito, pensada para el daltonismo: el rojo y el verde se distinguen peor con algunos tipos, y para eso queda el emblema de cada jugador.
- **Vista del mapa:** al elegir el mapa (Preparar y sala) se ve su dibujo con un color por continente; los invitados también lo ven.
- **Noticias del servidor** (plazo agotado, un bot juega por alguien): arriba, bajo la fase, unos segundos. Antes salían abajo, tapadas por «Registro».
- **Pruebas sin tocar `dist`:** `CLIENTE_DIST` indica al servidor otra compilación del cliente; `e2e:multi` y la nueva `e2e:ausencia` usan `dist-e2e`, así que se pueden correr con una partida en marcha.

## Consecuencias
- `SPEC-ARQ-001` §6 cambia: un bot puede ocupar el lugar de un ausente.
- En partidas sin otros humanos conectados sigue valiendo lo anterior (D9).

## Segunda ronda de observaciones (2026-12-13)
- **Dados:** puntos oscuros sobre caras claras y claros sobre caras oscuras; luz ambiente, direccional y de relleno más bajas y brillo del ganador reducido, para que siempre se lea el número. Los dados se quedan dentro de lo que se ve y siguen a los dos territorios si la vista se mueve mientras ruedan (antes se quedaban donde se midieron y podían caer en otro territorio). Se comprobó que el generador de dados es parejo (300 000 tiradas, cada cara a menos del 2 % de lo esperado): las rachas de seises son azar normal.
- **Sin botón «Menú de acciones»:** quitado; el panel se muestra u oculta solo según el paso. «Saltar» ya no tapa la columna de botones.
- **Botones de la derecha:** si no caben en la altura (teléfono con la barra del navegador), pasan a una segunda columna y se hacen algo más pequeños; ninguno queda fuera.
- **Colocación sin neutrales:** al terminar de colocar, los territorios propios siguen encendidos (se puede retocar) hasta confirmar con «Siguiente».
- **Textos de reparto:** «Colocación inicial» pasa a «Ejércitos iniciales» (Se reparten solos / Cada quien los coloca, por turnos / Todos a la vez). Las reglas dicen ahora quién elige los territorios: Recomendado, al azar; Oficial 2016, cada quien los elige por turnos.
- **Bonos:** la ventana «Jugadores» lista cada continente con su bono, cuántos territorios tiene el jugador y, al tocarlo, cuáles son.
- **Fronteras:** las curvas entre vértices se suavizan la mitad que antes (`SUAVIDAD` 0,5 en `mapa/suavizar.ts`): más rectas, sin llegar a picos.
- **Pendiente:** territorios amontonados en Europa del Mundo Clásico (hay que redibujar el mapa) y la mira sobre el mapa de los bonos.

**Cambio (ADR-0048):** 5 s de margen y 30 s de votación; quien sigue conectado pero no mira la partida tiene 25 s.
