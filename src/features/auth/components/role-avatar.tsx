import { Fragment, useId, useRef, type ComponentType } from 'react'
import type { Role } from '@/features/auth/hooks/use-role'
import { useGaze } from '@/features/auth/hooks/use-gaze'

/*
 * Mira y Kai dibujados en línea. En reposo son los SVG de diseño tal cual
 * (`public/images/avatars/`, lo revisa role-avatar.test.tsx): mismos colores,
 * forma y expresión. En línea pueden moverse:
 * - Miran al cursor (`useGaze`): las capas con `data-gaze` se corren hacia él
 *   hasta ese máximo, en unidades del viewBox (los ojos más que la cara).
 * - Al pasar el cursor por el botón que los contiene (`group`) hacen el gesto de
 *   su personaje (clases `mira-*` y `kai-*` de globals.css). Lo que solo se ve en
 *   ese gesto (la sonrisa y el borde de «buena noticia») va con `opacity="0"`.
 * Cada avatar lleva sus propios ids (`useId`): los archivos de diseño repiten
 * los mismos y, en línea, chocarían entre sí.
 */

interface AvatarProps {
  /** Mira al cursor y reacciona al hover. Perfil bloqueado: quieto. */
  live: boolean
  className?: string
}

function useAvatar(live: boolean) {
  const ref = useRef<SVGSVGElement>(null)
  useGaze(ref, live)
  const base = useId()
  return { ref, id: (name: string) => `${base}${name}` }
}

/** Mira en calma (Mira_en_calma.svg). Hover: parpadea, inclina la cabeza y sonríe con el aro verde. */
function MiraAvatar({ live, className }: AvatarProps) {
  const { ref, id } = useAvatar(live)
  return (
    <svg
      ref={ref}
      width={152}
      height={152}
      viewBox="0 0 200 200"
      aria-hidden="true"
      className={className}
      data-avatar="Mira_en_calma"
      data-live={live || undefined}
    >
      <defs>
        <linearGradient id={id('S')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d2f2ea" />
        </linearGradient>
        <linearGradient id={id('G')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#00c245" />
          <stop offset="1" stopColor="#00b7ca" />
        </linearGradient>
        <clipPath id={id('C')}>
          <circle cx="100" cy="100" r="76" />
        </clipPath>
      </defs>
      <circle
        className="mira-ring"
        cx="100"
        cy="100"
        r="92"
        fill="none"
        stroke="#00b7ca"
        strokeOpacity="0.35"
        strokeWidth="2"
      />
      <g className="mira-head avatar-part">
        <g clipPath={`url(#${id('C')})`}>
          <rect x="20" y="20" width="160" height="110" fill={`url(#${id('S')})`} />
          <rect x="20" y="120" width="160" height="60" fill={`url(#${id('G')})`} />
          <rect x="80" y="130" width="40" height="6" rx="3" fill="#ffffff" />
          <rect x="80" y="142" width="40" height="6" rx="3" fill="#ffffff" />
          <rect x="80" y="154" width="40" height="6" rx="3" fill="#ffffff" />
        </g>
        <g className="avatar-gaze" data-gaze="7">
          {[76, 124].map((cx) => (
            <g key={cx} className="mira-eye avatar-part">
              <ellipse cx={cx} cy="76" rx="7" ry="10" fill="#16191b" />
              <circle cx={cx} cy="72" r="2.2" fill="#ffffff" />
            </g>
          ))}
        </g>
        <g className="avatar-gaze" data-gaze="4">
          <path
            className="mira-mouth"
            d="M90 101 Q100 105 110 101"
            fill="none"
            stroke="#16191b"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* La sonrisa de su buena noticia (Mira_buena_noticia.svg) */}
          <path
            className="mira-smile avatar-part"
            d="M85 97 Q100 112 115 97"
            fill="none"
            stroke="#16191b"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0"
          />
        </g>
      </g>
    </svg>
  )
}

/** Mira mini del encabezado (Mira_mini.svg). Hover: parpadea e inclina la cabeza. */
function MiraMiniAvatar({ live, className }: AvatarProps) {
  const { ref, id } = useAvatar(live)
  return (
    <svg
      ref={ref}
      width={28}
      height={28}
      viewBox="24 24 152 152"
      aria-hidden="true"
      className={className}
      data-avatar="Mira_mini"
      data-live={live || undefined}
    >
      <defs>
        <linearGradient id={id('G')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#00c245" />
          <stop offset="1" stopColor="#00b7ca" />
        </linearGradient>
      </defs>
      <g className="mira-head avatar-part">
        <circle cx="100" cy="100" r="72" fill="#eaf8f4" stroke="#00b7ca" strokeWidth="6" />
        <path d="M30.9 122 A72 72 0 0 0 169.1 122 Z" fill={`url(#${id('G')})`} />
        <g className="avatar-gaze" data-gaze="9">
          {[72, 128].map((cx) => (
            <ellipse key={cx} className="mira-eye avatar-part" cx={cx} cy="80" rx="11" ry="15" fill="#16191b" />
          ))}
        </g>
      </g>
    </svg>
  )
}

/** Kai vigilando (Kai_vigilando.svg). Hover: abre los ojos, mira a un lado y al otro, y su borde se enciende en verde. */
function KaiAvatar({ live, className }: AvatarProps) {
  const { ref, id } = useAvatar(live)
  return (
    <svg
      ref={ref}
      width={152}
      height={152}
      viewBox="0 0 200 200"
      aria-hidden="true"
      className={className}
      data-avatar="Kai_vigilando"
      data-live={live || undefined}
    >
      <defs>
        <linearGradient id={id('n')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2023" />
          <stop offset="1" stopColor="#465055" />
        </linearGradient>
        <linearGradient id={id('g')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#00c245" />
          <stop offset="1" stopColor="#00b7ca" />
        </linearGradient>
        <clipPath id={id('c')}>
          <path d="M95.7 26.5Q100.0 24.0 104.3 26.5L161.5 59.5Q165.8 62.0 165.8 67.0L165.8 133.0Q165.8 138.0 161.5 140.5L104.3 173.5Q100.0 176.0 95.7 173.5L38.5 140.5Q34.2 138.0 34.2 133.0L34.2 67.0Q34.2 62.0 38.5 59.5Z" />
        </clipPath>
        {/* Las pupilas no se salen del blanco del ojo cuando miran a un lado */}
        {[77, 123].map((cx) => (
          <clipPath key={cx} id={id(`e${cx}`)}>
            <ellipse cx={cx} cy="80" rx="9.40" ry="10.20" />
          </clipPath>
        ))}
      </defs>
      {/* El borde de su buena noticia (Kai_buena_noticia.svg): se dibuja al hacer hover */}
      <path
        className="kai-border"
        d="M93.9 6.5Q100.0 3.0 106.1 6.5L177.9 48.0Q184.0 51.5 184.0 58.5L184.0 141.5Q184.0 148.5 177.9 152.0L106.1 193.5Q100.0 197.0 93.9 193.5L22.1 152.0Q16.0 148.5 16.0 141.5L16.0 58.5Q16.0 51.5 22.1 48.0Z"
        fill="none"
        stroke="#00c245"
        strokeWidth="5"
        pathLength={1}
        opacity="0"
      />
      <g transform="translate(100 100) scale(1.13) translate(-100 -100)">
        <g clipPath={`url(#${id('c')})`}>
          <rect x="5" y="5" width="190" height="112" fill={`url(#${id('n')})`} />
          <rect x="5" y="115" width="190" height="85" fill={`url(#${id('g')})`} />
        </g>
        <g className="avatar-gaze" data-gaze="3">
          {[77, 123].map((cx) => (
            <g key={cx} className="kai-eye avatar-part">
              <rect x={cx - 16} y="65" width="32" height="30" rx="4.5" fill="none" stroke="#ffffff" strokeWidth="2.4" />
              <ellipse cx={cx} cy="80" rx="9.40" ry="10.20" fill="#ffffff" />
              <g clipPath={`url(#${id(`e${cx}`)})`}>
                <g className="avatar-gaze" data-gaze="4">
                  <g className="kai-scan">
                    <ellipse cx={cx} cy="80" rx="6.30" ry="7.60" fill="#16191b" />
                    <circle cx={cx} cy="76.80" r="1.80" fill="#ffffff" />
                  </g>
                </g>
              </g>
            </g>
          ))}
          <path d="M93 78 Q100 74 107 78" fill="none" stroke="#ffffff" strokeWidth="2.4" />
          <path d="M91 104.5 H109" stroke="#ffffff" strokeWidth="3.6" />
        </g>
        <rect x="79" y="127" width="42" height="5.6" rx="1.2" fill="#ffffff" />
        <rect x="79" y="138" width="42" height="5.6" rx="1.2" fill="#ffffff" />
        <rect x="79" y="149" width="42" height="5.6" rx="1.2" fill="#ffffff" />
      </g>
    </svg>
  )
}

/** Kai mini del encabezado (Kai_mini.svg). Hover: mira a un lado y al otro. */
function KaiMiniAvatar({ live, className }: AvatarProps) {
  const { ref, id } = useAvatar(live)
  return (
    <svg
      ref={ref}
      width={28}
      height={28}
      viewBox="0 0 200 200"
      aria-hidden="true"
      className={className}
      data-avatar="Kai_mini"
      data-live={live || undefined}
    >
      <defs>
        <linearGradient id={id('n')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2023" />
          <stop offset="1" stopColor="#465055" />
        </linearGradient>
        <linearGradient id={id('g')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#00c245" />
          <stop offset="1" stopColor="#00b7ca" />
        </linearGradient>
        <clipPath id={id('c')}>
          <path d="M94.8 9.0Q100.0 6.0 105.2 9.0L176.2 50.0Q181.4 53.0 181.4 59.0L181.4 141.0Q181.4 147.0 176.2 150.0L105.2 191.0Q100.0 194.0 94.8 191.0L23.8 150.0Q18.6 147.0 18.6 141.0L18.6 59.0Q18.6 53.0 23.8 50.0Z" />
        </clipPath>
        {[68, 132].map((cx) => (
          <clipPath key={cx} id={id(`e${cx}`)}>
            <ellipse cx={cx} cy="79" rx="13.63" ry="14.79" />
          </clipPath>
        ))}
      </defs>
      <g clipPath={`url(#${id('c')})`}>
        <rect x="5" y="5" width="190" height="122" fill={`url(#${id('n')})`} />
        <rect x="5" y="124" width="190" height="75" fill={`url(#${id('g')})`} />
      </g>
      <g className="avatar-gaze" data-gaze="6">
        <g className="kai-scan">
          <rect x="44" y="58" width="48" height="42" rx="8" fill="none" stroke="#ffffff" strokeWidth="6" />
          <rect x="108" y="58" width="48" height="42" rx="8" fill="none" stroke="#ffffff" strokeWidth="6" />
          <path d="M92 76 H108" stroke="#ffffff" strokeWidth="6" />
          {[68, 132].map((cx) => (
            <Fragment key={cx}>
              <ellipse cx={cx} cy="79" rx="13.63" ry="14.79" fill="#ffffff" />
              <g clipPath={`url(#${id(`e${cx}`)})`}>
                <g className="avatar-gaze" data-gaze="5">
                  <ellipse cx={cx} cy="79" rx="9.13" ry="11.02" fill="#16191b" />
                </g>
              </g>
            </Fragment>
          ))}
        </g>
      </g>
    </svg>
  )
}

const AVATARS = {
  gerencia: { card: MiraAvatar, mini: MiraMiniAvatar },
  especialista: { card: KaiAvatar, mini: KaiMiniAvatar },
} satisfies Record<Role, Record<'card' | 'mini', ComponentType<AvatarProps>>>

/**
 * El avatar del perfil: Mira (gerencia) o Kai (especialista), de 152 px en la
 * tarjeta de la elección de perfil o mini (28 px) en el encabezado.
 */
export function RoleAvatar({ role, mini = false, ...props }: AvatarProps & { role: Role; mini?: boolean }) {
  const Avatar = AVATARS[role][mini ? 'mini' : 'card']
  return <Avatar {...props} />
}
