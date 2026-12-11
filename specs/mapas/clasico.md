# SPEC-MAP-004: Diseño del mapa `clasico`

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-MAP-001, SPEC-MAP-002, SPEC-MAP-003, ADR-0010, ADR-0021, ADR-0023 |

## 1. Propósito
Es un mapa mundial de **6 continentes y 43 territorios** grandes que usa las regiones tradicionales (Ontario, Canadá Oriental, Urales, Siberia…) sin ser una copia del tablero oficial (ADR-0021, ADR-0023). Tiene el mismo estilo minimalista que `mundo` (ADR-0022). La definición ejecutable está en `tools/mapas/clasico.def.mjs`.

## 2. Continentes y bonos
Bonos calculados con la regla de SPEC-MAP-002 §3.2: entre T/2 y (T+E)/2.

| Continente | T | Entradas (E) | Bono |
|---|---|---|---|
| América del Norte | 9 | Alaska, Groenlandia, México y Centroamérica | 5 |
| América del Sur | 4 | Norte Andino, Brasil, Cono Sur | 2 |
| Europa | 7 | Islandia, Europa Occidental, Italia y Balcanes, Europa Oriental | 5 |
| África | 7 | Magreb, Egipto y Libia, África Occidental, África Oriental | 4 |
| Asia | 11 | Oriente Medio, Asia Central, Urales, Lejano Oriente Ruso, China y Corea, Sudeste Asiático | 7 |
| Oceanía | 5 | Insulindia, Nueva Zelanda | 3 |

## 3. Territorios
- **América del Norte:**
  - Alaska;
  - Ártico Canadiense;
  - Groenlandia;
  - Canadá Occidental (al oeste de 95.5° O; incluye el Panhandle de Alaska);
  - Ontario (95.5°–80° O);
  - Canadá Oriental (Quebec, Ungava y el Atlántico);
  - Oeste de EE. UU. (al oeste de 100° O);
  - Este de EE. UU.;
  - México y Centroamérica (con Cuba, La Española, Jamaica, Puerto Rico y Bahamas).
- **América del Sur:**
  - Norte Andino (Colombia, Venezuela, Ecuador, Guayanas);
  - Andes Centrales (Perú, Bolivia);
  - Brasil;
  - Cono Sur.
- **Europa:**
  - Islandia;
  - Islas Británicas;
  - Escandinavia (con Dinamarca);
  - Europa Occidental (Francia, Benelux, Península Ibérica);
  - Europa Central;
  - Italia y Balcanes;
  - Europa Oriental (con la Rusia europea hasta 60° E).
- **África:**
  - Magreb;
  - Egipto y Libia;
  - África Occidental (Sahel y golfo de Guinea);
  - Cuenca del Congo;
  - África Oriental;
  - África Austral;
  - Madagascar.
- **Asia:**
  - Oriente Medio (con Irán y el Cáucaso);
  - Asia Central (con Afganistán);
  - Urales (de la cordillera al Ob, con Nueva Zembla y la Tierra de Francisco José);
  - Siberia (del Ob al Yeniséi);
  - Siberia Oriental (del Yeniséi al mar de Ojotsk);
  - Lejano Oriente Ruso (con Sajalín, Kamchatka y Chukotka);
  - Mongolia;
  - China y Corea;
  - Japón;
  - Subcontinente Indio;
  - Sudeste Asiático.
- **Oceanía:**
  - Insulindia (Indonesia completa, Filipinas, Borneo);
  - Nueva Guinea (la isla completa, Papúa indonesia incluida, e Islas Salomón);
  - Australia Occidental (el estado real, al oeste de 129° E);
  - Australia Oriental;
  - Nueva Zelanda.

## 4. Conexiones
Las conexiones terrestres son las de las fronteras reales entre los grupos de países. Las rutas marítimas son estas:
- Alaska–Lejano Oriente (Bering, cruza el borde del mapa);
- Ártico–Canadá Oriental (estrecho de Hudson);
- Ártico–Groenlandia;
- Groenlandia–Canadá Oriental;
- Groenlandia–Islandia;
- Brasil–África Occidental;
- Cono Sur–Nueva Zelanda (cruza el borde del mapa);
- Islandia–Islas Británicas;
- Islandia–Escandinavia;
- Islas Británicas–Escandinavia;
- Islas Británicas–Europa Occidental;
- Europa Occidental–Magreb (Gibraltar);
- Italia y Balcanes–Magreb (Sicilia–Túnez);
- África Oriental–Madagascar;
- África Austral–Madagascar;
- África Oriental–Oriente Medio (Bab el-Mandeb);
- Lejano Oriente–Japón (Sajalín);
- China–Japón (Corea);
- China–Insulindia (Taiwán–Luzón);
- Sudeste Asiático–Insulindia;
- Insulindia–Nueva Guinea;
- Insulindia–Australia Occidental (Timor);
- Nueva Guinea–Australia Oriental (Torres);
- Australia Oriental–Nueva Zelanda.

## 5. Misiones (modo Objetivos secretos)

| ID | Misión | Territorios |
|---|---|---|
| `c-an-af` | Conquistar América del Norte y África | 16 |
| `c-an-oc` | Conquistar América del Norte y Oceanía | 14 |
| `c-as-sa` | Conquistar Asia y América del Sur | 15 |
| `c-as-oc` | Conquistar Asia y Oceanía | 16 |
| `c-eu-sa-1` | Conquistar Europa y América del Sur, y un continente más a elección | 11 + |
| `c-eu-af` | Conquistar Europa y África | 14 |
| `c-ocupar-24` | Ocupar 24 territorios | 24 |
| `c-fortificar-18` | Ocupar 18 territorios con al menos 2 ejércitos en cada uno | 18 |

- `defaultOccupyMission`: 24 territorios (≈ 56 % de 43).
- Cartas: 43 de territorio (15 infantería, 14 caballería, 14 artillería), con los símbolos rotando en el orden de la lista; como la lista va agrupada por continente, cada continente tiene los tres símbolos. Más 2 comodines.
- Ejércitos iniciales: tabla estándar (SPEC-REG-001 §3.3).

## 6. Arte
El mismo estilo minimalista que `mundo` (ADR-0022, ADR-0024): sin montañas, con fronteras rusas onduladas (Urales, Ob, Yeniséi y Ojotsk) y canales visibles en los estrechos con ruta.

## 7. Criterios de aceptación
- [ ] CA-1: `node generar.mjs clasico` genera `assets/mapas/clasico.svg` y `clasico.datos.json` con 43 territorios.
- [ ] CA-2: Las pruebas del mapa (las mismas que para `mundo`, parametrizadas por mapa) pasan sobre `clasico`.
- [ ] CA-3: La vista previa con `?mapa=clasico` no muestra líneas extrañas, huecos ni estrechos cerrados.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación (ADR-0021) |
| 2026-12-05 | Mismos ajustes de cajas que `mundo` (Canadá 58° N, Siberia 98° E, Nueva Zembla); etiqueta de Centroamérica en [-85, 13]. 23/23 pruebas de mapa. |
| 2026-12-05 | Regiones tradicionales (ADR-0023): Ontario, Urales y Siberia; Centroamérica se funde con México. 43 territorios; 23/23 pruebas de mapa. |
| 2026-12-05 | Fronteras rusas orgánicas, Ungava a Canadá Oriental, sin montañas, estrechos con ruta más anchos (ADR-0024). |
| 2026-12-05 | Islandia agrandada ×1.45; Nueva Guinea completa (Papúa indonesia pasa de Insulindia a Nueva Guinea; su enlace pasa a ser marítimo). |
| 2026-12-05 | Misiones propias (§5), cartas y ejércitos iniciales, para la Fase 0. |
| 2026-12-05 | Calibración de la Fase 0 ([calibracion.md](calibracion.md), `corepack pnpm calibrate -- --partidas 2000`, semillas 1…2000, preset recomendado, bots): conquista mundial 58–76 turnos de media (16–21 rondas) para 3–6 jugadores, ninguna sin terminar. Control medio de continente 1,6 (Asia) a 4,3 turnos (América del Sur), promedio 3,0: SPEC-MAP-003 CA-5 se cumple también aquí (máximo 1,4× el promedio). Misiones: las de dos continentes ganan 0,53–0,75 de lo esperado, `c-ocupar-24` 1,51 y «eliminar» 1,52. Sin cambios de bonos ni misiones (los decide el usuario). |
| 2026-12-05 | Calibración regenerada al cerrar la Fase 0 (`corepack pnpm calibrate --partidas 2000 --fecha 2026-12-05`): mismas cifras que la entrada anterior (los bots de 3–6 jugadores no tienen neutral). Nuevo dato: sin los controles vigentes al terminar la partida, el promedio de control es 3,1 turnos (3,0–3,2 según jugadores) y SPEC-MAP-003 CA-5 también se cumple. |
