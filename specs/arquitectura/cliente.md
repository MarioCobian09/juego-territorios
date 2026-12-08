# SPEC-ARQ-005: Arquitectura del cliente

| Campo | Valor |
|---|---|
| Estado | Aceptada (Fase 1) |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-07 |
| Relacionadas | SPEC-ARQ-002, SPEC-UX-001, SPEC-UX-003, ADR-0004, ADR-0005, ADR-0025, ADR-0026 |

## 1. Propósito
Definir cómo se organiza `apps/client` para que la **misma interfaz** sirva en juego local (Fase 1) y en línea (Fase 2) sin tocar las reglas, y para que cada pieza se pueda cambiar por separado. Lo que cambia entre local y en línea es **de dónde viene el estado y adónde se envían las jugadas**; el turno es siempre el mismo y el jugador es solo un dato (`PlayerId`).

## 2. Capas

```
 ┌───────────────────────────── apps/client/src ─────────────────────────────┐
 │  ui/        pantallas y paneles (React) — solo leen la Vista y emiten      │
 │             intenciones; no conocen el motor                               │
 │  flujo/     «qué toca hacer»: transforma Vista + selección en un Paso y    │
 │             en acciones del protocolo (funciones puras, sin React)         │
 │  mapa/      MapView: dibuja el SVG, la cámara y los resaltados             │
 │  sesion/    Sesion (interfaz) · local/ SesionLocal (Fase 1) · remota/      │
 │             SesionRemota (Fase 2) · comun/ (Vista y ayudas de las dos)    │
 │  net/       url, api (HTTP), identidad (token) y conexion (Colyseus SDK)   │
 │  almacen/   guardado de la partida local en el navegador                   │
 └──────────────────────────────────┬─────────────────────────────────────────┘
                                    │ importa (solo SesionLocal)
                     packages/shared: applyAction, validActions, suggest*,
                     attackOdds, botAction, mapas, tipos del protocolo
```

Reglas de dependencia: `ui` → `flujo` y `mapa` → tipos de `sesion`. **Solo `sesion/**` (`local`, `remota` y `comun`) importa valores del motor.** Ninguna otra carpeta del cliente importa `applyAction`, `GameState` ni los manejadores del motor (lo hace cumplir ESLint). `net/` solo conoce el protocolo (tipos) y el SDK de Colyseus (`@colyseus/sdk`); el cliente no importa nada de `apps/server`. Así, pasar a la Fase 2 solo agrega `SesionRemota` y `net/`.

## 3. La Sesión y la Vista

```ts
/** Lo único que la interfaz sabe de la partida, desde el punto de vista de UN jugador. */
interface Vista {
  yo: PlayerId;                        // quién mira y decide ahora
  publico: PublicGameState;            // estado visible para todos
  mano: Card[];                        // cartas de `yo` (nunca las de otros)
  mision: Mission | null;              // misión de `yo` (null si no hay o aún no se revela)
  progreso: MissionProgress | null;    // missionProgress de `yo` (null sin misión)
  acciones: Action[];                  // validActions(estado, yo)
  colocacion: { propios: number; neutrales: number } | null;  // colocacionPendiente(estado, yo) en SETUP_PLACE; null fuera de ella
  ayudas: Ayudas;                      // sugerencias y cálculos ya hechos (abajo)
}
interface Ayudas {
  refuerzos(): Record<TerritoryId, number> | null;       // suggestReinforcements
  canje(): { cartas: [CardId, CardId, CardId]; territorioBono?: TerritoryId } | null;
  dados(origen: TerritoryId): 1 | 2 | 3 | null;          // suggestAttackDice
  desgloseRefuerzos(): { territorios: number; continentes: { id: string; bono: number }[]; canje: number; total: number } | null;  // reinforcementsFor + bonos
  minimoConquista(): { minimo: number; maximo: number; sugerido: number | null } | null;  // sugerido = suggestConquestMove
  moverTropas(origen: TerritoryId): number | null;       // suggestFortifyCount
  probabilidad(origen: TerritoryId, destino: TerritoryId, parar?: number): number;  // attackOdds
}
interface Sesion {
  vista(para: PlayerId): Vista;
  enviar(jugador: PlayerId, accion: Action): { ok: true; eventos: GameEvent[] } | { ok: false; error: ErrorCode };
  suscribir(cb: () => void): () => void;
  eventos(): GameEvent[];              // eventos públicos recientes (para el registro y el resultado de cada tirada)
  quienDecide(): PlayerId[];           // jugadores que pueden actuar ahora (uno, o varios en la colocación simultánea)
}
```

- **`SesionLocal`** guarda el `GameState` completo, genera el RNG con `restoreRng(state.rngState)` en cada envío, llama a `applyAction`, guarda en el almacén tras cada acción aceptada y, si le toca a un bot, juega con `botAction` (con una pausa para que se vea). Es la única que ve las manos y misiones de todos.
- **`SesionRemota`** (Fase 2, `sesion/remota/`) implementa la misma `Sesion` con el estado del servidor: un `Espejo` puro (último estado público, último `private` y eventos recientes; un salto de `seq` pide `resync`; `private` no se empareja con `events`, SPEC-ARQ-002 §6) y la conexión de `net/conexion.ts`. `vista(yo)` = `construirVista(estadoDeMirada(público, snapshot, yo), …)` con el `publico` del servidor; un espectador (`yo` = `""`) recibe una vista sin mano ni misión, `acciones: []` y ayudas vacías. `enviar` comprueba la jugada contra `Vista.acciones` (cualquier cantidad entre los representantes), manda `{ ref, action }` y devuelve `{ ok: true, eventos: [] }` (D12); un cerrojo descarta otro envío hasta la siguiente `seq`, un `error` o 6 s (las jugadas de un mismo lote síncrono, como «colocar y terminar fase», entran todas; solo la primera se comprueba). Los `error` del servidor (también `RATE_LIMITED` y los que no traen `actionRef`, que sueltan el cerrojo) llegan a `ultimoError()` y a `AvisoRed`, nunca a `Partida`. Extras fuera de `Sesion`: `conexion()`, `caida()`, `yo()`, `rol()`, `seq()`, `lista()`, `plazo()` (corrige el reloj con `t`), `ultimoError()`, `cerrar()`. `Partida` solo cambia el `visor`, el `humano` y el relevo con `DatosPartida.local`.
- **Conexión (`net/`):** `urlServidor(env, loc)` (D17), `crearSala()`/`consultarSala()`, asiento (`token` y nombre) en `localStorage` con la clave `territorios:asiento:<codigo>`, y `conectarColyseus`, que resuelve el código a `roomId`, se une con el token y reconecta con retroceso (la reconexión del SDK está apagada: volver a la sala es unirse de nuevo con el token). Un `token: ""` del servidor borra el token guardado. Los cierres 4009 (asiento abierto en otro dispositivo), 4002 (además borra el token guardado), 4003 y 4008 no reconectan y se muestran en `AvisoRed` con «Volver al inicio»; 4001 (apagado de Colyseus) sí reconecta. Los reintentos solo se reponen tras 5 s de conexión estable, y con la sala «no disponible» 12 veces seguidas se muestra «La sala ya no existe o el servidor no responde.».
- La interfaz **nunca** recibe el `GameState` completo: ver la mano de otro jugador es imposible por construcción.

## 4. El flujo (módulo `flujo/`)

Función pura central:
```ts
type Paso =
  | { tipo: "reclamar" } | { tipo: "colocar-inicial"; faltan: number; neutrales: number } | { tipo: "elegir-cuartel" }
  | { tipo: "inicio-turno"; refuerzos: ReforzosDesglose }
  | { tipo: "canje"; obligatorio: boolean }
  | { tipo: "refuerzo"; faltan: number }
  | { tipo: "ataque-menu"; puedeAtacar: boolean; puedeMover: boolean } | { tipo: "ataque-origen" } | { tipo: "ataque-destino"; origen: TerritoryId }
  | { tipo: "ataque-opciones"; origen: TerritoryId; destino: TerritoryId }
  | { tipo: "defensa" } | { tipo: "conquista"; minimo: number; maximo: number }
  | { tipo: "mover-pregunta"; puedeMover: boolean } | { tipo: "mover-origen" } | { tipo: "mover-destino"; origen: TerritoryId }
  | { tipo: "mover-cantidad"; origen: TerritoryId; destino: TerritoryId }
  | { tipo: "espera" }                  // sin nada que hacer (turno de otro, colocación ya confirmada)
  | { tipo: "fin" };

pasoActual(vista: Vista, ui: EstadoUI): Paso
reducirUI(ui: EstadoUI, evento: EventoUI, vista: Vista): { ui: EstadoUI; enviar: Action[] }
resaltados(paso: Paso, vista: Vista): Record<TerritoryId, "elegible" | "destino" | "atenuado">
```
- Pasos añadidos respecto al primer borrador: `espera`; `neutrales` (cuántos faltan, partidas de 2 jugadores) en `colocar-inicial`; `puedeAtacar` y `puedeMover` en `ataque-menu` (el panel dice que no hay ataques) y `puedeMover` en `mover-pregunta`. Eventos: además de los de toque y botones, `abrirCanje` reabre el canje opcional tras «Ahora no».
- Las colocaciones propias y neutrales de la preparación y del refuerzo se acumulan en `EstadoUI` (con contador, deshacer y confirmar) y se envían juntas; la cantidad por defecto de la conquista es `Ayudas.minimoConquista().sugerido` y el canje sin bono elegido usa el de `Ayudas.canje()`.
- `EstadoUI` guarda lo que aún no se envía: territorio seleccionado, colocaciones pendientes de confirmar (con deshacer) y la cantidad en edición.
- **Propiedad central (prueba de propiedades):** toda acción que `reducirUI` devuelve para enviar es aceptada por el motor; con partidas de bots se recorren todos los pasos.
- El flujo es independiente de React: se prueba con Vitest sin navegador.

## 5. Guardado local
- Clave `territorios:partida` en `localStorage`: `{ version, config, estado (GameState serializado), jugadores (nombre, color, bot?) }`. Se guarda tras cada acción aceptada; «Continuar partida» lo recupera. Si `version` no coincide, se ofrece descartarla (nunca se carga a medias).
- El estado es JSON puro (lo garantiza el motor), así que no hay transformación.
- **Versiones:** `version` (formato del guardado) y `esquema` (`ESQUEMA_MOTOR` en `almacen.ts`: la forma de `GameState`). Hay que subir `ESQUEMA_MOTOR` cada vez que cambie `GameState`; un guardado con otra `version` o `esquema` no se carga y se ofrece descartarlo. Además se comprueba la forma del contenido (territorios, jugadores) y `continuar()` devuelve `false` (sin lanzar) si la sesión restaurada falla al mirarla; un `ErrorBoundary` en `App` ofrece «Volver al inicio» ante cualquier otro error de pantalla.
- **Privacidad:** el guardado contiene las manos y las misiones de **todos** los jugadores (inevitable en juego local compartido): quien abra las herramientas del navegador puede verlas. La interfaz nunca las muestra sin pasar por el relevo.

## 6. Mapa (`mapa/MapView`)
- Recibe el texto del SVG del mapa (`assets/mapas/<id>.svg`, importado como recurso), el estado por territorio (`color`, `ejércitos`, `resaltado`, `cambioPendiente`) y emite `onToque(territorio | null)`.
- Dibuja las insignias (círculo del color del dueño con el número y el emblema del jugador) sobre el ancla de cada territorio (`anchor` de `assets/mapas/<id>.datos.json`) con tamaño constante en pantalla.
- Cámara: zoom 1×–4× hacia el cursor o el punto medio del pellizco, desplazamiento por arrastre, límites del mapa, botón 🌐. Distingue toque de arrastre (umbral de 6 px).
- No conoce las reglas ni las acciones: es reemplazable por una vista PixiJS en la Fase 3 (ADR-0026).

## 7. Herramientas
- Vite + React + TypeScript estricto (mismas reglas que el resto), Zustand para el store de la interfaz, CSS plano con variables (sin librería de componentes), Vitest para las pruebas, `playwright-core` con el Chrome local para la prueba de punta a punta (sin descargar navegadores).
- Scripts en la raíz: `corepack pnpm dev` (cliente en http://localhost:5173), `build`, y los existentes `test`, `lint`, `typecheck`.
- Los mapas viajan con el cliente (se importan de `packages/shared/maps` y `assets/mapas`); no hace falta servidor.

## 8. Fuera de alcance de la Fase 1
Lobby y salas en línea, servidor, chat, espectadores, animaciones (más allá de transiciones CSS simples), cámara cinemática, audio, PixiJS/GSAP, bots como contrincantes "inteligentes" (se usan los bots simples del motor).

## 9. Criterios de aceptación
- [x] CA-1: Solo `sesion/**` (`local`, `remota` y `comun`) importa valores del motor; ESLint falla si otra carpeta del cliente lo importa. _Verificado: `test/importaciones.test.ts` (regla `no-restricted-imports` de ESLint) y `corepack pnpm lint`._
- [x] CA-2: `pasoActual` y `reducirUI` están cubiertos por pruebas que recorren partidas completas de bots y comprueban que toda acción enviada es aceptada. _Verificado: `test/flujo` («jugador de interfaz» aleatorio: toda acción enviada es aceptada y todos los pasos se recorren)._
- [x] CA-3: Con 2 jugadores humanos y 1 bot en `mundo` se completa una partida en el navegador hasta `GAME_OVER` (prueba de punta a punta con bots que se saltan la espera). _Verificado: e2e `mundo` 1280×800 con 2 humanos + 1 bot (relevo incluido): primer turno de cada humano con toques y luego los humanos pasan a «auto» (`?auto=1`, bots sin pausa) hasta `GAME_OVER`. Además 1 humano + 2 bots en 390×844 y 1280×800._
- [x] CA-4: Se juega una partida completa en `clasico` con el mismo cliente, sin cambios de código. _Verificado: e2e `clasico` en 390×844 y 1280×800 (1 humano + 2 bots) hasta `GAME_OVER`, sin cambios de código._
- [x] CA-5: La prueba de punta a punta pasa con ventana de 390×844 y de 1280×800, sin errores de consola. _Verificado: e2e en 390×844 y 1280×800 en ambos mapas: sin `console.error` ni `pageerror`._
- [x] CA-6: Recargar la página y «Continuar partida» devuelve el mismo `GameState` (comparado campo a campo). _Verificado: e2e: recarga en mitad de la partida y «Continuar partida»; el JSON guardado antes y después es idéntico (`deepStrictEqual`, campo a campo) y `test/sesion` (guardar → restaurar → mismo estado)._
- [x] CA-7: Con `SesionLocal` reemplazada por una sesión de mentira que implementa la interfaz, la interfaz sigue funcionando (prueba de componentes con una `Sesion` falsa). _Verificado: `test/ui/PartidaSesionFalsa.test.tsx` monta `Partida` con una `Sesion` escrita a mano y con `SesionLocal` (barra de fase, colocar, `Confirmar` envía los `PLACE` y `END_PHASE`, sin bots), y en modo remoto (`DatosPartida.local`) sin relevo ni acciones para un espectador; `test/sesion` prueba `SesionRemota` contra un servidor falso en memoria._

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación y aceptación para la Fase 1 (ADR-0025, ADR-0026). |
| 2026-12-05 | `Vista.progreso`, `Ayudas.desgloseRefuerzos` y `Sesion.eventos` (necesarios para misión, inicio de turno y registro). |
| 2026-12-05 | `Vista.colocacion`, `minimoConquista().sugerido` y pasos/eventos añadidos al flujo (`espera`, `neutrales`, `puedeAtacar`, `puedeMover`, `abrirCanje`). |
| 2026-12-07 | CA-1 a CA-6 verificados con las pruebas de componentes y la prueba de punta a punta (`corepack pnpm e2e`, playwright-core + Chrome local); CA-7 pendiente. Ayuda de desarrollo `?auto=1` (bots sin pausa, botón «Auto (desarrollo)», `&semilla=N`). |
| 2026-12-07 | §5: `ESQUEMA_MOTOR`, comprobación de forma, `continuar()` seguro, `ErrorBoundary` y nota de privacidad del guardado. La ayuda `?auto=1` solo existe en desarrollo o con `VITE_PERMITIR_AUTO=1`. |
| 2026-12-08 | Fase 2, Tarea 10: la prueba `corepack pnpm e2e:multi` maneja la `SesionRemota` real solo por la interfaz (toques sobre el DOM) con el ayudante de la Fase 1; la regla de importaciones (solo `sesion/**` importa valores del motor) sigue vigente y comprobada por `test/importaciones.test.ts` y `lint`. |
| 2026-12-07 | Fase 2 (Tarea 7): `SesionRemota`, `Espejo` y `net/` (`@colyseus/sdk` 0.18.10); `construirVista` y `crearAyudas` pasan a `sesion/comun`; CA-1 se reformula (`sesion/**`); CA-7 verificado; `DatosPartida.local`; `AvisoRed`. `SesionLocal` pasa `isBot` a `createGame` (no cambia la forma guardada: `ESQUEMA_MOTOR` sigue en 2, igual que `ESQUEMA_ESTADO` del servidor; deben subir juntos). |
| 2026-12-08 | Fase 2 (Tarea 8): pantallas `unirse` y `sala` en el enrutado; `useApp` gana `sala`, `usarSalaEnLinea`, `entrarAPartidaEnLinea` (espera `lista()` y pasa `DatosPartida.local`, `""` para el espectador), `iniciarDesdeUrl` (`?sala=`) y `revanchaEnLinea`; `Sesion.contadorEventos?()` (la interfaz distingue eventos nuevos sin repetirlos tras un `sync`); `SesionRemota` suelta el cerrojo en el lobby al avanzar `seq` (sus jugadas no traen eventos). `ConfiguracionPartida` se comparte entre Preparar y el lobby. |
