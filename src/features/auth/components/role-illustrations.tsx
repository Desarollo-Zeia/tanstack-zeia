import { useId } from 'react'
import type { Role } from '@/features/auth/hooks/use-role'

/*
 * Ilustraciones de la elección de perfil: la persona de cada perfil delante de la
 * pantalla a la que entra (gerencia → Dashboard general, especialista → Mapa de Red).
 * Usan los colores de la marca: el celeste de la plataforma que pasa al verde menta
 * del logo, sobre los grises cálidos de las tarjetas.
 */

const CYAN = '#00B7CA'
const MINT = '#85E3C4'
const INK = '#1C1C1E'
const SLATE = '#4D5A63'
const MUTED = '#8E8E93'
const LINE = '#E8E8E3'

const LABEL_FONT = { fontFamily: 'Poppins, sans-serif', fontSize: 8.5, fontWeight: 600, letterSpacing: 1.4 } as const

/** Degradado de la marca (celeste → menta) y la sombra de la tarjeta, con ids únicos por instancia. */
function SceneDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-brand`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor={CYAN} />
        <stop offset="1" stopColor={MINT} />
      </linearGradient>
      <linearGradient id={`${id}-brand-v`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={CYAN} />
        <stop offset="1" stopColor={MINT} />
      </linearGradient>
      <radialGradient id={`${id}-halo`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor={MINT} stopOpacity="0.45" />
        <stop offset="0.6" stopColor={CYAN} stopOpacity="0.14" />
        <stop offset="1" stopColor={CYAN} stopOpacity="0" />
      </radialGradient>
      <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="160%">
        <feDropShadow dx="0" dy="8" stdDeviation="9" floodColor={INK} floodOpacity="0.08" />
      </filter>
    </defs>
  )
}

/** La pantalla de destino: una tarjeta blanca como las de la plataforma. */
function ScreenCard({ id, label }: { id: string; label: string }) {
  return (
    <>
      <rect x="196" y="30" width="218" height="152" rx="14" fill="#fff" stroke={LINE} filter={`url(#${id}-shadow)`} />
      <text x="214" y="55" fill={MUTED} {...LABEL_FONT}>
        {label}
      </text>
    </>
  )
}

const MONTH_BARS = [26, 34, 30, 44, 38, 56, 40]

/** Gerencia: una ejecutiva delante del Dashboard general (gasto total, luz y agua, meses). */
function GerenciaScene({ id }: { id: string }) {
  const brand = `url(#${id}-brand)`
  const brandV = `url(#${id}-brand-v)`
  return (
    <>
      <circle cx="118" cy="128" r="92" fill={`url(#${id}-halo)`} />
      <g className="transition-transform duration-700 ease-out group-hover:-translate-y-1.5">
        <ScreenCard id={id} label="GASTO TOTAL" />
        <text x="214" y="83" fill={SLATE} fontFamily="'JetBrains Mono', monospace" fontSize="15" fontWeight="700">
          S/
        </text>
        <rect x="237" y="70" width="96" height="14" rx="4" fill={INK} opacity="0.86" />
        <rect x="341" y="73" width="30" height="9" rx="4.5" fill={MINT} opacity="0.45" />
        <rect x="214" y="96" width="182" height="6" rx="3" fill="#EEF0EF" />
        <rect x="214" y="96" width="128" height="6" rx="3" fill={brand} />
        <line x1="214" y1="135" x2="396" y2="135" stroke="#C9CDCF" strokeWidth="1" strokeDasharray="3 3" />
        {MONTH_BARS.map((height, i) => (
          <rect
            key={i}
            className="role-bar"
            style={{ animationDelay: `${0.45 + i * 0.07}s` }}
            x={214 + i * 27}
            y={166 - height}
            width="17"
            height={height}
            rx="3.5"
            fill={brandV}
            opacity={i === 5 ? 1 : 0.32}
          />
        ))}
      </g>

      <g className="transition-transform duration-700 ease-out group-hover:-translate-y-1">
        {/* Pelo largo, detrás de la cabeza */}
        <path
          d="M91 99C88 69 101 55 119 55c19 0 32 14 29 44-2 18 2 31 9 41-16 8-29 5-38 3-9 2-22 5-38-3 7-10 12-23 10-41Z"
          fill="#3B2A25"
        />
        {/* Cuello, con el escote de la blusa */}
        <path d="M107 112h24v36l-12 14-12-14Z" fill="#C2865F" />
        {/* Blusa */}
        <path d="M92 156 119 206l27-50-14-10h-26Z" fill="#fff" />
        <path d="M107 146 119 162l12-16" fill="none" stroke="#E6E2DC" strokeWidth="1.5" />
        {/* Saco */}
        <path d="M36 224c2-38 24-60 56-68l27 52 27-52c32 8 54 30 56 68Z" fill="#2E3A44" />
        <path d="M92 156 103 149l13 34 3 25Z" fill="#3D4B57" />
        <path d="M146 156 135 149l-13 34-3 25Z" fill="#3D4B57" />
        <circle cx="104" cy="171" r="3.2" fill={brand} />
        {/* Cara */}
        <ellipse cx="119" cy="98" rx="25" ry="29" fill="#D9A27C" />
        <circle cx="105" cy="107" r="4.5" fill="#E9876C" opacity="0.3" />
        <circle cx="133" cy="107" r="4.5" fill="#E9876C" opacity="0.3" />
        <circle cx="110.5" cy="100" r="2.4" fill="#2A2A30" />
        <circle cx="127.5" cy="100" r="2.4" fill="#2A2A30" />
        <path d="M105 92.5q5-3 10-.6M123 91.9q5-2.4 10 .6" fill="none" stroke="#3B2A25" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M119 101q-2.6 5 .8 6.4" fill="none" stroke="#B77753" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M112.5 112.5q6.5 5 13 0" fill="none" stroke="#8A4A36" strokeWidth="2" strokeLinecap="round" />
        {/* Flequillo de lado */}
        <path d="M94 100c-3-25 9-39 26-39 18 0 29 13 27 36-5-13-14-21-27-21-3 11-13 19-26 24Z" fill="#3B2A25" />
      </g>
    </>
  )
}

const BOARD_X = [232, 305, 378]

/** Especialista: con casco, lentes y chaleco, delante del Mapa de Red (sede → tableros → puntos). */
function EspecialistaScene({ id }: { id: string }) {
  const brand = `url(#${id}-brand)`
  return (
    <>
      <circle cx="118" cy="128" r="92" fill={`url(#${id}-halo)`} />
      <g className="transition-transform duration-700 ease-out group-hover:-translate-y-1.5">
        <ScreenCard id={id} label="MAPA DE RED" />
        <circle cx="396" cy="52" r="3.2" fill={CYAN} />
        <circle cx="396" cy="52" r="3.2" fill={CYAN} className="building-ping" />
        {/* Sede → barra principal → tableros → puntos, como en el mapa */}
        <rect x="284" y="66" width="42" height="16" rx="5" fill={brand} />
        <path d="M305 82v14M232 96h146M232 96v10M305 96v10M378 96v10" stroke={CYAN} strokeOpacity="0.55" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M305 82v14M232 96h146M232 96v10M305 96v10M378 96v10" className="network-flow" stroke={CYAN} strokeWidth="2.5" fill="none" strokeLinecap="round" />
        {BOARD_X.map((x, i) => (
          <g key={x}>
            <rect x={x - 17} y="106" width="34" height="15" rx="4" fill="#fff" stroke={CYAN} strokeWidth="1.5" />
            <path d={`M${x} 121v11M${x - 12} 132h24M${x - 12} 132v4M${x + 12} 132v4`} stroke={CYAN} strokeOpacity="0.4" strokeWidth="1.5" fill="none" strokeLinecap="round" />
            {[-12, 0, 12].map((dx, j) => (
              <circle key={dx} cx={x + dx} cy="144" r="4.2" fill={brand} opacity={[1, 0.55, 0.3][(i + j) % 3]} />
            ))}
          </g>
        ))}
        <rect x="214" y="160" width="58" height="5" rx="2.5" fill="#EEF0EF" />
        <rect x="280" y="160" width="34" height="5" rx="2.5" fill="#EEF0EF" />
      </g>

      <g className="transition-transform duration-700 ease-out group-hover:-translate-y-1">
        {/* Orejas y cuello */}
        <ellipse cx="94" cy="100" rx="4.5" ry="6.5" fill="#E6B591" />
        <ellipse cx="144" cy="100" rx="4.5" ry="6.5" fill="#E6B591" />
        <path d="M107 118h24v28c0 7-24 7-24 0Z" fill="#CF9A75" />
        {/* Camisa de trabajo */}
        <path d="M36 224c2-38 24-60 56-68l27 14 27-14c32 8 54 30 56 68Z" fill="#41709F" />
        <path d="M103 146 119 170l-10 7-14-20ZM135 146l-16 24 10 7 14-20Z" fill="#335C86" />
        <path d="M119 170v54" stroke="#335C86" strokeWidth="2" />
        <circle cx="119" cy="186" r="1.8" fill="#E3EBF3" />
        <circle cx="119" cy="205" r="1.8" fill="#E3EBF3" />
        {/* Chaleco con cintas reflectivas */}
        <clipPath id={`${id}-vest`}>
          <path d="M36 224c2-36 22-58 52-66l18 11 5 55ZM202 224c-2-36-22-58-52-66l-18 11-5 55Z" />
        </clipPath>
        <path d="M36 224c2-36 22-58 52-66l18 11 5 55ZM202 224c-2-36-22-58-52-66l-18 11-5 55Z" fill="#59636B" />
        <g clipPath={`url(#${id}-vest)`}>
          <rect x="30" y="190" width="180" height="8" fill={brand} />
          <rect x="30" y="204" width="180" height="3" fill={brand} opacity="0.6" />
        </g>
        {/* Fotocheck */}
        <rect x="148" y="170" width="18" height="23" rx="3" fill="#fff" stroke="#D3D8DC" />
        <rect x="148" y="170" width="18" height="6" rx="3" fill={CYAN} />
        <rect x="152" y="181" width="10" height="2" rx="1" fill="#C9CED3" />
        <rect x="152" y="186" width="7" height="2" rx="1" fill="#C9CED3" />
        {/* Cara */}
        <ellipse cx="119" cy="98" rx="25" ry="29" fill="#E6B591" />
        <path d="M95 90c0-7 3-11 7-12l1 16c-3 0-6 1-8 4ZM143 90c0-7-3-11-7-12l-1 16c3 0 6 1 8 4Z" fill="#24232B" />
        <circle cx="105" cy="110" r="4.5" fill="#EE937A" opacity="0.3" />
        <circle cx="133" cy="110" r="4.5" fill="#EE937A" opacity="0.3" />
        <path d="M119 103q-2.6 4.6.8 6" fill="none" stroke="#C48660" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M112.5 113.5q6.5 5 13 0" fill="none" stroke="#9A5640" strokeWidth="2" strokeLinecap="round" />
        {/* Lentes de seguridad */}
        <rect x="98" y="92" width="42" height="13" rx="6.5" fill={CYAN} fillOpacity="0.16" stroke="#3E474F" strokeWidth="2" />
        <circle cx="110.5" cy="98.5" r="2.3" fill="#2A2A30" />
        <circle cx="127.5" cy="98.5" r="2.3" fill="#2A2A30" />
        <path d="M102 96h5" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.5" strokeLinecap="round" />
        {/* Casco */}
        <path d="M89 84c0-28 14-41 30-41s30 13 30 41Z" fill="#fff" stroke="#D5DADE" strokeWidth="1.5" />
        <path d="M119 43c16 0 30 13 30 41h-17c1-18-4-33-13-41Z" fill="#EDF0F2" />
        <path d="M113 45.5c3-1.5 9-1.5 12 0l1.5 38.5h-15Z" fill="#F5F7F8" stroke="#D5DADE" strokeWidth="1" />
        <rect x="83" y="81" width="72" height="9" rx="4.5" fill="#F7F8F9" stroke="#D0D5D9" strokeWidth="1.5" />
        <path d="M104 61l-5 8h4l-2 7 6-9h-4l2-6Z" fill={CYAN} />
      </g>
    </>
  )
}

/** La ilustración del perfil (decorativa: el botón que la contiene ya dice qué perfil es). */
export function RoleIllustration({ role, className }: { role: Role; className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 440 210" className={className} aria-hidden="true" focusable="false">
      <SceneDefs id={id} />
      {role === 'gerencia' ? <GerenciaScene id={id} /> : <EspecialistaScene id={id} />}
    </svg>
  )
}
