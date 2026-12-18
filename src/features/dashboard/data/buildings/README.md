# Edificios (piloto)

Ubicación física de los tableros para la vista **Edificio** del Mapa de Red: en las sedes que tienen planos, el Mapa de Red es el edificio (sus pisos, los tableros de cada piso y los puntos de monitoreo de cada tablero), sin otra vista de la red.

| Archivo | Qué trae |
|---|---|
| `<edificio>/layout.json` | Pisos (de la azotea al nivel más bajo) y tableros: su piso, su posición en el plano si hay planos de planta (decímetros desde la esquina superior izquierda), el tablero que lo alimenta y los datos del unifilar (tensión, potencia instalada, máxima demanda, montaje). Para el Edificio 3D, `model3d` y el `offset` de cada plano (abajo). |
| `<edificio>/plans/<plano>.json` | Muros simplificados del plano de un piso (el `d` de un path SVG, solo `M` y `l`). La vista Edificio del Mapa de Red no los usa; solo los descarga el módulo **Edificio 3D**, que levanta los muros y saca la losa de cada piso. |

Qué sede usa qué edificio se decide en `BUILDINGS` (`lib/building-layout.ts`). Los tableros de la plataforma se cruzan con los de los planos por nombre (`normalizePanelCode`). Solo cuentan los tableros: los puntos se nombran por su carga y los planos no los dibujan.

La vista dibuja solo los **tableros con medidor**: los que mide la plataforma (`activeDistribution` en `lib/building-feeders.ts`). Los tableros sin medidor no se dibujan ni se listan: si el circuito que los alimenta se mide, ya aparecen como puntos de monitoreo del tablero con medidor. El `parent` se usa solo entre tableros con medidor (saltando los sin medidor del medio, `measuredFeeder`): la nota «Alimenta a X» al pie de una columna y el tramo del montante que se ilumina. Se dibujan en el gemelo isométrico del edificio (`lib/building-twin.ts`, `components/network-building-twin.tsx`); la proyección y los sólidos (`lib/iso-kit.ts`) están adaptados de [zeia-copilot-hackcis-2026](https://github.com/jack-jimenes/zeia-copilot-hackcis-2026) (MIT, © 2026 Equipo FisiOps; el aviso de licencia va en `iso-kit.ts`).

Un tablero con medidor que no tiene piso aquí (su nombre en la plataforma no coincide con ningún `code` ni `label`, o su `level` es `null`) no se dibuja: para no esconder su consumo, la vista lo pone arriba del edificio, en la franja «Sin piso en los planos» con sus kWh y su parte de la sede; un clic lo abre como un piso más, con sus puntos y el motivo (`buildingAbsences`). Para ubicarlo, agrega su código al nombre en la plataforma o agrégalo aquí con su `level` (y su `parent` si se sabe).

## sanna-san-borja

Sacado de los planos IIEE de la Clínica Sanna San Borja: unifilares rev. 2 (20/01/2025), distribución de tableros y subestación (10/12/2024).

- **Piso y posición:** de los planos de distribución (láminas IE-08 a IE-15). Si un tablero no aparece en ellos, el piso sale del unifilar.
- **Quién alimenta a quién:** de los unifilares (circuitos que nombran a otro tablero y notas «Acometida …» / «Viene del …»). Hay dato para 64 de los 223 tableros; sale del `parent` de cada tablero (`resolveFeeds` en `lib/building-layout.ts`).
- **Huecos conocidos en los datos:** TF-AZ2 y TDP-AAP1-AA-P8 figuran alimentándose uno al otro (se corta el ciclo y queda TF-AZ2 como inicio). TE-S1.5, TES-GAM, TF-COC.1, TF-COC.2 y TN-S1.5 dicen «Acometida TG-E1.2», un tablero que no está en los planos, así que no tienen `parent`. Los tableros generales (TG-P1, TG-P2, TG-E1, TG-E2, TDP, TGA-N…) y otros como TG-RT no figuran en los unifilares procesados: no se sabe de dónde se alimentan. Para completarlos hay que agregar `parent` en `layout.json` a partir de las láminas de unifilares. El «Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)» de la plataforma no está en los planos (no hay ningún TFC-BAF); en el semisótano hay un TF-BA junto a T-CONTROL y T-BSA, sin confirmar si es el mismo.
- Los DWG se convirtieron con LibreDWG 0.15 y un script de Python que no está en este repositorio.

## oechsle-salaverry

Sacado del diagrama unifilar «as built» de la Multitienda Oechsle Salaverry (un solo DWG: sistema eléctrico en media tensión, tableros generales, el diagrama de cada tablero y el diagrama de montantes). Sede «Salaverry» de la plataforma; la empresa puede venir como Oechsle o como Tiendas Peruanas. No hay planos de planta: los tableros no tienen `pos` y `plans` va vacío.

- **Piso:** del diagrama de montantes, que dibuja cada piso con sus tableros. Ahí los tableros que dan servicio al 1.er y 2.º piso (TD-A1, TD-T1, TDE-A1, TD-ST1, TD-SG1…) están todos en el 2.º piso, y el 1.er piso no tiene ninguno. TTA-TR1 y TGE-TR1 no salen en los montantes: van en el sótano 1 porque sus alimentadores a cada piso miden lo mismo que los de TG-TR1 (45, 55 y 55 m), es decir, salen del mismo cuarto. TF-ASC1 y TF-ASC2 van en el piso 6 porque sus circuitos son de la sala de máquinas de los ascensores, que los montantes ponen en ese piso. TAB-SOT2 va en el sótano 2 por su nombre («SOTANO»), aunque los montantes no dibujan ese sótano.
- **Quién alimenta a quién:** de los cuadros de alimentadores de cada tablero general y de la etiqueta de origen de cada diagrama (el círculo con el circuito y el tablero). TG-TR1 sale del TR-1 (630 kVA) y TG-TR2 del TR-2 (1250 kVA, aire acondicionado). La emergencia va de TG-TR1 a la transferencia automática TTA-TR1, que también recibe el grupo electrógeno (TG-E), y de ahí a TGE-TR1. Los sistemas estabilizados: TGE-TR1 → TD-UPS1 → TD-ST4 → TD-ST1, TD-ST2, TD-ST3 y TD-SFIN; TGE-TR1 → TD-UPS2 → TD-SG2 → TD-SG1. TF-BS, TF-BA y TACI cuelgan de TG-TR1 según los montantes (el cuadro de TG-TR1 no los nombra). TD-ES y TDE-ES (estacionamientos del piso 4) se alimentan del centro comercial: no cuelgan de ningún tablero de la tienda.
- **Nombres distintos para el mismo tablero:** los montantes usan otros códigos que los diagramas. Van como `label`: TD-FIN = TD-TFIN, TD-CR = TD-CR1, TDF-FE = TD-FE, TDF-F = TD-F, SUB-TG-TR2 = SUBTD-TG-TR2.
- **Huecos conocidos en los datos:** sin piso, porque ni los montantes ni su diagrama dicen dónde están: TG-E, TD-A4, TDE-A4, TD-ST4, TD-CR2, TD-UPS1, TD-UPS2, TDF-AAE, TF-UMAS1, TF-UMAS2, TF-VM, SUBTD-TG-TR2 y TDF-AA1. Por el nombre, varios dan servicio al 4.º piso, que en los montantes es estacionamiento. El circuito 9E de TGE-TR1 es TD-CR2 en su cuadro, pero el diagrama de TAB-SOT2 dice que sale de ahí. TD-SFIN sale del circuito C6 de TD-ST4 según TD-ST4, y del C4 de TD-ST2 según su propio diagrama. TD-SG3 solo figura en los montantes.
- El DWG (AutoCAD 2013) se convirtió a JSON con `dwgread` de LibreDWG 0.15 y se revisó dibujando cada diagrama; los scripts no están en este repositorio.

## Edificio 3D

El módulo Edificio 3D (`src/features/building-3d/`) arma la escena con estos mismos archivos (`lib/building-scene.ts`):

- **`model3d`** (en `layout.json`, todo opcional): `metersPerUnit` (unidades de los planos y de `pos`: decímetros = `0.1`), `floorHeight` (de piso a piso, m), `slabThickness` y `wallHeight` (m). Lo que falte toma el valor por defecto (0.1, 3.2, 0.2 y 2.6); Salaverry no lo trae: no tiene planos y se dibuja en esquema.
- **`offset`** de cada plano (`plans.<plano>.offset`, en unidades del plano): cada plano se recortó a su piso, así que sus orígenes no coinciden. El `offset` dice dónde cae el origen de cada plano respecto al del plano de referencia (el semisótano). En Sanna San Borja se calcularon haciendo coincidir los muros de cada piso con los del de abajo (la traslación con más celdas de muro en común, en una grilla de 1 m y después de 0,5 m); la torre (pisos 5 a 7 y azotea) coincide en más del 90%. Si un piso queda corrido, se corrige aquí a mano.
- **Qué se levanta**: los trazos de 30 cm o más; no los arcos de las puertas (trazos de 3 o más tramos cortos en diagonal) ni las X que marcan vacíos (dos diagonales de más de 4 m que se cruzan), que además quedan sin losa (salvo en el nivel más bajo). La losa es lo encerrado por los muros (`lib/plan-geometry.ts`).
- Un tablero con medidor sin `pos` va en el borde de la losa de su piso, marcado como «posición aproximada». Para ubicarlo de verdad, agrega su `pos` (decímetros desde la esquina superior izquierda de su plano).

**Estos archivos son públicos:** todo lo que va en el frontend se puede descargar sin iniciar sesión. Para producción, estos datos tienen que venir del backend.
