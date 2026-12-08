# Plan de implementación: Fase 1, cliente y juego local

> **Para agentes:** SUB-SKILL REQUERIDA: superpowers:subagent-driven-development (ADR-0020). Cada tarea la hace un implementador (Sonnet). **Ahorro de tokens (decisión del usuario):** una revisión por tarea con un solo revisor Sonnet que revisa cumplimiento y calidad (sin ronda de revisión separada para cada uno), máximo 2 rondas de arreglos por tarea, informes breves, y una revisión final única de la rama con Sonnet. No hay agente «probador» aparte: la Tarea 8 trae la prueba de punta a punta.

**Objetivo:** un cliente web (`apps/client`) con el que un grupo juegue una partida completa de `mundo` o `clasico` en un solo navegador, desde celular o computadora, con la interfaz guiada y táctil de SPEC-UX-001.

**Arquitectura:** SPEC-ARQ-005. Capas `ui/`, `flujo/`, `mapa/`, `sesion/`, `almacen/`; solo `sesion/local` importa el motor; la interfaz consume una `Vista` por jugador; el mapa es SVG en el DOM.

**Tecnología:** Vite, React 19, TypeScript estricto, Zustand, CSS plano, Vitest (+ jsdom y Testing Library para componentes), `playwright-core` con el Chrome local para la prueba de punta a punta. pnpm vía `corepack pnpm`.

**Specs:** [SPEC-UX-001](../experiencia/interfaz.md) (flujo y pantallas), [SPEC-ARQ-005](../arquitectura/cliente.md) (capas, `Vista`, `Sesion`, `Paso`), [SPEC-UX-003](../experiencia/asistencia.md) (ayudas), [SPEC-UX-004](../experiencia/camara-zoom.md) §2 modo libre, §4 y §5 (cámara y controles), [SPEC-MAP-001](../mapas/formato-mapas.md) §2.1 (capas del SVG), [ADR-0025](../decisiones/0025-interfaz-tactil-guiada.md), [ADR-0026](../decisiones/0026-mapa-svg-en-fase-1.md).

## Restricciones globales

- Todo el código del cliente en `apps/client` (paquete `@territorios/client`); no se modifica el motor (`packages/shared`) salvo exportar lo que falte en `src/index.ts` (cada cambio, anotado en el informe).
- TypeScript `strict`, `noUncheckedIndexedAccess`. Identificadores del protocolo en inglés; nombres internos, comentarios y **todos los textos de la interfaz en español**.
- Solo `src/sesion/local/**` puede importar de `@territorios/shared` el motor (`applyAction`, `validActions`, `suggest*`, `attackOdds`, `botAction`, `createGame`, …). El resto importa **solo tipos** (`import type`) y datos de mapa. Regla de ESLint (`no-restricted-imports`) que lo hace cumplir.
- Nada de teclas, clic derecho, Shift ni cursor encima como única vía (ADR-0025). Atajos de teclado: solo los de SPEC-UX-001 §5.1, concentrados en un único módulo `src/ui/atajos.ts`; cada uno invoca el mismo manejador que un botón visible. Objetivos táctiles ≥ 44 px. Probado en 390×844 y 1280×800.
- Sin librerías de componentes ni de estado nuevas fuera de las listadas. Sin animaciones salvo transiciones CSS simples. Sin PixiJS ni GSAP.
- Pruebas deterministas (semillas fijas). Cada CA de SPEC-UX-001 y SPEC-ARQ-005 con prueba cuyo nombre lleva el ID: `it("SPEC-UX-001 CA-1: …")`.
- Comandos: `corepack pnpm install`, `corepack pnpm dev`, `corepack pnpm build`, `corepack pnpm test`, `corepack pnpm lint`, `corepack pnpm typecheck`.
- Un commit por tarea, con mensaje `feat(client): …` y la línea `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Rama `fase-1-cliente`.

## Foco de revisión

1. **Jugada inválida desde la interfaz:** el reductor nunca envía una acción que el motor rechace (cantidades fuera de rango, territorios no válidos, fase equivocada).
2. **Doble toque / toque rápido:** no se envían acciones duplicadas ni se pierde la selección.
3. **Información oculta:** la `Vista` y las pantallas nunca muestran cartas ni misión de otro jugador; la pantalla de relevo tapa el mapa con cartas.
4. **Recarga a mitad de acción:** recargar con una colocación pendiente o una conquista sin mover deja una partida jugable (la conquista pendiente es parte del `GameState`; las colocaciones sin confirmar se descartan con aviso).
5. **Pantalla pequeña:** ninguna de las pantallas desborda a 360 px; el panel de acciones nunca tapa el territorio que se está tocando.

---

### Task 1 (Tarea 1): esqueleto del cliente

**Archivos:** `apps/client/{package.json,tsconfig.json,vite.config.ts,index.html,src/main.tsx,src/App.tsx,src/estilos/base.css,src/estilos/variables.css}`, `eslint.config.js` (regla de importaciones), `package.json` raíz (`dev`, `build`), `apps/client/README.md`.

**Interfaces:** consume `@territorios/shared` (workspace). Produce: la app arranca y muestra «Territorios» con el mapa `prueba` cargado de `@territorios/shared`; `corepack pnpm dev` y `corepack pnpm build` funcionan; la regla `no-restricted-imports` falla si un archivo fuera de `src/sesion/local/**` importa valores del motor (se permite `import type`).

- [ ] Prueba (Vitest + jsdom): `App` se renderiza; una prueba de ESLint (script que corre `eslint` sobre un archivo falso en `src/ui/` con un import prohibido) falla como se espera. Nombre: `SPEC-ARQ-005 CA-1: …`.
- [ ] Variables CSS: colores de jugador (6, aptos para daltonismo, cada uno con un emblema/símbolo), espaciados, tamaño mínimo táctil `--toque: 44px`, modo claro/oscuro del sistema.
- [ ] Commit.

### Task 2 (Tarea 2): sesión local, vistas, ayudas y guardado

**Archivos:** `apps/client/src/sesion/{tipos.ts,local/SesionLocal.ts,local/vista.ts,local/ayudas.ts,local/bots.ts}`, `apps/client/src/almacen/almacen.ts`, pruebas en `apps/client/test/sesion/`.

**Interfaces:** produce exactamente `Vista`, `Ayudas`, `Sesion` de SPEC-ARQ-005 §3, más `crearSesionLocal(opciones: { mapa: MapId; jugadores: {id: PlayerId; nombre: string; color: PlayerColor; bot: boolean}[]; config: GameConfig; semilla: number }): SesionLocal` y `restaurarSesionLocal(): SesionLocal | null`. `SesionLocal` además expone `estadoParaGuardar()` solo para el almacén y las pruebas.

- [ ] `enviar` usa `applyAction` con `restoreRng(state.rngState)` y `now = Date.now()` (el cliente, no el motor, conoce el reloj); un rechazo no cambia el estado. Tras cada acción aceptada guarda en el almacén (SPEC-ARQ-005 §5, clave `territorios:partida`, con `version`).
- [ ] `vista(p)`: `publico = toPublicState`, `mano` y `mision` solo de `p` (misión `null` si el modo no tiene), `acciones = validActions`, `ayudas` calculadas con `suggest*` y `attackOdds`. `quienDecide()` devuelve el `currentPlayer` o, en colocación simultánea / elección de cuartel, los jugadores con algo pendiente.
- [ ] Bots: `jugarBots(pasos?)` ejecuta `botAction` hasta que le toque a un humano o termine la partida; con opción `sinPausa` para pruebas.
- [ ] Pruebas: (a) una partida completa de 3 bots por la `Sesion` llega a `GAME_OVER` con la misma semilla que `playGame` y produce el mismo ganador (determinismo); (b) `vista(p)` nunca contiene cartas de otro jugador (comparar con el estado completo); (c) guardar → `restaurarSesionLocal` → estado idéntico (`SPEC-UX-001 CA-7` y `SPEC-ARQ-005 CA-6`); (d) `enviar` rechazado no guarda ni cambia nada; (e) versión distinta del guardado devuelve `null` sin lanzar.
- [ ] Commit.

### Task 3 (Tarea 3): el flujo (pasos y reductor)

**Archivos:** `apps/client/src/flujo/{tipos.ts,paso.ts,reductor.ts,resaltados.ts}`, pruebas en `apps/client/test/flujo/`.

**Interfaces:** consume `Vista` (Tarea 2). Produce `Paso`, `EstadoUI`, `EventoUI`, `pasoActual(vista, ui)`, `reducirUI(ui, evento, vista) → {ui, enviar}` y `resaltados(paso, vista)` de SPEC-ARQ-005 §4. `EventoUI` incluye como mínimo: `tocarTerritorio(id|null)`, `sumar(id)`, `restar(id)`, `todosAqui(id)`, `deshacer`, `sugerir`, `confirmar`, `empezarTurno`, `elegirAtacar`, `elegirMoverTropas`, `terminarTurno`, `elegirDados(1|2|3)`, `tirarUnaVez`, `hastaGanar`, `hastaQuedarme(n)`, `cancelar`, `elegirCantidad(n)`, `moverMinimo`, `moverMitad`, `moverTodosMenosUno`, `confirmarMover`, `canjear(cartas, territorioBono?)`, `ahoraNo`, `defender(1|2)`.

- [ ] Implementa cada paso de SPEC-UX-001 §4.1–§4.7 exactamente: qué territorios son elegibles, cantidades mínimas y máximas, cuándo aparece cada botón y qué `Action` se envía (`PLACE`, `END_PHASE`, `ATTACK`, `AUTO_ATTACK` con `stopAt`, `MOVE_AFTER_CONQUEST`, `FORTIFY`, `TRADE_CARDS`, `DEFEND`, `CLAIM`, `CHOOSE_HQ`, `CONFIRM_PLACEMENT`, `PLACE_NEUTRAL`). Las colocaciones de refuerzo se acumulan en `EstadoUI` y se envían juntas al confirmar.
- [ ] Prueba de propiedades (el foco 1): un «jugador de interfaz» aleatorio (elige eventos válidos para el paso actual, con selecciones y cantidades al azar dentro de lo permitido) juega partidas completas contra bots sobre `prueba` en los dos presets y varios modos con 2–6 jugadores; toda acción de `enviar` es aceptada por `Sesion.enviar`, y la partida termina. Nombre: `SPEC-ARQ-005 CA-2: …`.
- [ ] Pruebas puntuales por paso con los textos de SPEC-UX-001 (`CA-1`, `CA-5`: cada `Paso` tiene un «actual» y un «siguiente» para la barra de fase) y casos de borde: sin ataques válidos → pregunta ofrece solo mover/terminar; canje obligatorio bloquea todo lo demás; conquista con el mínimo igual al máximo; colocar con 1 ejército por poner; toque doble en el mismo territorio no duplica; `cancelar` limpia la selección.
- [ ] Commit.

### Task 4 (Tarea 4): el mapa y la cámara

**Archivos:** `apps/client/src/mapa/{MapView.tsx,camara.ts,insignias.ts,mapa.css}`, `apps/client/src/mapa/recursos.ts` (carga del SVG y de las anclas de `assets/mapas`), pruebas en `apps/client/test/mapa/`.

**Interfaces:** consume tipos de Tarea 2 y el SVG/datos de `assets/mapas/<id>.svg` y `<id>.datos.json`. Produce `<MapView mapaId estado onToque camaraRef />` con `estado: Record<TerritoryId, { color; ejercitos; emblema; resaltado?: "elegible"|"destino"|"seleccionado"|"atenuado"; cambio?: number }>`.

- [ ] El SVG se inserta una sola vez (sin reconstruir al cambiar el estado); los cambios actualizan atributos/clases de los `<path id>` y de una capa de insignias (círculo con color del dueño, número y emblema) colocada en las anclas con tamaño constante en pantalla a cualquier zoom. Resaltados según SPEC-UX-001 §5; capa `#capa-seleccion`.
- [ ] Cámara (`camara.ts`, lógica pura probada aparte): zoom 1×–4× con rueda, botones y pellizco, hacia el punto bajo el cursor/dedos; arrastre con un dedo/ratón; límites del mapa; botón 🌐; un arrastre mayor de 6 px nunca dispara `onToque`; doble toque en el fondo = vista general. Usa Pointer Events para ratón y táctil.
- [ ] Pruebas: matemática de la cámara (zoom hacia un punto fijo, límites, umbral de arrastre) con valores exactos; `MapView` pinta color y número de cada territorio y emite `onToque` con el id correcto; insignias mantienen tamaño a zoom 1× y 4× (`SPEC-UX-004 CA-4` adaptado); con `clasico` y `mundo` cargan sin territorios huérfanos (cada territorio del JSON tiene `<path>` y ancla).
- [ ] Commit.

### Task 5 (Tarea 5): pantallas Inicio, Preparar, Relevo y Resultados

**Archivos:** `apps/client/src/ui/{Inicio.tsx,Preparar.tsx,Relevo.tsx,Resultados.tsx}`, `apps/client/src/estado/app.ts` (store Zustand de la aplicación: pantalla actual, sesión), pruebas en `apps/client/test/ui/`.

**Interfaces:** consume `crearSesionLocal`, `restaurarSesionLocal`, `validateConfig`/`applyPreset` (solo para validar la configuración y mostrar por qué una opción está deshabilitada, importados a través de una función de `sesion/local`). Produce el enrutado de pantallas de SPEC-UX-001 §2.

- [ ] **Inicio:** «Nueva partida» y «Continuar partida» (solo si hay guardada; avisa que descartar pierde la actual). **Preparar:** mapa (tarjetas con nombre, territorios, jugadores permitidos), 2–6 jugadores (nombre, color único, casilla «bot»), preset, modo (con `rounds` si es límite de rondas), validación en vivo con el motivo; botón «Empezar» deshabilitado si es inválido. **Resultados:** ganador y motivo, tabla de territorios y ejércitos, «Revancha» y «Volver al inicio».
- [ ] **Relevo:** pantalla que tapa todo con «Pasa el dispositivo a ● Nombre — [Soy Nombre]»; no se muestra cuando el único humano es quien sigue o cuando solo quedan bots; se muestra también antes de que un humano distinto decida en la preparación y en una defensa elegida por el defensor.
- [ ] Pruebas de componentes con una `Sesion` falsa (`SPEC-ARQ-005 CA-7`): Preparar impide colores repetidos, bloquea modos inválidos (misiones con 2 jugadores) y muestra el motivo; Relevo no deja ver nada hasta pulsar el botón (`SPEC-UX-001 CA-6`, `CA-2`); Continuar recupera la partida.
- [ ] Commit.

### Task 6 (Tarea 6): pantalla de partida I — barra de fase, preparación, canje y refuerzo

**Archivos:** `apps/client/src/ui/partida/{Partida.tsx,BarraFase.tsx,PanelAcciones.tsx,Stepper.tsx,FichaTerritorio.tsx,PanelCartas.tsx,PanelJugadores.tsx,PanelMision.tsx}`, `apps/client/src/ui/partida/partida.css`, pruebas.

**Interfaces:** consume `Sesion`/`Vista` y `flujo/` (Tarea 3), `MapView` (Tarea 4). Produce la pantalla de partida con la estructura de SPEC-UX-001 §3 y los pasos de §4.1–§4.4.

- [ ] `Partida` conecta todo: obtiene la `Vista` del jugador que decide, calcula el `Paso`, pinta el mapa con los resaltados, y envía las acciones del reductor a la `Sesion`; tras cada acción, si le toca a un bot, `jugarBots` y luego relevo si cambia el humano.
- [ ] `BarraFase`: jugador activo (color, nombre, emblema), turno, pasos `Refuerzo → Ataque → Mover tropas → Fin` con el actual resaltado y una línea de estado dinámica («te quedan 4 ejércitos por colocar»). `PanelAcciones` renderiza el panel del `Paso` (preguntas y botones grandes). `Stepper` = `[−] n [+]` con límites y botones auxiliares configurables (Todos aquí, Mínimo, La mitad…).
- [ ] Pasos de preparación, inicio de turno con desglose de refuerzos, canje (cartas con mejor grupo preseleccionado y territorio de bono +2), refuerzo (stepper junto al territorio tocado, contador de pendientes, Deshacer, Sugerir, Confirmar y atacar).
- [ ] `PanelJugadores` (territorios, ejércitos, cartas por jugador, eliminados atenuados), `PanelCartas`, `PanelMision` (con `missionProgress` ya incluido por la `Vista`; solo del jugador actual) y `FichaTerritorio` al tocar un territorio sin acción en curso.
- [ ] Pruebas de componentes con `Sesion` real sobre `prueba` y semilla fija: se puede completar la preparación de una partida de 3 jugadores solo con toques; el refuerzo no permite pasar de los ejércitos disponibles; `Confirmar` solo aparece con 0 pendientes; la barra de fase refleja cada paso (`SPEC-UX-001 CA-5`).
- [ ] Commit.

### Task 7 (Tarea 7): pantalla de partida II — ataque, conquista, mover tropas y fin de turno

**Archivos:** `apps/client/src/ui/partida/{PanelAtaque.tsx,PanelConquista.tsx,PanelMover.tsx,ResultadoTirada.tsx,Registro.tsx}`, ampliaciones de `PanelAcciones.tsx` y `partida.css`, pruebas.

**Interfaces:** consume los pasos `ataque-*`, `defensa`, `conquista`, `mover-*`, `fin` de la Tarea 3. Produce los pasos de SPEC-UX-001 §4.5–§4.7.

- [ ] Panel de ataque: origen y destino con ejércitos, probabilidad de conquista (`Ayudas.probabilidad`), dados `[1][2][3]` con el sugerido marcado, `Tirar una vez`, `Hasta ganar`, `Hasta quedarme con − n +` y `Cancelar`. Tras cada tirada, `ResultadoTirada` muestra los dados y las bajas; las mismas opciones siguen disponibles. Defensa con elección de dados del defensor cuando la configuración lo pide (con relevo).
- [ ] `PanelConquista`: pregunta «¿Cuántos ejércitos mueves?» con `[Mínimo n] [La mitad] [Todos menos 1]` y el stepper; eliminación de un jugador (aviso con cartas heredadas) y canje obligatorio derivado. `PanelMover`: «¿Quieres mover tropas?», origen, destino (solo conectados), cantidad, `Mover` y `Terminar turno`. Aviso «Robaste una carta» sin mostrar cuál a los demás.
- [ ] `Registro` (lista corta de eventos recientes del turno, plegable en celular; no es el chat).
- [ ] Al `GAME_OVER` pasa a Resultados.
- [ ] Pruebas: (a) con `Sesion` real, un turno completo de un humano en `prueba` (refuerzo, un ataque con conquista, mover, terminar) usando solo eventos de interfaz; (b) `Hasta ganar` envía `AUTO_ATTACK` con `stopAt` correcto; (c) `CA-1` y `CA-3` de SPEC-UX-001 (destinos válidos resaltados, turno completo sin teclado: la prueba falla si algún componente del panel usa `contextmenu` o `shiftKey`, o si usa `onKeyDown` fuera de `src/ui/atajos.ts`); (d) el módulo `atajos.ts` implementa exactamente los atajos de §5.1 y cada uno produce el mismo envío que su botón.
- [ ] Commit.

### Task 8 (Tarea 8): adaptación a pantallas, prueba de punta a punta y cierre

**Archivos:** `apps/client/src/estilos/*.css` (puntos de ruptura, hoja inferior en celular), `apps/client/e2e/{jugar.e2e.ts,ayudas.ts}`, script `e2e` en `apps/client/package.json` y en la raíz, documentación.

- [ ] **Responsive:** ancho ≥ 900 px: panel lateral + mapa + panel de acciones inferior; ancho < 900 px: barra de fase compacta, mapa, panel de acciones como hoja inferior que no tapa el territorio tocado (el mapa se desplaza para dejarlo a la vista) y paneles de jugadores/cartas/misión a pantalla completa con botón de cerrar. Sin desbordes a 360 px.
- [ ] **Prueba de punta a punta** con `playwright-core` (`chromium.launch({ channel: "chrome" })`; sin descargar nada): arranca `vite preview`, en 390×844 y 1280×800 crea una partida de 1 humano + 2 bots en `mundo`, juega **solo con toques/clics** (usando un ayudante que consulta la interfaz, no el estado interno) el primer turno completo, luego pone al humano en «auto» (un botón oculto de desarrollo `?auto=1` que pasa a un bot) para llegar a `GAME_OVER`; comprueba: sin errores de consola, sin desbordes (`scrollWidth ≤ clientWidth`), recarga a mitad y «Continuar partida» (`SPEC-UX-001 CA-7`), y guarda capturas en `apps/client/e2e/capturas/` (ignoradas por git). Repite la partida completa en `clasico` (`SPEC-ARQ-005 CA-4`, `CA-5`, `CA-3`).
- [ ] **CA y documentación:** marcar en SPEC-UX-001 y SPEC-ARQ-005 los criterios cumplidos (con historial), actualizar `README.md` (cómo jugar en local: `corepack pnpm dev`), `specs/producto/roadmap.md` (Fase 1 terminada) y escribir `specs/planes/2026-12-05-fase-1-pendientes.md` con lo que quedó para la Fase 2/3.
- [ ] Commit.
