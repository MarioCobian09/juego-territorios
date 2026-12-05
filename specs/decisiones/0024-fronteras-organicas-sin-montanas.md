# ADR-0024: Fronteras orgánicas, sin montañas y estrechos con ruta más anchos

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-MAP-001 §2.1, SPEC-MAP-003, SPEC-MAP-004 |
| Revisa | ADR-0022 (montañas, cortes por caja) |

## Contexto
El grupo revisó los dos mapas y señaló cuatro cosas:
- los territorios de Rusia se veían «muy lineales»: los cortes por caja dejaban rectas de meridiano que no parecen fronteras;
- Canadá Oriental tenía una «pestaña» del Ártico (la península de Ungava al norte de 58° N);
- las montañas «parecen polígonos mal puestos»;
- las Islas Británicas estaban demasiado pegadas a Europa Occidental.

## Decisión
- **Cortes con líneas a mano (`tools/mapas/cortes.mjs`).** Rusia se divide con líneas onduladas de sur a norte:
  - Urales, siguiendo la cordillera y la bahía de Baidarata;
  - Ob;
  - Yeniséi;
  - Ojotsk, por el estrecho de Tartaria y el mar de Ojotsk, así que Sajalín va con el Lejano Oriente.

  Además:
  - la República de Altái se recorta con un polígono;
  - Nueva Zembla y la Tierra de Francisco José se asignan juntas.

  El generador acepta `poly` y `minusPoly` (polígonos [lon, lat]) además de `box` y `minus`. Las mismas líneas se usan en `mundo` y en `clasico`, para que el estilo sea idéntico.
- **Ungava y el norte de Labrador** pasan a Canadá Oriental en los dos mapas. El enlace Ártico–Canadá Oriental pasa a ser una ruta marítima por el estrecho de Hudson, que así queda abierto.
- **Sin montañas:** se quitan la capa `#montanas` y el glifo. Una prueba garantiza que no vuelvan.
- **Estrechos con ruta:** los territorios unidos por una ruta marítima quedan separados al menos 5 px (antes, 2.4 px). El canal se ve y la ruta lo cruza (Canal de la Mancha, Gibraltar, Bab el-Mandeb, Corea–Japón).

## Fuera de alcance
La petición de agregar «Irkutsk» al mapa `clasico` se deja fuera. Con ella, Asia quedaría idéntica, región por región, al tablero comercial; eso cruza el límite de ADR-0023.

## Consecuencias
- **Positivas:** las fronteras interiores de Rusia parecen fronteras reales; el mapa queda más limpio.
- **Negativas:** cada línea a mano debe comprobarse contra la costa. Si una línea corre paralela a la costa, deja franjas finas que las pruebas 17, 18 y 23 detectan.
