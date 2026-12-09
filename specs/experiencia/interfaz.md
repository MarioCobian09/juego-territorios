# SPEC-UX-001: Interfaz y flujo de pantallas

| Campo | Valor |
|---|---|
| Estado | Aceptada (Fase 1: juego local; lobby en línea, chat y espectadores en la Fase 2) |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-UX-002, SPEC-UX-003, SPEC-ARQ-002, SPEC-ARQ-005, ADR-0025 |

## 1. Principios (ADR-0025)
- **Táctil primero, escritorio también:** todo se hace con un clic o un toque; nada exige teclas, clic derecho, Shift ni pasar el cursor. Objetivos táctiles de al menos 44 px. Existen unos pocos **atajos de teclado complementarios** (§5.1): ayudan, pero nunca son la única vía.
- **Números, no fichas:** cada territorio muestra una insignia con el color del dueño y la cantidad de ejércitos. Subir o bajar cantidades se hace con `[−] n [+]`.
- **El juego guía:** la barra de fase siempre muestra dónde estás, y el panel de acciones pregunta «¿qué quieres hacer?» con botones grandes. Solo se pueden elegir acciones válidas (el cliente usa `validActions` del motor).
- **Un mismo cliente para todos los tamaños de pantalla.**

## 2. Flujo de pantallas

Fase 1 (juego local, en un solo navegador):
```
Inicio ──► Preparar partida ──► Partida ──► Resultados
(nueva / continuar)   (mapa, jugadores, reglas)
```
Fase 2 añade: crear sala, unirse con código, lobby con chat y espectadores (se describen en §8).

| Pantalla | Contenido |
|---|---|
| **Inicio** | «Nueva partida» y, si hay una guardada, «Continuar partida». |
| **Preparar partida** | Mapa (tarjetas con miniatura, territorios y jugadores permitidos), jugadores (2 a 6: nombre y color; un jugador puede marcarse como bot), preset de reglas y modo de victoria (opciones inválidas se deshabilitan con la razón). Botón «Empezar». |
| **Partida** | Mapa + barra de fase + panel de acciones (§3–§5). |
| **Resultados** | Ganador y motivo, y estadísticas básicas (territorios y ejércitos por jugador). «Revancha» (misma configuración) y «Volver al inicio». |

## 3. Pantalla de partida: acomodo

Pantalla ancha (escritorio, tableta apaisada):
```
┌──────────────────────────────────────────────────────────────────┐
│ ● Rojo · Turno 7      [1 Refuerzo]─►[2 Ataque]─►[3 Mover]─► Fin   │ barra de fase
├───────────┬──────────────────────────────────────────────────────┤
│ Jugadores │                                                      │
│ ● Rojo 14 │                    MAPA                              │
│ ● Azul 11 │          (zoom y desplazamiento)                     │
│ Mis cartas│                                                      │
│ Misión    ├──────────────────────────────────────────────────────┤
│           │ Panel de acciones: «¿Qué quieres hacer?» [Atacar] …  │
└───────────┴──────────────────────────────────────────────────────┘
```
Pantalla angosta (celular): barra de fase arriba (compacta), mapa al centro, panel de acciones abajo como hoja que ocupa lo mínimo; «Jugadores», «Mis cartas» y «Misión» se abren con botones y cubren el mapa mientras estén abiertos.

- **Barra de fase:** muestra el jugador activo (color y nombre), el turno y los pasos `Refuerzo → Ataque → Mover tropas → Fin`, con el actual resaltado y una línea de estado («te quedan 4 ejércitos por colocar»).
- **Insignias de ejércitos:** siempre legibles a cualquier zoom; crecen suavemente al acercar (SPEC-UX-004 §4).
- **Tocar un territorio sin acción en curso** abre una ficha con nombre, dueño, ejércitos y continente (sustituye al cursor encima).
- **Botones del mapa:** vista general 🌐 y «ir a mis territorios».

## 4. El turno, paso a paso

El panel de acciones cambia con el estado. Cada paso se define con lo que el jugador ve, lo que se resalta y qué acción del motor se envía.

### 4.1 Preparación de la partida (una sola vez)
Según el modo y las opciones (SPEC-REG-003 §2): elegir territorios (`CLAIM`), colocar ejércitos de inicio (`PLACE`, `PLACE_NEUTRAL`, `CONFIRM_PLACEMENT`) y elegir cuartel general (`CHOOSE_HQ`). El panel dice qué toca y cuántos faltan; solo se resaltan los territorios válidos. En la colocación simultánea y en la elección de cuartel, la pantalla de relevo (§6) oculta lo que cada jugador decide.

### 4.2 Inicio del turno
Mensaje «Tu turno, ● Rojo — recibes 7 ejércitos (4 por territorios, 3 por África)» y botón **Empezar**. Si hay canje obligatorio, se abre primero el panel de cartas.

### 4.3 Canje de cartas
Panel con las cartas del jugador; el mejor grupo (`suggestTrade`) viene preseleccionado. Botón **Canjear** (`TRADE_CARDS`, con el territorio del bono +2 sugerido por `suggestBonusTerritory`). Si no es obligatorio, **Ahora no** cierra el panel.

### 4.4 Refuerzo
- Se tocan territorios propios; junto al tocado aparece `[−] n [+]  [Todos aquí]` con el contador «te quedan k». Mientras el contador es 0 no se puede sumar más.
- **Deshacer** quita el último cambio antes de confirmar. **Sugerir** coloca la propuesta de `suggestReinforcements`.
- Cuando no quedan ejércitos aparece **Confirmar y atacar** (envía los `PLACE` y `END_PHASE`).

### 4.5 Ataque
- Panel «¿Qué quieres hacer?»: **Atacar**, **Mover tropas** (pasa a 4.7) y **Terminar turno**. Si no existe ningún ataque válido, el panel lo dice y ofrece pasar a mover tropas.
- **Atacar:** se resaltan solo los territorios propios desde donde se puede atacar; al tocar uno se resaltan solo sus vecinos enemigos; al tocar el objetivo aparece:
  ```
  México (8) ──► Texas (3)      Probabilidad de conquista: 78 %
  Dados: [1] [2] [3·sugerido]
  [Tirar una vez]  [Hasta ganar]  [Hasta quedarme con − 3 +]  [Cancelar]
  ```
  `Tirar una vez` envía `ATTACK`; las otras dos, `AUTO_ATTACK` con `stopAt`. Los dados por defecto son los de `suggestAttackDice`.
- Tras cada tirada se muestran los dados y las bajas, y las mismas opciones siguen disponibles contra el mismo objetivo.
- **Defensa:** si la configuración deja elegir dados al defensor (`defender-chooses`), el panel pasa al defensor con `[1 dado] [2 dados]` (`DEFEND`) tras la pantalla de relevo (§6).
- **Conquista:** pregunta «¿Cuántos ejércitos mueves?» con `[Mínimo n]  [La mitad]  [Todos menos 1]`, un ajuste `[−] n [+]` y **Mover** (`MOVE_AFTER_CONQUEST`). El mínimo y el máximo vienen del motor.
- Si el atacante conquista el último territorio de un rival, se informa de la eliminación y de las cartas heredadas; si hay canje obligatorio, se abre 4.3.

### 4.6 Mover tropas (fortificar)
- Panel «¿Quieres mover tropas?»: **Sí** o **Terminar turno**.
- Tocar origen (se resaltan los propios con más de 1 ejército y camino al menos a otro propio), tocar destino (solo los conectados), ajustar `[−] n [+]`, **Mover** (`FORTIFY`) y después **Terminar turno** (`END_PHASE`). Solo se permite un movimiento por turno.

### 4.7 Fin de turno
Si el jugador ganó una carta se avisa («Robaste una carta»); sin mostrar cuál a los demás. Se pasa a la pantalla de relevo del jugador siguiente. Si hay un ganador, a Resultados.

## 5. Mapa: interacción y resaltados
| Estado de un territorio | Cómo se ve |
|---|---|
| Del jugador activo | Color del dueño; insignia con el número |
| Elegible (acción válida) | Contorno brillante y ligero pulso; el resto se atenúa |
| Seleccionado (origen) | Contorno blanco (`#capa-seleccion`) |
| Destino válido | Contorno de color de acento |
| Bajo cambio pendiente (refuerzo) | Insignia con el cambio, p. ej. `5 (+3)` |

- Zoom: rueda y botones `+`/`−` en escritorio, pellizco en pantalla táctil. Desplazamiento: arrastrar el fondo. Un toque sin movimiento selecciona; un arrastre nunca selecciona.
- Las conexiones marítimas del territorio elegido se destacan con una línea punteada.

### 5.1 Atajos de teclado (complementarios)
Solo en escritorio, pocos y fáciles de recordar; cada uno repite un botón que ya existe y se muestra como pista junto a él (p. ej. «Confirmar · Intro»). Se desactivan cuando hay un campo de texto enfocado.

| Tecla | Hace lo mismo que |
|---|---|
| `Intro` | El botón principal del panel de acciones (Empezar, Confirmar, Mover…) |
| `Esc` | Cancelar / cerrar el panel abierto / quitar la selección |
| `+` / `−` | Acercar / alejar el mapa; con un contador de ejércitos enfocado, sumar / restar 1 |
| `Espacio` | Vista general del mapa |
| `Z` | Deshacer (en el refuerzo) |

No hay más atajos en la Fase 1 y ninguna acción del juego depende de ellos.

## 6. Juego local con varios jugadores
- Entre turnos aparece una **pantalla de relevo**: «Pasa el dispositivo a ● Azul — [Soy Azul]». Hasta que se pulsa, no se ve el mapa con cartas ni misión del siguiente jugador. Con un solo humano y el resto bots no aparece.
- **Mis cartas** y **Misión** solo muestran la información del jugador que tiene el turno (o del que decide en la fase de preparación). Cambiar de jugador siempre pasa por la pantalla de relevo.
- Los bots eligen su jugada con el motor (`botAction`); sus pasos se resumen en el registro de eventos y se pueden saltar.
- La partida se guarda tras cada acción del motor en el almacenamiento del navegador; «Continuar partida» la recupera (SPEC-ARQ-005 §5).

## 7. Accesibilidad
- Los colores de los jugadores se distinguen también para daltonismo: la paleta se elige con ese criterio y cada jugador tiene además un emblema (símbolo) junto a su número.
- Todo el texto tiene buen contraste y el tamaño de la interfaz es escalable.
- Los botones y la información no dependen solo del color.

## 8. Fase 2 (partida en línea; el lobby se detalla en §8.1)
- **Inicio:** apodo (se recuerda en el dispositivo), «Crear sala» y «Unirse con código».
- **Unirse:** apodo y código de 6 caracteres (se normaliza al escribir o pegar; también acepta el enlace entero); un código mal formado se rechaza sin llamar a la red. Si la partida ya empezó o la sala está llena, ofrece «Mirar como espectador» cuando la sala lo permite. Un enlace `?sala=CODIGO` abre esta pantalla con el código escrito, o reentra directo si el dispositivo ya tiene asiento en esa sala.
- **Lobby:** §8.1.
- **Partida en línea:** la misma pantalla de la Fase 1 sin relevo: cada dispositivo es un solo asiento. Las cartas y la misión son solo las del asiento propio. Sin turno, el jugador ve todo el mapa con la barra («Espera a Ana») y sin controles activos. La cuenta atrás del plazo («Plazo: 0:28»; se vuelve urgente en los últimos 10 s) usa el reloj del servidor. Si se pierde la red, una banda propia («Se perdió la conexión. Reconectando…») aparece sobre la partida sin tapar el panel de acciones, y el cliente reconecta solo con su token; un asiento abierto en otra pestaña cierra esta con un aviso («Recarga la página para volver aquí»); los rechazos del servidor se muestran con su texto y un «Entendido».
- **Espectador:** ve lo mismo que un jugador sin turno (mapa, barra, registro y jugadores), con «Mirando como espectador» en lugar del panel de acciones, y sin cartas ni misión de nadie (no existen los botones «Mis cartas» ni «Misión» y nunca recibe esos datos).
- **Plazo agotado:** si el plazo del turno vence, el servidor juega por el jugador (colocación automática y fin de turno) y el registro dice «Se acabó el tiempo de Ana».
- **Resultados:** igual que la Fase 1 y, solo para el anfitrión, «Revancha»: crea una sala nueva con la misma configuración y bots (la sala terminada no vuelve a abrirse) y le muestra el enlace nuevo para pasarlo al grupo.
- **El chat queda fuera (D16).**

### 8.1 Lobby (detalle)
- **Lista de asientos** por orden de asiento: color y emblema, nombre, «Anfitrión», listo / no listo, estado de conexión con texto («Reconectando…», «Ausente»; no solo color) y etiqueta «Bot» para los bots. Contador de espectadores.
- **Cada jugador** puede marcarse «Listo» / «No estoy listo», elegir color (si está ocupado, aviso «Ese color ya está elegido») y «Salir». Salir libera el asiento; cerrar la pestaña o perder la red lo conserva como «Reconectando…».
- **Solo el anfitrión** edita la configuración (los demás la ven en lectura), añade bots, quita jugadores (humanos o bots) y empieza. Cualquier cambio de configuración quita el «listo» a todos. Si el anfitrión sale, el primer humano por orden de asiento pasa a serlo (si solo quedan bots, el primer bot) y se ve en la lista al instante.
- **«Empezar»** está deshabilitado con el motivo a la vista: «Falta que Ana esté lista», «Mínimo 2 jugadores» o el que dé la validación de la configuración para el número de jugadores (p. ej. «Las misiones secretas piden al menos 3 jugadores»). El anfitrión no necesita marcarse listo; los bots siempre lo están.
- **Sala llena** («La sala está llena.»): ni jugadores ni «Añadir bot» entran; quitar a alguien libera el cupo.
- **Lobby vacío:** si pasan 30 minutos sin ningún jugador conectado (por ejemplo, solo quedan bots), la sala se elimina.

## 9. Criterios de aceptación
- [x] CA-1: En la fase de ataque, al seleccionar un origen se resaltan solo los destinos válidos. _Verificado: `test/ui/PartidaAtaque.test.tsx` y `test/ui/Partida.test.tsx` (destinos resaltados = acciones válidas del motor)._
- [x] CA-2: Un jugador sin turno no puede activar ningún control de acción (en juego local: nadie actúa mientras está la pantalla de relevo). _Verificado: `test/ui/Partida.test.tsx` y `test/ui/Relevo.test.tsx` (ni botones ni teclado durante el relevo ni en turno de un bot)._
- [x] CA-3: Todo el turno de un jugador (refuerzo, ataque con conquista, mover tropas, fin) se completa solo con clics o toques, sin teclado; los atajos de §5.1 existen y repiten botones visibles. _Verificado: `test/ui/PartidaAtaque.test.tsx` (turno completo solo con clics; ningún `contextmenu`/`shiftKey`/`keydown` fuera de `ui/atajos.ts`) y e2e (`apps/client/e2e`, turno completo solo con toques en 390×844 y 1280×800)._
- [x] CA-4: Las pantallas de 360 px y de 1280 px de ancho muestran el mapa, la barra de fase y el panel de acciones sin desbordes ni controles tapados. _Verificado: e2e: 360×740, 390×844 y 1280×800 sin desbordes (`scrollWidth ≤ clientWidth`) en cada paso del primer turno; el panel de acciones es una hoja inferior fuera del mapa (no lo tapa) y en celular `Hasta quedarme con n` y `Cancelar` se ven sin desplazar._
- [x] CA-5: La barra de fase siempre indica el paso actual y el siguiente, en todos los pasos del §4. _Verificado: `test/ui/Partida.test.tsx` (tabla de los 14 pasos y pantalla real)._
- [x] CA-6: Un jugador no puede ver las cartas ni la misión de otro sin pasar por la pantalla de relevo. _Verificado: `test/ui/Partida.test.tsx` y `test/ui/Relevo.test.tsx` (el DOM no contiene cartas ni misión mientras está el relevo)._
- [x] CA-7: Recargar la página en mitad de una partida y pulsar «Continuar partida» devuelve exactamente el mismo estado de la partida. Lo que aún no se confirmó (colocaciones pendientes) se descarta y se avisa; el turno vuelve a su inicio. _Verificado: `test/sesion` + e2e: recarga en el 2.º refuerzo, «Continuar partida», el guardado queda idéntico campo a campo y el jugador/turno es el mismo (lo no confirmado se descarta con aviso)._
- [x] CA-8: *(Fase 2)* El enlace de invitación del lobby lleva directamente a la sala. _Verificado: `corepack pnpm e2e:multi` (los dos invitados, en 1280×800 y 360×740, entran abriendo el enlace de invitación que lee la pantalla del anfitrión: la pantalla Unirse ya trae el código escrito, solo escriben el apodo y entran al lobby; un cuarto contexto entra por el mismo enlace como espectador a mitad de partida),  `test/ui/Unirse.test.tsx` (`?sala=ABC234` abre Unirse con el código escrito; con asiento guardado reentra sola), `test/estado/sala-en-linea.test.ts`, `test/ui/Lobby.test.tsx` (el lobby muestra y copia el enlace con `?sala=`) y a mano en el navegador integrado (390×844 y 1280×800) con el servidor real: Inicio → crear sala → lobby → recargar reentra al mismo asiento._

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | §2.1: elementos clave del HUD (banner de fase, barra origen → destino, ayudas, botones laterales). |
| 2026-12-05 | **Aceptada** para la Fase 1 (ADR-0025): interfaz táctil, guiada y con números; acomodo ancho y angosto; flujo del turno paso a paso; pantalla de relevo y guardado en juego local. Se aplazan a la Fase 2 el lobby en línea, el chat y los espectadores (§8). |
| 2026-12-05 | §5.1: atajos de teclado complementarios (Intro, Esc, + / −, Espacio, Z); la interfaz sigue siendo táctil primero. |
| 2026-12-07 | Fase 1 terminada: CA-1 a CA-7 verificados (pruebas de componentes y prueba de punta a punta en 390×844, 360×740 y 1280×800); CA-8 sigue para la Fase 2. Adaptación a pantallas estrechas: barra de fase compacta y panel de ataque compacto (~25 % del alto en celular). |
| 2026-12-07 | §8.1: detalle del lobby de la Fase 2 (asientos, anfitrión, motivos de «Empezar», sala llena, lobby vacío a los 30 min). |
| 2026-12-08 | Fase 2 (Tarea 8): pantallas en línea. Inicio gana «Jugar en línea» (apodo recordado en `localStorage`, «Crear sala», «Unirse con código»); Unirse (código de 6 caracteres normalizado, errores en español sin llamar a la red si el formato falla, «Mirar como espectador»); `?sala=CODIGO` abre Unirse o reentra con el asiento guardado; lobby (§8.1) con enlace, «Copiar enlace» / «Compartir», asientos, configuración editable solo por el anfitrión (`ConfiguracionPartida`, la misma de Preparar) y motivos de «Empezar»; partida en línea sin relevo (cartas y misión solo del asiento propio, espectador con «Mirando como espectador» y sin panel de acciones, «Espera a Ana» y plazo con cuenta atrás); avisos de red en una fila propia sobre la partida, sin tapar el panel de acciones. **Revancha en línea:** solo el anfitrión; crea una sala nueva con la misma configuración y bots y le muestra el enlace para pasarlo al grupo (el protocolo no tiene mensaje para avisar a los demás desde la sala terminada: se les explica que recibirán el enlace nuevo del anfitrión). CA-8 verificado. |
| 2026-12-08 | Fase 2 terminada (Tarea 10): §8 detallado (Unirse, partida en línea, plazo, avisos de red, espectador, plazo agotado) y CA-8 verificado también con la prueba de punta a punta multijugador (`corepack pnpm e2e:multi`: 390×844, 360×740 y 1280×800 sin desbordes en el lobby y en cada paso del primer turno). |
| 2026-12-08 | Ronda de arreglo de la Tarea 8: el Registro muestra «Ana atacó a Beto: 6, 4, 3 – 5, 1 (bajas: 0 y 2)» (dados de cada lado de mayor a menor y bajas de atacante y defensor); al entrar a Resultados se borra el asiento guardado y una sala terminada muestra «La partida ya terminó.» con «Volver al inicio»; aviso en Unirse con `?sala=` mal formado; sin espectadores permitidos se dice. **Deuda (§8):** la revancha no avisa automáticamente a los demás jugadores; hace falta un mensaje `rematch` del servidor (Fase 3), y mientras tanto el texto honesto se mantiene. |
