# Calibración de `mundo` y `clasico` (Fase 0)

> Archivo generado por `scripts/calibrar.ts`; no editar a mano.

- **Fecha:** 2026-12-05
- **Comando:** `corepack pnpm calibrate --partidas 2000 --fecha 2026-12-05`
- **Partidas:** 2000 por combinación (mapa × modo × jugadores), semillas 1…2000 (motor `createRng(semilla)`, bot `createRng(semilla ^ 0x9e3779b9)`); máximo 600 turnos.
- **Configuración:** preset `recommended` (reparto aleatorio, colocación simultánea, defensor con el máximo de dados, ataque automático), `playGame` con `tiempoAgotadoCada: null` (Ruling J: sin tiempo agotado periódico).

**Limitación.** Los bots colocan todos los refuerzos en un solo territorio, atacan el par con mejor probabilidad si es ≥ 0,5 y fortifican al azar; no persiguen su misión. Las cifras son indicativas del grafo y de los bonos, no del juego de personas.

**Definiciones.** *Turno* = campo `turn` del estado (un turno de un jugador). *Ronda* = `round`: rondas completas (no cuenta la ronda en que termina la partida; la vuelta es sobre los jugadores activos). *Control* de un continente = periodo continuo en que un mismo jugador (nunca el neutral) posee todos sus territorios; su duración es la diferencia de `turn` entre el inicio y el fin (0 si se pierde en el mismo turno); un control vigente al terminar la partida cuenta hasta el turno final. Percentiles por rango más cercano («—» si no hay partidas terminadas). *Sin terminar* = sin ganador al llegar al máximo de turnos (no entran en duraciones). **SPEC-MAP-003 CA-5** se evalúa como: duración media de control de cada continente ≤ 2 × promedio de las duraciones medias de los continentes del mapa, con las partidas de conquista mundial, contando los controles vigentes al final; se informa también la cifra sin ellos.

## `mundo` (45 territorios, 7 continentes)

### Duración de la partida

| Modo | Jug. | Turnos (media) | P50 | P90 | Rondas (media) | P50 | P90 | Sin terminar | Victorias por razón |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| conquista mundial | 3 | 57,0 | 53 | 93 | 19,6 | 18 | 33 | 0 | world-conquest 2000 |
| conquista mundial | 4 | 72,5 | 70 | 103 | 20,8 | 19 | 32 | 0 | world-conquest 2000 |
| conquista mundial | 5 | 78,1 | 75 | 106 | 19,4 | 18 | 30 | 0 | world-conquest 2000 |
| conquista mundial | 6 | 77,0 | 73 | 103 | 16,9 | 15 | 26 | 0 | world-conquest 2000 |
| misiones secretas | 3 | 43,9 | 41 | 75 | 14,3 | 13 | 25 | 0 | mission 1624, world-conquest 376 |
| misiones secretas | 4 | 56,8 | 56 | 81 | 14,5 | 14 | 22 | 0 | mission 1780, world-conquest 220 |
| misiones secretas | 5 | 58,6 | 57 | 78 | 12,1 | 11 | 17 | 0 | mission 1844, world-conquest 156 |
| misiones secretas | 6 | 55,1 | 55 | 73 | 9,3 | 9 | 13 | 0 | mission 1895, world-conquest 105 |

### Control de continentes (conquista mundial)

Cada celda: veces que alguien lo completó · duración media de cada control (turnos) · controles vigentes al terminar la partida · duración media sin esos vigentes.

| Continente | Terr. / bono | 3 jug. | 4 jug. | 5 jug. | 6 jug. | Total |
| --- | --- | --- | --- | --- | --- | --- |
| `america-norte` | 8 / 5 | 9483 · 3,1 · 2000 · 3,0 | 11638 · 2,9 · 2000 · 2,9 | 11953 · 2,7 · 2000 · 2,7 | 10866 · 2,6 · 2000 · 2,7 | 43940 · 2,8 · 8000 · 2,8 |
| `mesoamerica` | 4 / 2 | 8713 · 5,1 · 2000 · 5,0 | 11338 · 4,9 · 2000 · 4,9 | 12007 · 4,8 · 2000 · 4,9 | 11328 · 4,8 · 2000 · 5,1 | 43386 · 4,9 · 8000 · 5,0 |
| `sudamerica` | 5 / 3 | 9971 · 4,1 · 2000 · 4,0 | 12979 · 3,8 · 2000 · 3,9 | 13495 · 3,6 · 2000 · 3,8 | 12601 · 3,8 · 2000 · 4,0 | 49046 · 3,8 · 8000 · 3,9 |
| `europa` | 8 / 5 | 9958 · 2,3 · 2000 · 2,1 | 11776 · 2,1 · 2000 · 2,0 | 11750 · 2,0 · 2000 · 1,9 | 10679 · 2,0 · 2000 · 1,9 | 44163 · 2,1 · 8000 · 2,0 |
| `africa` | 7 / 4 | 9773 · 3,5 · 2000 · 3,2 | 12120 · 3,1 · 2000 · 3,1 | 12204 · 3,0 · 2000 · 3,0 | 11028 · 2,9 · 2000 · 3,0 | 45125 · 3,1 · 8000 · 3,1 |
| `asia` | 9 / 7 | 9075 · 2,2 · 2000 · 2,1 | 11083 · 2,0 · 2000 · 1,9 | 11169 · 1,8 · 2000 · 1,8 | 10019 · 1,8 · 2000 · 1,8 | 41346 · 1,9 · 8000 · 1,9 |
| `oceania` | 4 / 2 | 6229 · 5,4 · 2000 · 5,6 | 7991 · 5,4 · 2000 · 5,6 | 8657 · 5,1 · 2000 · 5,4 | 7975 · 5,2 · 2000 · 5,6 | 30852 · 5,2 · 8000 · 5,6 |

### SPEC-MAP-003 CA-5

| Jugadores | Promedio (turnos) | Límite 2× | Continente más largo | Cumple | Promedio sin vigentes | Cumple sin vigentes |
| --- | --- | --- | --- | --- | --- | --- |
| 3 jug. | 3,7 | 7,4 | `oceania` (5,4; 1,5×) | sí | 3,6 | sí |
| 4 jug. | 3,4 | 6,9 | `oceania` (5,4; 1,6×) | sí | 3,5 | sí |
| 5 jug. | 3,3 | 6,5 | `oceania` (5,1; 1,6×) | sí | 3,4 | sí |
| 6 jug. | 3,3 | 6,6 | `oceania` (5,2; 1,6×) | sí | 3,4 | sí |
| **Total** | 3,4 | 6,8 | `oceania` (5,2; 1,5×) | sí | 3,5 | sí |

### Tasa de victoria por misión (misiones secretas)

Tasa = victorias del poseedor / veces asignada. «Misión / otra» = cuántas de esas victorias fueron por cumplir la misión y cuántas por otra razón (conquista mundial). `eliminar-jugador` agrupa las misiones «eliminar al jugador X». Referencia de equilibrio: 1/jugadores; «Relativa» = victorias / victorias esperadas con esa referencia (1 = equilibrio).

| Misión | Asignada | Ganó | Tasa | Relativa | Misión / otra | Tasa 3 jug. | Tasa 4 jug. | Tasa 5 jug. | Tasa 6 jug. |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `m-an-af` | 2675 | 337 | 12,6 % | 0,56 | 267 / 70 | 27,3 % | 16,6 % | 8,9 % | 4,1 % |
| `m-an-oc` | 2713 | 410 | 15,1 % | 0,66 | 313 / 97 | 27,9 % | 19,6 % | 11,4 % | 6,7 % |
| `m-as-sa` | 2670 | 350 | 13,1 % | 0,58 | 311 / 39 | 29,4 % | 12,9 % | 11,7 % | 4,9 % |
| `m-as-mc` | 2715 | 364 | 13,4 % | 0,59 | 323 / 41 | 27,0 % | 17,2 % | 9,2 % | 5,4 % |
| `m-eu-sa-1` | 2699 | 383 | 14,2 % | 0,63 | 336 / 47 | 29,2 % | 16,7 % | 10,8 % | 6,1 % |
| `m-eu-oc-1` | 2669 | 364 | 13,6 % | 0,60 | 289 / 75 | 26,6 % | 15,4 % | 11,8 % | 5,8 % |
| `m-latam-af` | 2679 | 401 | 15,0 % | 0,66 | 296 / 105 | 29,5 % | 17,9 % | 9,6 % | 8,0 % |
| `m-ocupar-26` | 2647 | 856 | 32,3 % | 1,43 | 856 / 0 | 56,6 % | 43,9 % | 25,2 % | 15,2 % |
| `m-fortificar-19` | 2704 | 547 | 20,2 % | 0,89 | 546 / 1 | 42,3 % | 24,4 % | 14,8 % | 8,1 % |
| `eliminar-jugador` | 11829 | 3988 | 33,7 % | 1,58 | 3606 / 382 | 34,7 % | 36,4 % | 33,9 % | 31,9 % |

## `clasico` (43 territorios, 6 continentes)

### Duración de la partida

| Modo | Jug. | Turnos (media) | P50 | P90 | Rondas (media) | P50 | P90 | Sin terminar | Victorias por razón |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| conquista mundial | 3 | 57,7 | 54 | 94 | 19,8 | 19 | 32 | 0 | world-conquest 2000 |
| conquista mundial | 4 | 72,3 | 70 | 100 | 20,6 | 19 | 31 | 0 | world-conquest 2000 |
| conquista mundial | 5 | 75,5 | 72 | 102 | 18,7 | 17 | 28 | 0 | world-conquest 2000 |
| conquista mundial | 6 | 74,8 | 71 | 100 | 16,3 | 14 | 26 | 0 | world-conquest 2000 |
| misiones secretas | 3 | 41,6 | 39 | 73 | 13,5 | 13 | 24 | 0 | mission 1675, world-conquest 325 |
| misiones secretas | 4 | 54,7 | 54 | 78 | 13,8 | 13 | 21 | 0 | mission 1784, world-conquest 216 |
| misiones secretas | 5 | 55,3 | 54 | 74 | 11,2 | 10 | 16 | 0 | mission 1859, world-conquest 141 |
| misiones secretas | 6 | 52,9 | 52 | 69 | 8,8 | 8 | 12 | 0 | mission 1909, world-conquest 91 |

### Control de continentes (conquista mundial)

Cada celda: veces que alguien lo completó · duración media de cada control (turnos) · controles vigentes al terminar la partida · duración media sin esos vigentes.

| Continente | Terr. / bono | 3 jug. | 4 jug. | 5 jug. | 6 jug. | Total |
| --- | --- | --- | --- | --- | --- | --- |
| `america-norte` | 9 / 5 | 8720 · 3,4 · 2000 · 3,4 | 11069 · 3,0 · 2000 · 3,1 | 10866 · 2,9 · 2000 · 3,1 | 10104 · 2,8 · 2000 · 3,0 | 40759 · 3,0 · 8000 · 3,1 |
| `sudamerica` | 4 / 2 | 10574 · 4,4 · 2000 · 4,4 | 13065 · 4,3 · 2000 · 4,4 | 13096 · 4,3 · 2000 · 4,5 | 12748 · 4,2 · 2000 · 4,5 | 49483 · 4,3 · 8000 · 4,5 |
| `europa` | 7 / 5 | 12299 · 2,3 · 2000 · 2,1 | 13762 · 2,1 · 2000 · 2,0 | 13091 · 2,0 · 2000 · 1,9 | 11891 · 1,9 · 2000 · 1,9 | 51043 · 2,1 · 8000 · 2,0 |
| `africa` | 7 / 4 | 10044 · 3,4 · 2000 · 3,2 | 11930 · 3,0 · 2000 · 3,0 | 11515 · 2,9 · 2000 · 2,9 | 10554 · 2,8 · 2000 · 2,8 | 44043 · 3,0 · 8000 · 3,0 |
| `asia` | 11 / 7 | 8184 · 1,8 · 2000 · 1,8 | 9317 · 1,7 · 2000 · 1,7 | 8982 · 1,5 · 2000 · 1,6 | 8144 · 1,5 · 2000 · 1,5 | 34627 · 1,6 · 8000 · 1,6 |
| `oceania` | 5 / 3 | 6512 · 4,1 · 2000 · 4,2 | 7994 · 4,1 · 2000 · 4,2 | 8208 · 3,9 · 2000 · 4,2 | 7972 · 3,9 · 2000 · 4,3 | 30686 · 4,0 · 8000 · 4,2 |

### SPEC-MAP-003 CA-5

| Jugadores | Promedio (turnos) | Límite 2× | Continente más largo | Cumple | Promedio sin vigentes | Cumple sin vigentes |
| --- | --- | --- | --- | --- | --- | --- |
| 3 jug. | 3,2 | 6,5 | `sudamerica` (4,4; 1,4×) | sí | 3,2 | sí |
| 4 jug. | 3,0 | 6,0 | `sudamerica` (4,3; 1,4×) | sí | 3,1 | sí |
| 5 jug. | 2,9 | 5,8 | `sudamerica` (4,3; 1,5×) | sí | 3,0 | sí |
| 6 jug. | 2,8 | 5,7 | `sudamerica` (4,2; 1,5×) | sí | 3,0 | sí |
| **Total** | 3,0 | 6,0 | `sudamerica` (4,3; 1,4×) | sí | 3,1 | sí |

### Tasa de victoria por misión (misiones secretas)

Tasa = victorias del poseedor / veces asignada. «Misión / otra» = cuántas de esas victorias fueron por cumplir la misión y cuántas por otra razón (conquista mundial). `eliminar-jugador` agrupa las misiones «eliminar al jugador X». Referencia de equilibrio: 1/jugadores; «Relativa» = victorias / victorias esperadas con esa referencia (1 = equilibrio).

| Misión | Asignada | Ganó | Tasa | Relativa | Misión / otra | Tasa 3 jug. | Tasa 4 jug. | Tasa 5 jug. | Tasa 6 jug. |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `c-an-af` | 2895 | 352 | 12,2 % | 0,53 | 267 / 85 | 27,0 % | 16,4 % | 6,9 % | 4,1 % |
| `c-an-oc` | 2892 | 355 | 12,3 % | 0,54 | 247 / 108 | 25,5 % | 15,9 % | 7,9 % | 4,6 % |
| `c-as-sa` | 2874 | 348 | 12,1 % | 0,53 | 300 / 48 | 26,5 % | 16,0 % | 6,3 % | 4,7 % |
| `c-as-oc` | 2895 | 375 | 13,0 % | 0,57 | 286 / 89 | 26,4 % | 15,4 % | 10,2 % | 5,4 % |
| `c-eu-sa-1` | 2900 | 393 | 13,6 % | 0,59 | 355 / 38 | 28,9 % | 16,8 % | 9,0 % | 4,8 % |
| `c-eu-af` | 2910 | 498 | 17,1 % | 0,75 | 443 / 55 | 34,0 % | 20,2 % | 11,7 % | 8,0 % |
| `c-ocupar-24` | 2949 | 1013 | 34,4 % | 1,51 | 1013 / 0 | 63,2 % | 45,0 % | 28,1 % | 12,7 % |
| `c-fortificar-18` | 2863 | 524 | 18,3 % | 0,81 | 522 / 2 | 36,8 % | 21,2 % | 14,4 % | 8,0 % |
| `eliminar-jugador` | 12822 | 4142 | 32,3 % | 1,52 | 3794 / 348 | 32,3 % | 33,7 % | 33,6 % | 30,6 % |
