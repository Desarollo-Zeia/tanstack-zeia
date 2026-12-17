# Verificación — `name` del backend como etiqueta del ciclo

## Estado: NO VERIFICADO (el shell no responde en este entorno)

No pude correr ningún comando, así que no hay resultados de build, lint ni tests. Todos estos intentos con `execute_pwsh` devolvieron `Exit Code: -1` sin salida:

| Comando | cwd | timeout | Resultado |
|---|---|---|---|
| `Get-ChildItem … .agents\tasks\billing-cycle-name` | (default) | default | -1, sin salida |
| `Test-Path …` / `Write-Output (Test-Path …)` | (default) | default | -1, sin salida |
| `echo hello` | repo | default | -1, sin salida |
| `Get-Location` | (default) | 30 s | -1, sin salida |
| `node --version` | repo | 60 s | -1, sin salida |
| `$PSVersionTable.PSVersion.ToString()` | (default) | 120 s | -1, sin salida |
| `cmd /c "echo hi"` | `C:\Users\desar` | 60 s | -1, sin salida |
| `Write-Output "ping"` | repo | 90 s | -1, sin salida |
| `Write-Output "ping2"` | (default) | 300 s | -1, sin salida |
| `pnpm --version` | repo | 120 s | -1, sin salida |
| `node --version *> …\tmp-shell-check.txt` (background) | repo | — | "Background process started", pero el archivo nunca se creó |
| `Set-Content … tmp-marker.txt` (background) | repo | — | "Background process started", pero el archivo nunca se creó |

El planner tuvo el mismo problema (ver la nota en `plan.md`). Tampoco pude medir el estado base de la suite ni correr `git status`. No quedaron archivos temporales: los dos de background nunca llegaron a existir.

## Pendiente de ejecutar (con un shell que funcione)

Gestor de paquetes: pnpm (`pnpm-lock.yaml` en la raíz). Scripts en `package.json`: `build` = `tsc -b && vite build`, `lint` = `eslint .`, `test` = `vitest`. En PowerShell, encadenar con `;`.

1. `pnpm build`: debe terminar sin errores de TS. Atención a "Property 'name' is missing".
2. `pnpm lint`: 0 errores, 0 warnings.
3. `pnpm test --run`: todo en verde. Si algo falla, revisar si es preexistente y ajeno a los archivos tocados.
4. Comprobación concreta de `getCycleLabel` (temporal, BORRAR al terminar): crear `src/features/dashboard/lib/tmp-cycle-label.test.ts` con

   ```ts
   import { it, expect } from 'vitest'
   import { getCycleLabel } from './billing-format'

   const cycle30 = { id: 30, energy_headquarter: 200, name: 'Octubre 2026', start_date: '2026-09-30', end_date: '2026-10-29', is_current: true, billing_type: 'water' }

   it('name primero, respaldo por start_date', () => {
     expect(getCycleLabel(cycle30)).toBe('Octubre 2026')
     expect(getCycleLabel({ ...cycle30, name: '' })).toBe('Septiembre 2026')
   })
   ```

   Correr `pnpm test --run src/features/dashboard/lib/tmp-cycle-label.test.ts` y después `Remove-Item src/features/dashboard/lib/tmp-cycle-label.test.ts`.
5. `git status --short`: deben aparecer solo los 13 archivos de abajo (más `.agents/tasks/billing-cycle-name/*`, que no se stagea).

## Qué se revisó sin shell (lectura de código / grep)

- Fixtures de ciclo: `grep energy_headquarter` y `grep billing_type:` en `src/**`. Solo hay objetos de ciclo en los 6 tests listados, y todos tienen `name` ahora. No hay objetos `BillingCycleItem`/`WaterBillingCycleItem` armados en código de producción.
- Etiquetas derivadas de `start_date`: grep de `start_date|month: 'long'|'short'|getShortLabel|getCycleLabel` en `src/features/{water,dashboard}`. Las únicas derivaciones de nombre o mes eran `getCycleLabel` y los dos `getShortLabel`, y las tres se cambiaron. Lo demás quedó igual:
  - rangos (`formatCycleRange`/`formatWaterCycleRange`)
  - orden por `start_date`
  - parámetros de `billing-calculate`
  - `daysInCycle`
  - las tablas `billing_cycle_start/end` (otro endpoint)
- Selectores, banner "Comparando…", "Desglose — …", hero (`getPrevLabel`, "Ahorraste frente a…", "Tu pico máximo") y títulos del tooltip ya pasan por `getCycleLabel`/`getWaterCycleLabel`, así que no se tocaron.
- Lint: `eslint.config.js` usa `tseslint.configs.recommended` (sin type-checking), así que `no-unnecessary-condition` no aplica a `typeof cycle.name === 'string'`. No hay imports ni variables sin usar: `getCycleLabel` sigue usándose en ambas gráficas.
- TS: `tsconfig.app.json` no tiene `noUncheckedIndexedAccess`, así que `split(' ')[0]` es `string`. `WaterBillingCycleItem` y `BillingCycleItem` siguen siendo estructuralmente idénticos (los dos con `name`).
- Ningún test existente espera "Sept". El test del botón "Jun" sigue válido ("Junio 2026" → "Jun").
- `AGENTS.md`: no dice en ningún lugar que la etiqueta salga de `start_date` (grep de `getCycleLabel|mes de|start_date|fecha de inicio`, sin coincidencias). Sin cambios.

## Archivos modificados (13)

- Código:
  - `src/features/water/types.ts`
  - `src/features/dashboard/types.ts`
  - `src/features/dashboard/lib/billing-format.ts`
  - `src/features/dashboard/components/monthly-billing-chart.tsx`
  - `src/features/water/components/water-monthly-billing-chart.tsx`
- Tests:
  - `src/features/dashboard/api/billing-cycles.test.ts`
  - `src/features/water/api/water-billing-cycles.test.ts`
  - `src/features/dashboard/components/billing-comparison.test.tsx`
  - `src/features/dashboard/components/billing-detail-table.test.tsx`
  - `src/features/dashboard/components/monthly-billing-view.test.tsx`
  - `src/features/water/components/water-monthly-billing-view.test.tsx`
- Docs:
  - `src/features/dashboard/api/README.md`
  - `src/features/water/api/README.md`
