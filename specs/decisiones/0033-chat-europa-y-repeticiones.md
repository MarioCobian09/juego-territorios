# ADR-0033: chat, mapa de Europa, efectos, estadísticas y repeticiones

Estado: aceptada (2026-12-15). Cierra la Fase 3 y lo de la Fase 4 que no depende de cuentas externas.

## Chat
- Mensaje `chat { text }` de cualquier conectado, también espectadores; el servidor lo difunde a todos con el autor que le consta (nunca el que diga el cliente). Espacios y caracteres de control se limpian; 300 caracteres como máximo; 5 seguidos y luego uno cada 2 s.
- **No se guarda**: los últimos 50 viven en la memoria de la sala y se envían a quien entra. Un reinicio del servidor los pierde. No toca el estado de la partida ni su `seq`.
- Se pinta siempre como texto, nunca como HTML.

## Efectos del mapa
- Se deducen del registro de eventos (`efectosMapa.ts`), no del estado: la conquista se pinta desde el lado del ataque, las tropas viajan, el canje enseña sus cartas y el final lanza confeti. Con `prefers-reduced-motion` no hay movimiento.

## Estadísticas y repeticiones
- **Solo con eventos públicos.** `packages/shared/src/engine/cronica.ts` reconstruye el tablero aplicando los eventos en orden. Una prueba juega partidas completas y compara, tras cada acción, ese tablero con el del motor: si un evento nuevo cambia el tablero y la crónica no lo contempla, la prueba falla.
- El servidor ya guardaba los eventos de cada acción (tabla `acciones`). `GET /api/salas/:codigo/cronica` los entrega **solo si la partida terminó** (404 si no): durante la partida nadie puede consultarlos. No incluye eventos privados (cartas robadas).
- Disponibles mientras la partida siga guardada (7 días). Sin base de datos no hay estadísticas ni repetición.
- Partida local: se acumulan en memoria. Si se recargó la página y se siguió con «Continuar», el principio se perdió y no se enseñan (mejor que enseñar números incompletos).

## Franja de combate
- Siluetas propias de los dos bandos al pie de la batalla: hasta 6 por lado; la de atrás es caballería desde 5 ejércitos y artillería desde 10. Caen con cada baja.

## Mapas
- `europa` (SPEC-MAP-006). «Risk Europa» como modo de juego queda fuera.
- `mundo` y `clasico`: Italia y Balcanes sin las islas del Egeo ni Creta y con la Besarabia ucraniana, para quitar los salientes encimados con Turquía y Ucrania.

## Pendiente, porque necesita cuentas del usuario
- Inicio de sesión con Discord (aplicación y secreto de Discord) y paso a la nube con PostgreSQL (ADR-0009).

## Corregido al revisar
- **Vista general:** con el mar extra quedaba pegada arriba a la izquierda (Nueva Zelanda fuera de la pantalla) y en escritorio recortaba lo que hiciera falta para llenar (medio sur de México). Ahora se centra y solo recorta un 3 %, que es mar.
- **Selector − / + / ✓:** junto a un borde quedaba tapado o fuera (Oceanía, Groenlandia, Alaska en el teléfono). Ahora se mantiene siempre en la zona libre.
- **Mapa desplazado por dentro:** el contenedor podía moverse al enfocar un botón fuera de la vista y el mapa se quedaba corrido; usa `overflow: clip`.
