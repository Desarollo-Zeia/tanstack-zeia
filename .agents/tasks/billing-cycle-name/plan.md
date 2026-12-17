# Implementation Plan — `name` del backend como etiqueta del ciclo de facturación

## Contexto

- Sí existe el contrato: `GET /headquarter/{id}/water/billing-cycles/` → `WaterBillingCyclesResponse` (`src/features/water/types.ts`). Su forma coincide con el JSON del usuario salvo por `name`, que todavía no está declarado. El equivalente de energía es `GET /headquarter/{id}/billing-cycles/?billing_type=energy` → `BillingCyclesResponse` (`src/features/dashboard/types.ts`). Es el mismo recurso del backend, así que asumimos que también envía `name`.
- Bug actual: `getCycleLabel()` (`src/features/dashboard/lib/billing-format.ts`) arma la etiqueta con el mes de `start_date`. El ciclo 30 (`start_date: 2026-09-30`, `name: "Octubre 2026"`) se muestra como "Septiembre 2026", y el comparador termina con dos opciones "Septiembre 2026". El eje X de la gráfica mensual (`getShortLabel`) muestra "Sept" en las dos barras.

## Decisiones

1. Tipos: `name: string` (obligatorio) va justo después de `energy_headquarter` en `WaterBillingCycleItem` y `BillingCycleItem`, porque así viene en el contrato. Si una respuesta (por ejemplo, la de energía) aún no trae `name`, el respaldo en tiempo de ejecución de la decisión 2 evita la regresión.
2. Una sola fuente de verdad: `getCycleLabel()` devuelve `cycle.name.trim()` cuando es un string no vacío. Si no, usa el respaldo actual (mes de `start_date`, "Julio 2026"), y si `start_date` no se puede leer devuelve `'—'`. Agua lo reutiliza sin cambios porque `getWaterCycleLabel` es un re-export (`src/features/water/lib/water-billing-format.ts` línea 13).
3. Eje X de las gráficas mensuales (`getShortLabel`, duplicado en las gráficas de energía y agua): pasa a ser las 3 primeras letras de la primera palabra de `getCycleLabel(cycle)` ("Octubre 2026" → "Oct"). Así el tick, el tooltip, el selector, el desglose y el hero muestran siempre el mismo mes. Consecuencia aceptada: septiembre pasa de "Sept" (abreviatura ICU) a "Sep". Los demás meses no cambian ("Jun", "Jul", ...) y el test existente que busca el botón "Jun" sigue pasando. Se edita cada función en su archivo, sin nuevo export, para mantener el diff local.
4. Sin cambios de código porque ya pasan por `getCycleLabel`/`getWaterCycleLabel` (heredan el `name` solos):
   - opciones del selector y banner "Comparando X - Y": `billing-comparison.tsx`, `water-billing-comparison.tsx`
   - "Desglose — X": `monthly-billing-detail.tsx`, `water-monthly-billing-detail.tsx`
   - encabezado del hero, `getPrevLabel` (`.split(' ')[0]` → "Septiembre"), "Ahorraste frente a…" / "Gastaste más que en…" y "Tu pico máximo": `monthly-billing-hero.tsx`, `water-monthly-billing-hero.tsx`
   - títulos del tooltip de ambas gráficas
5. NO se tocan:
   - rangos de fecha `formatCycleRange`/`formatWaterCycleRange`
   - orden por `start_date` en `use-monthly-billing.ts`, `use-water-monthly-billing.ts` y los comparadores
   - parámetros `start_date`/`end_date` de `billing-calculate`
   - `daysInCycle`
   - `BillingCycleTable`/`WaterBillingCycleTable`: usan `consumption-cycle/detail` y muestran un rango de fechas
6. Tests: solo se editan archivos existentes, sin crear archivos nuevos. Todos los fixtures de ciclo reciben `name`, porque `tsc -b` revisa también los tests (`tsconfig.app.json` → `"include": ["src"]`). Se agregan bloques `it` de regresión dentro de los archivos existentes.
7. Docs: se actualiza la sección 15 de `src/features/dashboard/api/README.md` y se agrega una nueva sección 9 en `src/features/water/api/README.md`. `AGENTS.md` NO se toca: lo revisé y en ningún lugar dice que las etiquetas salen de `start_date`.
8. No se reestructura el workflow: es un solo tema (~13 archivos), y el loop existente implementa este plan.

## Comandos (de `package.json` / `AGENTS.md` §7; Windows PowerShell: encadenar con `;`, no `&&`)

- Typecheck + build: `pnpm build` (`tsc -b && vite build`)
- Lint: `pnpm lint` (`eslint .`, debe quedar con 0 errores y 0 warnings)
- Tests: `pnpm test --run` (= `vitest --run`). Por archivo: `pnpm test --run <ruta1> <ruta2>`

Nota del planner: el shell no respondió en este paso, así que no pude medir el estado base. Antes del ítem 1, corre `pnpm test --run` y anota cualquier fallo preexistente. No arregles fallos ajenos a esta tarea.

---

- [ ] 1. Declarar `name` en ambos tipos y agregar `name` a todos los fixtures de ciclo existentes. Todavía sin cambio de comportamiento: los nombres coinciden con el mes de `start_date`.
      Tipos: inserta `name: string` justo después de `energy_headquarter: number`, con el comentario `// Etiqueta del ciclo enviada por el backend (p.ej. "Octubre 2026")`, en:
      - `WaterBillingCycleItem` (`src/features/water/types.ts` ~l.179)
      - `BillingCycleItem` (`src/features/dashboard/types.ts` ~l.433, bajo `// Billing Cycles (Ciclos de Facturación)`)

      Fixtures: pon `name` justo después de `energy_headquarter` en cada objeto de ciclo:
      - `src/features/dashboard/api/billing-cycles.test.ts`: id 1 → `'Julio 2026'`. Agrega `expect(result.results[0].name).toBe('Julio 2026')`.
      - `src/features/water/api/water-billing-cycles.test.ts`: en el test `'returns WaterBillingCyclesResponse shape'` reemplaza el fixture por la respuesta real del usuario, tal cual:
        - `{ id: 30, energy_headquarter: 200, name: 'Octubre 2026', start_date: '2026-09-30', end_date: '2026-10-29', is_current: true, billing_type: 'water' }`
        - `{ id: 28, energy_headquarter: 200, name: 'Septiembre 2026', start_date: '2026-09-04', end_date: '2026-09-29', is_current: false, billing_type: 'water' }`
        - `count: 2`. Llama `fetchWaterBillingCycles(200)` y afirma `results[0].name === 'Octubre 2026'` y `results[1].name === 'Septiembre 2026'`. Conserva las aserciones de `count`, `length`, `is_current` y `billing_type`.
      - `src/features/dashboard/components/billing-comparison.test.tsx` (`mockCycles`): id 2 → `'Julio 2026'`, id 1 → `'Junio 2026'`.
      - `src/features/dashboard/components/billing-detail-table.test.tsx` (`mockCycles`): id 1 → `'Junio 2026'`, id 2 → `'Julio 2026'`.
      - `src/features/dashboard/components/monthly-billing-view.test.tsx` (`mockCycles`): id 0 → `'Mayo 2026'`, id 1 → `'Junio 2026'`, id 2 → `'Julio 2026'`.
      - `src/features/water/components/water-monthly-billing-view.test.tsx` (`mockCycles`): id 0 → `'Mayo 2026'`, id 1 → `'Junio 2026'`, id 2 → `'Julio 2026'`.
      Files: src/features/water/types.ts, src/features/dashboard/types.ts, src/features/dashboard/api/billing-cycles.test.ts, src/features/water/api/water-billing-cycles.test.ts, src/features/dashboard/components/billing-comparison.test.tsx, src/features/dashboard/components/billing-detail-table.test.tsx, src/features/dashboard/components/monthly-billing-view.test.tsx, src/features/water/components/water-monthly-billing-view.test.tsx
      Verify: `pnpm build` termina sin errores de TypeScript (en particular, ningún "Property 'name' is missing"). `pnpm test --run src/features/dashboard src/features/water` pasa completo.

- [ ] 2. Hacer que la etiqueta salga de `name` (lógica + gráficas) y cubrir el bug con tests de regresión dentro de los archivos existentes. Depende del ítem 1.
      a) `src/features/dashboard/lib/billing-format.ts`: reemplaza el JSDoc y el cuerpo de `getCycleLabel`. El resto del archivo no cambia.
      ```ts
      /**
       * Etiqueta del ciclo para la UI: usa el `name` que envía el backend ("Octubre 2026").
       * Si `name` viene vacío o no existe, la deriva del mes de `start_date` ("Julio 2026");
       * devuelve "—" si la fecha no se puede interpretar.
       */
      export function getCycleLabel(cycle: BillingCycleItem): string {
        const name = typeof cycle.name === 'string' ? cycle.name.trim() : ''
        if (name) return name
        const start = parseISODateLocal(cycle.start_date)
        if (!start) return '—'
        const monthName = start.toLocaleString('es-ES', { month: 'long' })
        return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${start.getFullYear()}`
      }
      ```
      b) `src/features/dashboard/components/monthly-billing-chart.tsx` y `src/features/water/components/water-monthly-billing-chart.tsx`: reemplaza el cuerpo de `getShortLabel` (los imports se mantienen, `getCycleLabel` sigue en uso):
      ```ts
      /** Etiqueta corta del eje X: 3 primeras letras del nombre del ciclo ("Octubre 2026" → "Oct") */
      function getShortLabel(cycle: BillingCycleItem): string { // WaterBillingCycleItem en agua
        return getCycleLabel(cycle).split(' ')[0].slice(0, 3)
      }
      ```
      c) `src/features/dashboard/components/billing-comparison.test.tsx`:
         - Renombra `'labels each selector with the month of its cycle dates'` → `'labels each selector with the cycle name'`. Las aserciones no cambian.
         - Agrega `it('uses the backend cycle name and falls back to the start_date month when name is empty', ...)`. Fixture vía `mockBillingCycles({...})`:
           - id 2: `name: 'Julio 2026'`, `start_date: '2026-06-30'`, `end_date: '2026-07-29'`, `is_current: true`
           - id 1: `name: ''`, `start_date: '2026-06-01'`, `end_date: '2026-06-29'`, `is_current: false`
           - ambos con `energy_headquarter: 67` y `billing_type: 'energy'`
           - `mockBillingCalculate()` sin argumentos: los dos meses son '06', así que ambos reciben `leftResponse`.
         - Aserciones:
           - `await waitFor(() => expect(screen.getByText(/Comparando Junio 2026 - Julio 2026/)).toBeInTheDocument())`
           - `getByText('Julio 2026')` viene de `name`
           - `getByText('Junio 2026')` viene del respaldo por `start_date`
           - Con la lógica anterior aparecerían dos "Junio 2026" y fallaría.
      d) `src/features/water/components/water-monthly-billing-view.test.tsx`:
         - Agrega una constante `backendNamedCycles: WaterBillingCyclesResponse` con la respuesta verbatim del usuario (la misma del ítem 1) y un comentario en español explicando que el ciclo 30 empieza el 30/09 pero se llama "Octubre 2026".
         - Agrega `it('usa el name del backend como etiqueta aunque start_date caiga en el mes anterior', ...)`:
           - `vi.spyOn(billingCyclesApi, 'fetchWaterBillingCycles').mockResolvedValue(backendNamedCycles)`
           - render `<WaterMonthlyBillingView sedeId={200} />`
           - `await waitFor(() => expect(screen.getByText(/Ahorraste frente a septiembre 2026/)).toBeInTheDocument())`. Ambos ciclos caen en '2026-09', así que el mock da 1500 a cada uno: delta 0, que cuenta como ahorro.
           - luego `getByText('Desglose — Octubre 2026')`, `getByRole('button', { name: 'Sep' })` y `getByRole('button', { name: 'Oct' })`
      e) `src/features/dashboard/components/monthly-billing-view.test.tsx`: el mismo test que en d), con `fetchBillingCycles` y `<MonthlyBillingView sedeId={67} />`. Fixture: ids 30/28 con las mismas fechas y `name`s, `energy_headquarter: 67`, `billing_type: 'energy'`. El mock da 2000 a cada ciclo.
      Files: src/features/dashboard/lib/billing-format.ts, src/features/dashboard/components/monthly-billing-chart.tsx, src/features/water/components/water-monthly-billing-chart.tsx, src/features/dashboard/components/billing-comparison.test.tsx, src/features/water/components/water-monthly-billing-view.test.tsx, src/features/dashboard/components/monthly-billing-view.test.tsx
      Verify: `pnpm test --run src/features/dashboard/components/billing-comparison.test.tsx src/features/dashboard/components/monthly-billing-view.test.tsx src/features/water/components/water-monthly-billing-view.test.tsx` pasa, incluidos los 3 tests nuevos y los existentes ("Desglose — Julio 2026" y el botón "Jun"). Después `pnpm lint` debe quedar con 0 errores y 0 warnings.

- [ ] 3. Documentar el campo `name` y la regla de etiqueta.
      a) `src/features/dashboard/api/README.md` §15 "Billing Cycles", en inglés como el resto de la sección:
         - En el bloque `interface BillingCycleItem`, agrega `name: string        // display label sent by the backend, e.g. "Octubre 2026"` justo después de `energy_headquarter: number`.
         - Debajo del bloque de código, agrega `> **Note:**` explicando:
           - `name` es la etiqueta visible del ciclo.
           - La UI la muestra vía `getCycleLabel()` (`src/features/dashboard/lib/billing-format.ts`) en selectores, gráfica mensual (el eje usa sus 3 primeras letras), desglose y hero.
           - No se deriva de `start_date`, porque un ciclo puede empezar el último día del mes anterior (`start_date: "2026-09-30"` → `name: "Octubre 2026"`).
           - Si `name` falta o viene vacío, se usa como respaldo el mes de `start_date`.
      b) `src/features/water/api/README.md`: agrega al final, tras `---`, la sección `## 9. Water Billing Cycles (Ciclos de Facturación de Agua)`, en español como §7/§8 y con la misma estructura de las demás:
         - bloque con `GET /headquarter/{headquarter_id}/water/billing-cycles/`
         - descripción: el ciclo `is_current: true` es el vigente (mes por defecto del tab Mensual y ciclo de `WaterBillingDetailTable`). La lista alimenta `WaterMonthlyBillingChart` y los selectores de `WaterBillingComparison`.
         - `**Usado por:** Consumo Tarifario Agua (/energia/water/dashboard/tarifario)`
         - `**Path params:**` con `headquarter_id`
         - `**Implementación:** fetchWaterBillingCycles()` en `src/features/water/api/water-billing-cycles.ts` (hook `useWaterBillingCycles`)
         - `**Response:** WaterBillingCyclesResponse (see src/features/water/types.ts)`, con el bloque TS de `WaterBillingCycleItem` (incluye `name: string`, `billing_type: string  // 'water'`) y `WaterBillingCyclesResponse` idénticos a `types.ts`
         - un bloque `json` con el ejemplo verbatim del usuario
         - un `> **Nota:**` con la misma regla de etiqueta (vía `getWaterCycleLabel()` en `src/features/water/lib/water-billing-format.ts`; respaldo por `start_date` si `name` viene vacío)
      c) `AGENTS.md`: sin cambios (ya verificado que no menciona etiquetas derivadas de `start_date`).
      Files: src/features/dashboard/api/README.md, src/features/water/api/README.md
      Verify: los bloques TS de ambos README coinciden campo por campo con `BillingCycleItem`/`WaterBillingCycleItem` en `types.ts`, y el markdown renderiza bien (encabezados y bloques cerrados). Los docs no afectan al build, pero `pnpm build` debe seguir pasando.

- [ ] 4. Verificación final completa y control de alcance.
      Files: (ninguno nuevo)
      Verify, cada comando por separado revisando su exit code:
      - `pnpm build`: limpio.
      - `pnpm lint`: 0 errores, 0 warnings.
      - `pnpm test --run`: todo en verde. Los únicos fallos aceptables son los preexistentes que anotaste en la medición base.
      - `git status --short`: muestra solo los 13 archivos de este plan:
        - 5 de código: dos `types.ts`, `billing-format.ts`, dos gráficas mensuales
        - 6 de tests
        - 2 README
      - No hubo cambios en `water-billing-format.ts`, heroes, desgloses, comparadores, `formatCycleRange`/`formatWaterCycleRange` ni `AGENTS.md`.

## Notas para el paso de commit/push

- Stagea solo los 13 archivos listados, por nombre. NO stagees `.agents/tasks/billing-cycle-name/*` (`plan.md`, `review.json`): `.agents/` no está en `.gitignore`.
- Mensaje sugerido: `feat(tarifario): usar name del backend como etiqueta del ciclo de facturación`
