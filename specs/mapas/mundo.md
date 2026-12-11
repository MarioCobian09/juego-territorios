# SPEC-MAP-003: Diseño del mapa `mundo`

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-MAP-001 (formato), SPEC-MAP-002 (catálogo y reglas de diseño), SPEC-REG-003 (misiones), ADR-0010, ADR-0016, ADR-0018, ADR-0019 |

## 1. Concepto

- Mapa mundial con **geografía real** y una **división propia**: **45 territorios en 7 continentes**, 85 conexiones (25 de ellas marítimas).
- Diferencias deliberadas con el tablero oficial (ADR-0010):
  - **Mesoamérica y Caribe** es un continente propio, con México dividido en dos.
  - La **Península Ibérica** es un territorio.
  - **Oriente Medio** incluye Turquía, el Levante, Irán y Arabia.
  - Hay una **ruta del Pacífico Sur** entre el Cono Sur y Nueva Zelanda.
- **Proyección:** centrada en el Atlántico (América a la izquierda, Asia y Oceanía a la derecha). Las rutas que cruzan el Pacífico (Bering y Pacífico Sur) **salen por un borde del mapa y entran por el otro**, dibujadas con una línea punteada que se desvanece en el borde.

## 2. Continentes

| ID | Continente | Territorios | Entradas | Bono | % del mapa |
|---|---|---|---|---|---|
| `america-norte` | América del Norte | 8 | 5 | **5** | 18 % |
| `mesoamerica` | Mesoamérica y Caribe | 4 | 3 | **2** | 9 % |
| `sudamerica` | América del Sur | 5 | 3 | **3** | 11 % |
| `europa` | Europa | 8 | 4 | **5** | 18 % |
| `africa` | África | 7 | 4 | **4** | 16 % |
| `asia` | Asia | 9 | 5 | **7** | 20 % |
| `oceania` | Oceanía | 4 | 2 | **2** | 9 % |
| | **Total** | **45** | | **28** | |

**Entradas** = territorios del continente con al menos un vecino de otro continente (los que hay que defender).
**Criterio de bonos** (SPEC-MAP-002 §3.2): cada bono está entre `T/2` y `(T+E)/2`, donde T son los territorios y E las entradas. Los valores son el punto de partida y se calibran con simulaciones en la Fase 0 (§9).

## 3. Territorios

### 3.1 América del Norte (bono 5)
| ID | Nombre | Abarca | Vecinos |
|---|---|---|---|
| `alaska` | Alaska | Alaska | artico, canada-oeste, 🌊 siberia-oriental |
| `artico` | Ártico Canadiense | Yukón, Territorios del Noroeste, Nunavut | alaska, canada-oeste, 🌊 canada-este, 🌊 groenlandia |
| `groenlandia` | Groenlandia | Groenlandia | 🌊 artico, 🌊 canada-este, 🌊 islandia |
| `canada-oeste` | Canadá Occidental | Columbia Británica, Alberta, Saskatchewan, Manitoba | alaska, artico, canada-este, eeuu-oeste, eeuu-centro |
| `canada-este` | Canadá Oriental | Ontario, Quebec, provincias atlánticas | 🌊 artico, canada-oeste, eeuu-centro, eeuu-este, 🌊 groenlandia |
| `eeuu-oeste` | EE. UU. Occidental | Costa del Pacífico, Rocosas, suroeste | canada-oeste, eeuu-centro, mexico-norte |
| `eeuu-centro` | EE. UU. Central | Grandes Llanuras, Medio Oeste, Texas | canada-oeste, canada-este, eeuu-oeste, eeuu-este, mexico-norte |
| `eeuu-este` | EE. UU. Oriental | Costa Este, sureste, Florida | canada-este, eeuu-centro, 🌊 caribe |

### 3.2 Mesoamérica y Caribe (bono 2)
| ID | Nombre | Abarca | Vecinos |
|---|---|---|---|
| `mexico-norte` | Norte de México | Baja California, Sonora, Chihuahua, Coahuila, Nuevo León, Sinaloa, Durango | eeuu-oeste, eeuu-centro, mexico-sur |
| `mexico-sur` | Sur de México | Centro, Golfo, Oaxaca, Chiapas, Yucatán | mexico-norte, centroamerica, 🌊 caribe |
| `centroamerica` | Centroamérica | Guatemala a Panamá | mexico-sur, norte-andino, 🌊 caribe |
| `caribe` | Caribe | Antillas Mayores y Menores | 🌊 eeuu-este, 🌊 mexico-sur, 🌊 centroamerica, 🌊 norte-andino |

### 3.3 América del Sur (bono 3)
| ID | Nombre | Abarca | Vecinos |
|---|---|---|---|
| `norte-andino` | Norte Andino | Colombia, Venezuela, Ecuador | centroamerica, amazonia, andes-centrales, 🌊 caribe |
| `amazonia` | Amazonía | Norte de Brasil, Guayanas | norte-andino, andes-centrales, brasil |
| `andes-centrales` | Andes Centrales | Perú, Bolivia | norte-andino, amazonia, brasil, cono-sur |
| `brasil` | Brasil Atlántico | Centro, noreste y sur de Brasil | amazonia, andes-centrales, cono-sur, 🌊 sahel |
| `cono-sur` | Cono Sur | Argentina, Chile, Uruguay, Paraguay | andes-centrales, brasil, 🌊 nueva-zelanda |

### 3.4 Europa (bono 5)
| ID | Nombre | Abarca | Vecinos |
|---|---|---|---|
| `islandia` | Islandia | Islandia, Islas Feroe | 🌊 groenlandia, 🌊 islas-britanicas, 🌊 escandinavia |
| `islas-britanicas` | Islas Británicas | Gran Bretaña, Irlanda | 🌊 islandia, 🌊 escandinavia, 🌊 europa-occidental |
| `escandinavia` | Escandinavia | Noruega, Suecia, Finlandia, Dinamarca | europa-central, europa-oriental, 🌊 islandia, 🌊 islas-britanicas |
| `iberia` | Península Ibérica | España, Portugal | europa-occidental, 🌊 magreb |
| `europa-occidental` | Europa Occidental | Francia, Benelux | iberia, europa-central, europa-sur, 🌊 islas-britanicas |
| `europa-central` | Europa Central | Alemania, Polonia, Chequia, Austria, Suiza | escandinavia, europa-occidental, europa-sur, europa-oriental |
| `europa-sur` | Italia y Balcanes | Italia, Balcanes, Grecia | europa-occidental, europa-central, europa-oriental, medio-oriente, 🌊 magreb |
| `europa-oriental` | Europa Oriental | Ucrania, Bielorrusia, Bálticos, Rusia occidental | escandinavia, europa-central, europa-sur, siberia-occidental, asia-central, medio-oriente |

### 3.5 África (bono 4)
| ID | Nombre | Abarca | Vecinos |
|---|---|---|---|
| `magreb` | Magreb | Marruecos, Argelia, Túnez | egipto, sahel, 🌊 iberia, 🌊 europa-sur |
| `egipto` | Egipto y Libia | Egipto, Libia | magreb, sahel, africa-oriental, medio-oriente |
| `sahel` | Sahel y África Occidental | Senegal a Chad, Golfo de Guinea | magreb, egipto, africa-central, africa-oriental, 🌊 brasil |
| `africa-central` | Cuenca del Congo | Camerún, Gabón, las dos Repúblicas del Congo, República Centroafricana | sahel, africa-oriental, africa-austral |
| `africa-oriental` | Cuerno y Grandes Lagos | Sudán, Etiopía, Somalia, Kenia, Tanzania, Uganda | egipto, sahel, africa-central, africa-austral, 🌊 madagascar, 🌊 medio-oriente |
| `africa-austral` | África Austral | Angola, Zambia, Mozambique, Namibia, Sudáfrica | africa-central, africa-oriental, 🌊 madagascar |
| `madagascar` | Madagascar | Madagascar, Comoras, Mauricio | 🌊 africa-oriental, 🌊 africa-austral |

### 3.6 Asia (bono 7)
| ID | Nombre | Abarca | Vecinos |
|---|---|---|---|
| `medio-oriente` | Oriente Medio | Turquía, Levante, Irak, Irán, Arabia | europa-sur, europa-oriental, egipto, asia-central, india, 🌊 africa-oriental |
| `asia-central` | Asia Central | Kazajistán, Uzbekistán y vecinos, Afganistán | europa-oriental, medio-oriente, siberia-occidental, mongolia, china, india |
| `siberia-occidental` | Siberia Occidental | Urales, Siberia Occidental | europa-oriental, asia-central, mongolia, siberia-oriental |
| `siberia-oriental` | Siberia Oriental | Yakutia, Lejano Oriente, Kamchatka | siberia-occidental, mongolia, china, 🌊 japon, 🌊 alaska |
| `mongolia` | Mongolia | Mongolia | asia-central, siberia-occidental, siberia-oriental, china |
| `china` | China y Corea | China, Corea | asia-central, mongolia, siberia-oriental, india, sudeste-asiatico, 🌊 japon |
| `japon` | Japón | Japón | 🌊 siberia-oriental, 🌊 china |
| `india` | Subcontinente Indio | Pakistán, India, Bangladés, Sri Lanka | medio-oriente, asia-central, china, sudeste-asiatico |
| `sudeste-asiatico` | Sudeste Asiático | Indochina, Malasia peninsular | china, india, 🌊 insulindia |

### 3.7 Oceanía (bono 2)
| ID | Nombre | Abarca | Vecinos |
|---|---|---|---|
| `insulindia` | Insulindia | Indonesia, Filipinas, Nueva Guinea | 🌊 sudeste-asiatico, 🌊 australia-occidental, 🌊 australia-oriental |
| `australia-occidental` | Australia Occidental | Oeste y centro de Australia | australia-oriental, 🌊 insulindia |
| `australia-oriental` | Australia Oriental | Queensland, Nueva Gales del Sur, Victoria | australia-occidental, 🌊 nueva-zelanda, 🌊 insulindia |
| `nueva-zelanda` | Nueva Zelanda | Nueva Zelanda | 🌊 australia-oriental, 🌊 cono-sur |

🌊 = conexión marítima (línea punteada en el mapa).

## 4. Conexiones entre continentes

```mermaid
graph LR
  AN[América del Norte · 5] ---|Bering 🌊| AS[Asia · 7]
  AN ---|Atlántico Norte 🌊| EU[Europa · 5]
  AN --- MC[Mesoamérica y Caribe · 2]
  MC --- SA[América del Sur · 3]
  SA ---|Atlántico Sur 🌊| AF[África · 4]
  SA ---|Pacífico Sur 🌊| OC[Oceanía · 2]
  EU ---|Gibraltar y Sicilia 🌊| AF
  EU --- AS
  AF --- AS
  AS ---|Estrecho de Malaca 🌊| OC
```

### 4.1 Rutas marítimas con nombre
| Ruta | Une | Papel en el juego |
|---|---|---|
| Estrecho de Bering | alaska ↔ siberia-oriental | Une América y Asia (cruza el borde del mapa) |
| Atlántico Norte | artico ↔ groenlandia ↔ islandia ↔ escandinavia / islas-britanicas | El "puente de islas" entre América y Europa |
| Mar de Labrador | groenlandia ↔ canada-este | Segunda entrada a Groenlandia |
| Estrecho de Hudson | artico ↔ canada-este | Isla de Baffin – Ungava (no hay frontera por tierra) |
| Golfo y Antillas | eeuu-este, mexico-sur, centroamerica, norte-andino ↔ caribe | Convierte al Caribe en un cruce de caminos |
| Atlántico Sur | brasil ↔ sahel | Puente América del Sur–África |
| Gibraltar | iberia ↔ magreb | Puerta Europa–África por el oeste |
| Canal de Sicilia | europa-sur ↔ magreb | Puerta Europa–África por el centro |
| Mar Rojo | africa-oriental ↔ medio-oriente | Segunda puerta África–Asia |
| Canal de Mozambique | madagascar ↔ africa-oriental / africa-austral | Isla defensiva |
| Mar del Japón | japon ↔ china / siberia-oriental | Japón con dos accesos |
| Estrecho de Malaca | sudeste-asiatico ↔ insulindia | La puerta de Oceanía desde Asia |
| Mar de Timor y de Coral | insulindia ↔ australia-occidental / australia-oriental | Acceso a Australia |
| Mar de Tasmania | australia-oriental ↔ nueva-zelanda | Acceso a Nueva Zelanda |
| Pacífico Sur | cono-sur ↔ nueva-zelanda | **Ruta propia**: segunda entrada a Oceanía (cruza el borde del mapa) |
| Mar del Norte y Canal de la Mancha | islas-britanicas ↔ escandinavia / europa-occidental | Las Islas Británicas solo se alcanzan por mar |

## 5. Lectura estratégica (para el equilibrio)
- **Oceanía** (2) y **América del Sur** (3) son los continentes "de arranque": pequeños y con pocas entradas. La ruta del Pacífico Sur evita que Oceanía sea una fortaleza de una sola puerta.
- **Mesoamérica y Caribe** (2) es pequeño, pero con 3 entradas: es un corredor disputado entre las tres Américas.
- **Asia** (7) es el premio mayor y el más difícil: 5 entradas.
- **Europa** (5) está rodeada (América, África y Asia) y es muy disputada.
- Los territorios más conectados (6 vecinos) son `medio-oriente`, `asia-central`, `china` y `africa-oriental`: puntos calientes naturales.
- Promedio de 3,78 vecinos por territorio; ningún callejón de más de 1 territorio (los de 2 vecinos son iberia, madagascar, japon, australia-occidental y nueva-zelanda).

## 6. Cartas
- 45 cartas de territorio: **15 de Infantería, 15 de Caballería y 15 de Artillería**, asignadas en el JSON de forma que cada continente tenga una mezcla.
- 2 comodines. Mazo total: 47 cartas.

## 7. Ejércitos iniciales
Con 45 territorios (a 3 de 42), se usa la tabla estándar (SPEC-REG-001 §3.3): 2 jugadores = 40, 3 = 35, 4 = 30, 5–6 = 25. Territorios por jugador al repartir: 3 → 15; 4 → 11–12; 5 → 9; 6 → 7–8.

## 8. Misiones (modo Objetivos secretos)

| ID | Misión | Territorios aprox. |
|---|---|---|
| `m-an-af` | Conquistar América del Norte y África | 15 |
| `m-an-oc` | Conquistar América del Norte y Oceanía | 12 |
| `m-as-sa` | Conquistar Asia y América del Sur | 14 |
| `m-as-mc` | Conquistar Asia y Mesoamérica y Caribe | 13 |
| `m-eu-sa-1` | Conquistar Europa y América del Sur, y un continente más a elección | 13 + |
| `m-eu-oc-1` | Conquistar Europa y Oceanía, y un continente más a elección | 12 + |
| `m-latam-af` | Conquistar América del Sur, Mesoamérica y Caribe, y África | 16 |
| `m-ocupar-26` | Ocupar 26 territorios | 26 |
| `m-fortificar-19` | Ocupar 19 territorios con al menos 2 ejércitos en cada uno | 19 |

- `defaultOccupyMission`: 26 territorios (≈ 57 % de 45), para cuando el objetivo de una misión "eliminar" abandona la partida.
- Las misiones "eliminar al jugador X" las genera el servidor (SPEC-REG-003 §3).

## 9. Calibración (Fase 0)
Antes de dibujar el arte definitivo, el motor simulará miles de partidas con bots aleatorios en este grafo para medir:
- cuántas veces y durante cuántos turnos se mantiene cada continente;
- la duración media de la partida según el número de jugadores;
- la tasa de éxito de cada misión.

Con eso se ajustan los bonos y las misiones. Los cambios se registran en el *Historial*.

## 10. Cámara
- `initialZoom`: 1 (mapa completo).
- `maxZoom`: 4.
- La vista general deja un margen para las rutas que cruzan los bordes.

## 11. Criterios de aceptación
- [x] CA-1: El grafo tiene 45 territorios, es conexo y no tiene conexiones duplicadas ni a territorios inexistentes (validado con un script el 2026-12-05).
- [x] CA-2: Cada continente tiene al menos 2 entradas y ninguno supera el 30 % del mapa.
- [x] CA-3: Cada bono está dentro del rango `T/2` a `(T+E)/2`.
- [x] CA-4: `pnpm validate:maps` pasa con el JSON y el SVG definitivos.
- [x] CA-5: Tras la calibración de §9, ningún continente se mantiene más del doble de turnos que el promedio.

## 12. Preguntas abiertas
- [ ] ¿Te gusta dividir México en Norte y Sur, o prefieres México como un solo territorio (y por ejemplo separar Cuba del resto del Caribe)?
- [ ] ¿Mantenemos la ruta propia del Pacífico Sur (Cono Sur ↔ Nueva Zelanda)?
- [ ] ¿Nombres de continentes "oficiales" (América del Norte, …) o temáticos (por ejemplo, "Tierras del Norte")? Se asumen los oficiales.
- [x] Estilo visual del mapa: **tablero animado** de diseño propio ([ADR-0019](../decisiones/0019-estilo-tablero-animado.md)). Se descartó el pergamino antiguo.

## 13. Archivos
- **Definición:** [`tools/mapas/mundo.def.mjs`](../../tools/mapas/mundo.def.mjs), con los países que forman cada territorio y las anclas.
- **Tablero generado:** `assets/mapas/mundo.svg` y `assets/mapas/mundo.datos.json` ([ADR-0018](../decisiones/0018-mapas-generados-desde-natural-earth.md)).
- **Vista previa animada:** `npm run vista` en `tools/mapas`, luego abrir http://localhost:5180/.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación: 45 territorios, 7 continentes, 85 conexiones, bonos iniciales y 9 misiones. |
| 2026-12-05 | Tablero generado desde Natural Earth con estilo «tablero animado» (§12, §13; ADR-0018, ADR-0019). |
| 2026-12-05 | Estilo minimalista y geometría en raster (ADR-0022). Cajas ajustadas: Canadá corta en 58° N, Siberia Occidental/Oriental en 98° E, Nueva Zembla entera en Siberia Occidental, Amazonía hasta 12° S. |
| 2026-12-05 | Fronteras rusas con líneas a mano (Urales, Yeniséi), Ungava a Canadá Oriental, enlace Ártico–Canadá Oriental por mar, sin montañas (ADR-0024). |
| 2026-12-05 | Islandia agrandada ×1.45 (opción `escala` del generador) para que se pueda jugar sobre ella. |
| 2026-12-05 | Calibración de la Fase 0 ([calibracion.md](calibracion.md), `corepack pnpm calibrate -- --partidas 2000`, semillas 1…2000, preset recomendado, bots): conquista mundial 57–78 turnos de media (17–21 rondas) para 3–6 jugadores, ninguna sin terminar. Control medio de continente 1,9 (Asia) a 5,2 turnos (Oceanía), promedio 3,4: CA-5 se cumple (máximo 1,5× el promedio). Misiones: las de dos continentes ganan 0,56–0,66 de lo esperado, `m-ocupar-26` 1,43 y «eliminar» 1,58. Sin cambios de bonos ni misiones (los decide el usuario). |
| 2026-12-05 | Calibración regenerada al cerrar la Fase 0 (`corepack pnpm calibrate --partidas 2000 --fecha 2026-12-05`): mismas cifras que la entrada anterior (los bots de 3–6 jugadores no tienen neutral). Nuevo dato: sin los controles vigentes al terminar la partida, el promedio de control es 3,5 turnos (3,4–3,6 según jugadores) y CA-5 también se cumple. |
| 2026-12-05 | Cierre de la Fase 0: CA-4 (`validate:maps` pasa) y CA-5 (calibración: el control medio máximo es 1,5× el promedio; ver `calibracion.md`) en verde. |
