# SPEC-REG-002: Configuración de la partida y presets

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-REG-001, SPEC-REG-003, SPEC-ARQ-002, ADR-0017 |

## 1. Propósito
Las reglas son siempre las del **reglamento 2016** (ADR-0017). Lo que cambia entre partidas vive en un objeto `GameConfig`: el mapa, el modo de juego y las **comodidades para jugar en línea**. El anfitrión elige un preset y, si quiere, ajusta opciones sueltas. La configuración queda fija al iniciar la partida.

## 2. `GameConfig`

```ts
interface GameConfig {
  preset: "recommended" | "official-2016" | "custom";
  mapId: string;
  maxPlayers: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10; // el tope lo pone el mapa (ADR-0034)
  mode: GameMode;                                       // SPEC-REG-003
  // Comodidades en línea (no cambian las reglas)
  territoryDistribution: "random" | "draft";            // SPEC-REG-001 §3.2
  initialPlacement: "simultaneous" | "one-by-one";      // §3.4
  defenderDice: "auto-max" | "defender-chooses";        // §5.2
  turnTimerSeconds: number | null;                      // SPEC-REG-001 §7 (null = sin límite; si no, 1–3600)
  allowAutoAttack: boolean;                             // §5.4
  showOdds: boolean;                                    // SPEC-UX-003 §4
  // Sala
  allowSpectators: boolean;
  fogOfWar: boolean;                                    // variante futura
}

type GameMode =
  | { type: "world-conquest" }
  | { type: "secret-missions" }
  | { type: "headquarters"; short: boolean }            // Cuartel General; short = objetivo reducido
  | { type: "turn-limit"; rounds: number };             // rounds entre 1 y 500 (SPEC-REG-003 §5)
```

## 3. Presets

| Opción | Recomendado (por defecto) | Oficial 2016 |
|---|---|---|
| `territoryDistribution` | `random` | `random` en el modo misiones; `draft` en los demás |
| `initialPlacement` | `simultaneous` | `one-by-one` |
| `defenderDice` | `auto-max` | `defender-chooses` |
| `turnTimerSeconds` | `120` | `null` |
| `allowAutoAttack` | `true` | `true` (solo comodidad) |
| `showOdds` | `true` | `true` |

El modo de juego se elige aparte del preset. Cualquier cambio manual convierte el preset en `custom`.

## 4. Criterios de aceptación
- [x] CA-1: Ninguna opción de `GameConfig` cambia las reglas del reglamento 2016 (refuerzos, dados, canjes, conquista, fortificación).
- [x] CA-2: La configuración no se puede modificar después de `LOBBY`.
- [x] CA-3: Una configuración inválida (por ejemplo, `maxPlayers` mayor que el del mapa, o el modo `headquarters` con 2 jugadores) se rechaza.
- [x] CA-4: Elegir "Oficial 2016" aplica exactamente los valores de la tabla §3.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | Presets "Recomendado" y "Clásico 1980"; `mode` reemplaza a `victory`; opciones `allowAutoAttack` y `showOdds`. |
| 2026-12-05 | Preset "Moderno 2016"; opciones `initialArmiesTable`, `territoryBonusLimit` y `conquestMinMove`; `headquarters.short`. |
| 2026-12-05 | **Solo reglamento 2016** (ADR-0017): se eliminan el preset 1980 y las opciones `initialArmiesTable`, `territoryBonusLimit`, `conquestMinMove`, `fortify` y `cardTradeValues`; presets "Recomendado" y "Oficial 2016". |
| 2026-12-05 | **Aceptada** para la Fase 0. Una configuración inválida se rechaza con `INVALID_CONFIG`. |
| 2026-12-05 | Cierre de la Fase 0: topes de `validateConfig`, `turnTimerSeconds` ≤ 3600 y `rounds` ≤ 500; `UPDATE_CONFIG` rechaza un `maxPlayers` menor que los jugadores de la sala. |
| 2026-12-05 | Cierre de la Fase 0: CA-1 a CA-4 en verde con pruebas del motor (`packages/shared/test`, buscar el ID del CA). |

## Cambios en plena partida (ADR-0039)
El anfitrión puede cambiar los dados del defensor y el tiempo por turno; el nuevo tiempo vale desde ese momento. El plazo se detiene durante las batallas (ADR-0042).
