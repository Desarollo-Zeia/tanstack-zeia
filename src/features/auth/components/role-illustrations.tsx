import type { Role } from '@/features/auth/hooks/use-role'
import { cn } from '@/lib/utils'
import { RoleAvatar } from './role-avatar'

/*
 * Ilustración de cada tarjeta de perfil: el avatar (Mira o Kai) junto a una
 * miniatura de la pantalla a la que entra (Mira → Dashboard de gerencia, Kai →
 * Mapa de Red). Medidas y colores del HTML de referencia de diseño.
 *
 * El avatar es el SVG de diseño dibujado en línea (`role-avatar.tsx`): mira al
 * cursor y, con el hover de la tarjeta, hace el gesto de su personaje.
 */

const CYAN = '#00b7ca'
const PALE = '#cfe9ec'
const PREVIEW_LABEL = 'text-[10px] font-semibold leading-[normal] tracking-[1.2px] text-[#56616b]'

/** Gasto por mes; el sexto, el más alto, va resaltado. */
const MONTH_BARS = [24, 31, 28, 40, 35, 52, 37]

/** Miniatura del Dashboard de gerencia: el gasto total y el gasto por mes. */
function GastoTotalPreview() {
  return (
    <>
      <span className={PREVIEW_LABEL}>GASTO TOTAL</span>
      <span className="flex items-center gap-2">
        <span className="text-base font-semibold leading-[normal] text-[#3a444d]">S/</span>
        <span className="h-3.5 w-[90px] min-w-0 rounded bg-[#363b3e]" />
        <span className="h-2 w-7 shrink-0 rounded-[5px] bg-[#e4e8ea]" />
      </span>
      <span className="h-1.5 w-[70%] rounded-[3px]" style={{ background: CYAN }} />
      <span className="flex h-[52px] items-end gap-2">
        {MONTH_BARS.map((height, i) => (
          <span
            key={i}
            className="role-bar flex-1 rounded-t-[3px]"
            style={{ height, background: i === 5 ? CYAN : PALE, animationDelay: `${0.45 + i * 0.07}s` }}
          />
        ))}
      </span>
    </>
  )
}

const BOARD_CENTERS = [20, 90, 160]
const POINT_FILLS = [PALE, '#7fd9e2', CYAN]

/** Miniatura del Mapa de Red: sede → tableros → puntos. */
function MapaDeRedPreview() {
  return (
    <>
      <span className="flex items-center justify-between">
        <span className={PREVIEW_LABEL}>MAPA DE RED</span>
        <span className="h-2 w-2 rounded-full" style={{ background: CYAN }} />
      </span>
      <svg viewBox="0 0 180 78" className="block h-auto w-full" focusable="false">
        <rect x="70" y="2" width="40" height="16" rx="4" fill={CYAN} />
        <path d="M90 18 V28 M20 38 V28 H160 V38 M90 28 V38" fill="none" stroke={CYAN} strokeWidth="1.6" />
        {BOARD_CENTERS.map((x) => (
          <g key={x}>
            <rect x={x - 18} y="38" width="36" height="16" rx="4" fill="#ffffff" stroke={CYAN} strokeWidth="1.6" />
            <path d={`M${x} 54 V66`} stroke={CYAN} strokeWidth="1.2" />
            {POINT_FILLS.map((fill, i) => (
              <circle key={fill} cx={x + (i - 1) * 10} cy="70" r="4" fill={fill} />
            ))}
          </g>
        ))}
      </svg>
    </>
  )
}

/**
 * La ilustración del perfil (decorativa: el botón que la contiene ya dice qué perfil es).
 * En pantallas muy angostas (menos de 360 px) queda solo el avatar. `live`: el avatar
 * mira al cursor y reacciona al hover (perfil bloqueado: quieto).
 */
export function RoleIllustration({ role, live, className }: { role: Role; live: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('flex h-[200px] items-center justify-center gap-[18px] bg-white px-5', className)}
    >
      <RoleAvatar role={role} live={live} className="h-[152px] w-[152px] shrink-0" />
      <span className="hidden min-w-0 flex-[0_1_200px] flex-col gap-2.5 rounded-xl border border-[#e4e8ea] bg-white p-3.5 min-[360px]:flex">
        {role === 'gerencia' ? <GastoTotalPreview /> : <MapaDeRedPreview />}
      </span>
    </span>
  )
}
