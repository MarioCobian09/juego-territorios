# ADR-0023: El mapa `clasico` usa las regiones tradicionales

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-MAP-002 §3.1, SPEC-MAP-004 |
| Revisa | ADR-0021 (división del mapa `clasico`); matiza ADR-0010 para este mapa |

## Contexto
El grupo quiere dos mapas:
- **`mundo`:** con identidad propia;
- **`clasico`:** que se sienta como el tablero tradicional.

En el borrador de `clasico` faltaban regiones que el grupo reconoce: Ontario, Canadá Oriental, Urales y Siberia. Además, Centroamérica separada no le convence.

## Decisión
- **`clasico` adopta las regiones tradicionales que el grupo pidió**, con nombres geográficos reales en español:
  - Ontario;
  - Canadá Oriental (Quebec y el Atlántico);
  - Urales (con Nueva Zembla);
  - Siberia;
  - Centroamérica y las Antillas se funden con México en un solo territorio, **México y Centroamérica**.
- **Límite que se mantiene (ADR-0010):** el mapa no es una copia uno a uno del tablero oficial. Son propios:
  - el número de territorios (43);
  - varias divisiones (Asia Central, Lejano Oriente Ruso, Nueva Zelanda, África en 7, Oceanía en 5);
  - las fronteras exactas, trazadas sobre países reales;
  - las conexiones;
  - los bonos;
  - el arte.
- **`mundo` no cambia:** sigue siendo el mapa con identidad propia.
- **Mismo estilo en los dos mapas:** minimalista, mismo generador, mismos grosores y mismas pruebas (ADR-0022). Solo cambia la distribución de territorios.

## Consecuencias
- **Positivas:** el grupo tiene un mapa familiar y otro original, con el mismo aspecto visual.
- **Negativas:** si el juego se publica fuera del grupo de amigos, conviene revisar `clasico` para que no se parezca demasiado al tablero comercial.
