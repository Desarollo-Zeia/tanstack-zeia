# Edificios (piloto)

Ubicación física de los tableros para la vista **Edificio** del Mapa de Red: en las sedes que tienen planos, es la pantalla de entrada del mapa.

| Archivo | Qué trae |
|---|---|
| `<edificio>/layout.json` | Pisos (de la azotea al semisótano) y tableros: su piso, su posición en el plano (decímetros desde la esquina superior izquierda), el tablero que lo alimenta y los datos del unifilar (tensión, potencia instalada, máxima demanda, montaje). |
| `<edificio>/plans/<plano>.json` | Muros simplificados del plano de un piso (el `d` de un path SVG). Cada plano es un archivo aparte que solo se descarga al abrir ese piso. |

Qué sede usa qué edificio se decide en `BUILDINGS` (`lib/building-layout.ts`). Los tableros de la plataforma se cruzan con los de los planos por nombre (`normalizePanelCode`). Solo cuentan los tableros: los puntos se nombran por su carga y los planos no los dibujan.

## sanna-san-borja

Sacado de los planos IIEE de la Clínica Sanna San Borja: unifilares rev. 2 (20/01/2025), distribución de tableros y subestación (10/12/2024).

- **Piso y posición:** de los planos de distribución (láminas IE-08 a IE-15). Si un tablero no aparece en ellos, el piso sale del unifilar.
- **Quién alimenta a quién:** de los unifilares (circuitos que nombran a otro tablero y notas «Acometida …» / «Viene del …»). Hay dato para 64 de los 223 tableros; el resto se muestra como «sin dato».
- Los DWG se convirtieron con LibreDWG 0.15 y un script de Python que no está en este repositorio.

**Estos archivos son públicos:** todo lo que va en el frontend se puede descargar sin iniciar sesión. Para producción, estos datos tienen que venir del backend.
