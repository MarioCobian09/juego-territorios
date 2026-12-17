# SPEC-UX-002: Animaciones y audio

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-ARQ-002 §3, ADR-0004 |

## 1. Propósito

Que cada acción se **vea y se escuche**, al estilo de un tablero animado, sin que las animaciones retrasen el juego ni dejen la vista desincronizada.

## 2. Catálogo de animaciones por evento

| Evento | Animación | Duración | Sonido |
|---|---|---|---|
| `TURN_STARTED` | Banner con el color del jugador ("Turno de Azul") y la cámara se centra en sus territorios | 1.0 s | Fanfarria corta |
| `REINFORCEMENTS_GRANTED` | Contador que sube en el HUD y brillo en los continentes que dan bono | 0.8 s | Monedas o tambor |
| `ARMIES_PLACED` | El número del territorio hace "pop" (escala 1→1.3→1) con partículas | 0.3 s | Clic |
| `CARDS_TRADED` | 3 cartas vuelan al centro, se funden y se convierten en ejércitos | 1.2 s | Brillo |
| `ATTACK_DECLARED` | La cámara entra a la vista de batalla (SPEC-UX-004 §3) | 0.6 s | Tambor de tensión |
| `BATTLE_RESOLVED` | Dados que caen sobre cada territorio, ruedan y se ordenan; los pares perdedores se tachan y las bajas aparecen flotando (SPEC-UX-004 §3) | 1.5 s (0.5 s en auto-ataque) | Dados + choque |
| `TERRITORY_CONQUERED` | El territorio se rellena con el nuevo color desde el borde de ataque, destello y bandera | 0.8 s | Cuerno |
| `ARMIES_MOVED` | Los números de los dos territorios cambian; en «Reinos» marchan figuras de soldados (ADR-0037) | 0.6 s | Pasos |
| `PLAYER_ELIMINATED` | Cartel "Verde ha sido eliminado" y su ficha del panel en gris | 1.5 s | Golpe grave |
| `GAME_OVER` | Zoom al mapa completo, confeti con el color del ganador y pantalla de resultados | 3 s | Victoria |

## 3. Cola de animaciones (regla de consistencia)

1. Los eventos se encolan en orden de `seq`.
2. Se reproducen de uno en uno (algunos se pueden superponer; por ejemplo, varias colocaciones seguidas).
3. El tablero muestra un **estado visual** que se actualiza al terminar la animación de cada evento, no cuando llega el estado del servidor.
4. Si la cola supera 10 eventos pendientes (o la pestaña estuvo en segundo plano), se **acelera** (×3). Si supera 30, se salta al estado real.
5. Al vaciarse la cola, el estado visual debe ser igual al estado sincronizado. Si no lo es, se corrige sin animación y se registra un aviso.

## 4. Preferencias del jugador
- Velocidad de animación: normal, rápida o instantánea.
- Volumen de efectos y de música por separado; silencio total.
- Se respeta `prefers-reduced-motion` del sistema (se usa la velocidad instantánea).

## 5. Técnica
- **PixiJS v8** para el render del tablero (WebGL, con WebGPU cuando esté disponible).
- **GSAP** para las interpolaciones y líneas de tiempo de cada animación.
- **Partículas:** emisor ligero propio o `@pixi/particle-emitter` si es compatible con v8.
- **Web Audio** para los efectos, sintetizados por código, y tramos OGG enlazados para la música, que cambia según cómo va cada jugador (ADR-0030, ADR-0038; sustituye a Howler.js). Por las políticas del navegador, el audio se desbloquea con la primera interacción del usuario.

## 6. Criterios de aceptación
- [ ] CA-1: Un auto-ataque de 8 tiradas se anima completo en menos de 5 s.
- [ ] CA-2: Con la pestaña en segundo plano durante 3 turnos, al volver el tablero queda correcto en menos de 2 s.
- [ ] CA-3: Con "instantánea" activada, ningún evento retrasa la actualización del tablero.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-12 | Sonido, música y cambio de turno (ADR-0030). |
| 2026-12-15 | Catálogo de §2 completo en el cliente, con animaciones propias en SVG y CSS (sin PixiJS ni GSAP) (ADR-0033). |
| 2026-12-16 | Música por ambiente y dados que esperan a la cámara (ADR-0038). |
