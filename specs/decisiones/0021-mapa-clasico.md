# ADR-0021: Segundo mapa mundial «clásico» de 6 continentes

| Campo | Valor |
|---|---|
| Estado | Aceptada (revisada por ADR-0023) |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-MAP-002, SPEC-MAP-004 |
| Complementa | ADR-0010, ADR-0016, ADR-0018 |

## Contexto
Al grupo le gusta el mapa `mundo` (45 territorios, 7 continentes), pero lo nota distinto del tablero tradicional que conoce. Compartió una imagen de referencia: 6 continentes, territorios grandes y conexiones marítimas a la vista.

## Decisión
- **Se conserva `mundo` sin cambios de diseño.** Hay una copia de seguridad del estado actual en `tools/mapas/respaldos/mundo-2026-12-05/`.
- **Se agrega un segundo mapa, `clasico`**, con la sensación de los tableros tradicionales:
  - 6 continentes (sin Mesoamérica: México y Centroamérica pasan a América del Norte);
  - 42 territorios grandes;
  - nombres en español.
- **División, nombres y conexiones son de diseño propio (ADR-0010).** No se copia el tablero oficial:
  - las fronteras siguen agrupaciones de países reales (por ejemplo, Insulindia/Nueva Guinea por la frontera Indonesia–PNG, o Australia Occidental por el límite real del estado);
  - las rutas marítimas siguen estrechos reales.
- **Detalles que se agregan respecto a la referencia:**
  - cordilleras (Rocosas, Apalaches, Andes, Alpes, Cárpatos, Urales, Himalaya, Verjoyansk…);
  - nombres de océanos;
  - insignias de bono;
  - rutas animadas;
  - mismo estilo «tablero animado» (ADR-0019).
- **Mismo generador y mismas pruebas:** `node generar.mjs clasico`, y la vista previa con `?mapa=clasico`.

## Alternativas descartadas
- **Cambiar `mundo` para que se parezca a la referencia:** se perdería un mapa que al grupo le gusta.
- **Copiar la división oficial de 42 territorios:** va contra ADR-0010 (identidad propia).

## Consecuencias
- **Positivas:**
  - el grupo puede elegir entre un mapa más detallado (`mundo`) y uno más directo (`clasico`);
  - con 42 territorios se usan las tablas de ejércitos iniciales estándar.
- **Negativas:** las pruebas del mapa deben poder correr sobre cualquier mapa, no solo sobre `mundo`.
