# SPEC-MAP-008: Mapas `japon`, `norteamerica` y `britanicas`

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-16 |
| Relacionadas | SPEC-MAP-001 (formato), ADR-0010, ADR-0037 |

Costas de Natural Earth y divisiones propias. Se dibujan con `tools/mapas/siembra.mjs` a partir de `tools/mapas/<id>.def.mjs`.

## Japón (`japon`)
50 territorios, 8 regiones, 2–8 jugadores.

| Región | Bono | Territorios |
|---|---|---|
| Kyushu | 4 | Tsushima, Hizen, Buzen, Chikugo, Bungo, Higo, Hyuga, Satsuma |
| Shikoku | 4 | Iyo, Tosa, Sanuki, Awa, Awaji |
| Chugoku | 4 | Nagato, Suo, Iwami, Bingo, Izumo, Bitchu, Oki |
| Tanba | 3 | Inaba, Harima, Tajima, Tamba |
| Kinai | 3 | Settsu, Yamato, Kii, Ise |
| Chubu | 5 | Omi, Echizen, Noto, Mino, Etchu, Mikawa, Shinano, Suruga |
| Kanto | 4 | Kai, Izu, Musashi, Sagami, Shimosa, Kazusa |
| Tohoku | 5 | Sado, Kozuke, Hitachi, Echigo, Aizu, Dewa, Rikuzen, Mutsu |

## Norteamérica (`norteamerica`)
52 territorios, 9 regiones, 2–8 jugadores.

| Región | Bono | Territorios |
|---|---|---|
| Pacífico Norte | 4 | Alaska, Yukón, Columbia, Vancouver, Oregón |
| Ártico | 3 | Groenlandia, Ellesmere, Victoria, Baffin, Mackenzie |
| Nueva Francia | 4 | Quebec, Labrador, San Lorenzo, Acadia, Nueva York, Detroit |
| Montañas Rocosas | 3 | Alberta, Dakota, Idaho, Colorado |
| Grandes Llanuras | 6 | Saskatchewan, Manitoba, Winnipeg, Ontario, Minnesota, Nebraska, Iowa, Illinois |
| Sur | 5 | Oklahoma, Texas, Luisiana, Misisipi, Kentucky, Virginia, Georgia, Florida |
| Lejano Oeste | 3 | Nevada, California, Arizona, Baja California, Sonora, Chihuahua |
| México | 4 | Monterrey, Guadalajara, México, Oaxaca, Yucatán |
| Caribe | 3 | Guatemala, Nicaragua, Panamá, Cuba, La Española |

## Islas Británicas (`britanicas`)
57 territorios, 11 regiones, 2–8 jugadores.

| Región | Bono | Territorios |
|---|---|---|
| Tierras Altas | 3 | Hébridas, Sutherland, Cromarty, Inverness, Aberdeen, Perth |
| Tierras Bajas | 3 | Argyll, Stirling, Fronteras, Galloway |
| Norte | 5 | Northumbria, Cumbria, Yorkshire, Lancashire, Sheffield, Humber, Man |
| Centro | 5 | Cheshire, Derby, Lincoln, Worcester, Midlands, Gloucester |
| Sureste | 4 | Anglia Oriental, Oxford, Buckingham, Londres, Kent, Hampshire |
| Suroeste | 3 | Somerset, Dorset, Devon, Cornualles |
| Gales | 4 | Anglesey, Gwynedd, Powys, Pembroke, Glamorgan |
| Úlster | 4 | Donegal, Antrim, Tyrone, Down, Monaghan |
| Connacht | 3 | Mayo, Leitrim, Roscommon, Galway |
| Leinster | 4 | Meath, Offaly, Wicklow, Kilkenny, Wexford |
| Munster | 3 | Clare, Tipperary, Kerry, Cork, Waterford |

## Comprobado
Con bots y las reglas recomendadas, 15 partidas por combinación (conquista y misiones, 3 a 6 jugadores): todas terminan. En `norteamerica`, el Caribe es la región que más se conserva (hasta 2,7 veces la media con 4 jugadores).
