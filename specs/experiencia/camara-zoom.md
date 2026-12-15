# SPEC-UX-004: Cámara, zoom y vista de batalla

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-UX-001, SPEC-UX-002, SPEC-UX-003, ADR-0015 |

## 1. Propósito
Que el mapa se sienta vivo: se puede explorar libremente, y la cámara **acompaña la acción**, acercándose a cada batalla y alejándose después. Tomamos como referencia de *experiencia* los juegos digitales de conquista con tablero animado, pero con arte y presentación propios (ADR-0010).

## 2. Modos de cámara

| Modo | Cuándo | Comportamiento |
|---|---|---|
| **Vista general** | Inicio de la partida, botón "🌐" o tecla `Espacio` | Encaja el mapa completo en pantalla |
| **Libre** | El jugador hace zoom o arrastra | Rueda = zoom hacia el cursor; arrastrar el fondo = desplazar; pellizco en pantallas táctiles |
| **Foco de turno** | `TURN_STARTED` | Se desplaza suavemente para encuadrar los territorios del jugador activo (con un zoom que nunca acerca de más) |
| **Batalla** | `BATTLE_RESOLVED` / selección de ataque | Vista cinemática (§3) |
| **Seguir la acción** | Espectadores y jugadores sin turno (preferencia) | Encadena automáticamente el foco de turno y las batallas |

- La cámara **nunca** se mueve sola mientras el jugador está arrastrando o haciendo zoom. La interacción manual pausa el seguimiento automático durante 5 s.
- Límites: zoom de 1× (vista general) a 4×; no se puede desplazar fuera del mapa.
- Transiciones con suavizado (GSAP `power2.inOut`): 0.6 s al acercarse y 0.5 s al alejarse.

## 3. Vista de batalla (cinemática)

Al confirmar un ataque:
1. **Acercamiento:** la cámara encuadra el origen y el destino (su caja envolvente + 15 % de margen), con un ligero zoom adicional.
2. **Foco:** el resto del mapa se oscurece (viñeta al 60 %) y los dos territorios se resaltan con el color de su dueño.
3. **Contendientes:** a la izquierda aparece una placa con el atacante y a la derecha otra con el defensor (nombre, color y emblema), deslizándose desde los bordes. Arriba, un marcador muestra las bajas acumuladas de este ataque ("2 – 0").
4. **Dados:** los dados del atacante caen sobre su territorio y los del defensor sobre el suyo. Ruedan, se ordenan y se emparejan con líneas; los perdedores se tachan.
5. **Bajas:** los números de ejércitos bajan con efecto de golpe y aparecen "−1" flotantes.
6. **Franja de combate (Fase 4, opcional):** una franja inferior con siluetas de tropas propias que se enfrentan durante la tirada (arte original).
7. **Resultado:**
   - si se sigue atacando el mismo destino, la cámara **se queda** y solo se repiten los pasos 4 y 5;
   - si se conquista, el territorio se rellena con el nuevo color y se abre el deslizante de movimiento;
   - si se cambia de objetivo o se termina, la cámara vuelve a la vista anterior.

### 3.1 Duraciones
| Paso | Normal | Auto-ataque | Instantánea |
|---|---|---|---|
| Acercamiento | 0.6 s | 0.6 s (solo la primera vez) | 0 |
| Tirada completa | 1.5 s | 0.5 s | 0 |
| Alejamiento | 0.5 s | 0.5 s | 0 |

### 3.2 Preferencias
"Cinemática de batalla": **siempre** (por defecto) / **solo ataques grandes** (≥ 5 ejércitos en juego) / **nunca** (dados sobre el mapa, sin mover la cámara).

## 4. Nivel de detalle según el zoom
| Zoom | Se muestra |
|---|---|
| < 1.5× | Colores de los territorios, insignias con el número de ejércitos y nombres de los continentes |
| 1.5×–2.5× | + nombres de territorios, rutas marítimas destacadas |
| > 2.5× | + decoración (relieve, iconos de terreno, banderas) |

- Las insignias de ejércitos **siempre se leen**: su tamaño en pantalla crece suavemente con el zoom (factor = √zoom, con un tope de 1,35: más grandes tapaban el mapa) y el número nunca baja de 14 px. Los nombres de territorio no escalan con el mapa: se mantienen en un tamaño legible (alrededor de 16 px en pantalla) y se dibujan debajo de la insignia.
- Las líneas marítimas (punteadas) siempre se ven al seleccionar un territorio que las usa.

## 5. Controles
| Acción | Ratón y teclado | Táctil |
|---|---|---|
| Zoom | Rueda; `+` / `−` | Pellizco |
| Desplazar | Arrastrar el fondo; flechas | Arrastrar con un dedo |
| Vista general | `Espacio` o botón 🌐 | Doble toque en el fondo |
| Ir a mis territorios | `H` | Botón |

## 6. Técnica
- Toda la escena del mapa vive en un `Container` de Pixi (`world`). La cámara es solo la transformación (`position`, `scale`) de ese contenedor, interpolada con GSAP.
- La viñeta y las placas de batalla viven en una capa de interfaz fija (`hud`) que no se escala.
- Las cajas envolventes de cada territorio se precalculan al cargar el mapa.

## 7. Criterios de aceptación
- [ ] CA-1: Al confirmar un ataque, origen y destino quedan completamente visibles y centrados.
- [ ] CA-2: Durante un auto-ataque de 8 tiradas, la cámara entra una vez y sale una vez.
- [ ] CA-3: Si el jugador está arrastrando el mapa, un evento remoto no mueve la cámara.
- [x] CA-4: A zoom 4×, las insignias de ejércitos miden 1,35 veces lo que a 1× (factor √zoom con tope), el número nunca baja de 14 px y los nombres de territorio no pasan de ~16 px. _Verificado: `apps/client/test/mapa/camara.test.ts` (insignia √zoom con tope, número ≥ 14 px, nombre de 16 px a cualquier zoom) y revisión manual a 1×, 2× y 4×._
- [ ] CA-5: Con la preferencia "nunca", ninguna batalla mueve la cámara.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | §4 y CA-4: las insignias crecen con √zoom y los nombres se mantienen legibles (el tamaño constante dejaba el número diminuto con zoom 4×; observación del usuario). |
| 2026-12-13 | §4 y CA-4: tope de 1,35 al crecer (los círculos se quedaban enormes; observación del usuario). |
| 2026-12-07 | CA-4 verificado con pruebas; CA-1, CA-2, CA-3 y CA-5 (cámara de batalla, Fase 3) siguen sin implementar. |
| 2026-12-15 | §3.6 Franja de combate implementada (ADR-0033). |
