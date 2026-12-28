# AGENTS.md - Zeia Energy Dashboard

## Project Overview

SPA (Single Page Application) for energy monitoring and management built for ZEIA Technologies Peru.
- **Framework**: React 19 + TypeScript
- **Router**: TanStack Router (file-based routing)
- **State Management**: TanStack Query (server state)
- **Styling**: Tailwind CSS v3 + custom design system
- **UI Components**: Custom components (shadcn/ui-inspired but fully custom)
- **Architecture**: Feature-based folder structure

---

## Tech Stack & Dependencies

### Production
| Package | Version | Purpose |
|---------|---------|---------|
| `react` | ^19.2.4 | UI framework |
| `react-dom` | ^19.2.4 | DOM renderer |
| `@tanstack/react-router` | ^1.168.19 | File-based routing |
| `@tanstack/react-query` | ^5.99.0 | Server state management |
| `lucide-react` | ^1.16.0 | Icons |
| `class-variance-authority` | ^0.7.1 | Component variants |
| `clsx` | ^2.1.1 | Conditional classes |
| `tailwind-merge` | ^3.6.0 | Tailwind class merging |
| `three` | ^0.187.0 | 3D del Edificio 3D (solo en su archivo aparte, `building-3d-view`) |
| `@react-three/fiber` | ^9.8.2 | three.js con componentes de React 19 (v9: la que soporta React 19) |
| `@react-three/drei` | ^10.7.9 | `OrbitControls`, `Html` (rótulos) y `Line` (líneas de grosor fijo) del Edificio 3D |

### Development
| Package | Version | Purpose |
|---------|---------|---------|
| `vite` | ^8.0.4 | Build tool |
| `@vitejs/plugin-react` | ^6.0.1 | React plugin for Vite |
| `@tanstack/router-plugin` | ^1.167.21 | File-based route generation |
| `tailwindcss` | ^3.4.19 | CSS framework |
| `typescript` | ~6.0.2 | Type checking |
| `@types/three` | ^0.187.0 | Tipos de three.js |
| `postcss` | ^8.5.15 | CSS processing |
| `autoprefixer` | ^10.5.0 | CSS autoprefixing |
| `vitest` | ^4.1.7 | Test runner (unit/integration) |
| `@testing-library/react` | ^16.3.2 | Component testing utilities |
| `@testing-library/jest-dom` | ^6.9.1 | DOM matchers (toBeInTheDocument, etc.) |
| `@testing-library/user-event` | ^14.6.1 | Simulate user interactions |
| `jsdom` | ^29.1.1 | DOM environment for tests |

### NOT Using (intentionally excluded)
- ❌ `@tanstack/react-start` — This is a pure SPA, NOT SSR
- ❌ `babel-plugin-react-compiler` — Removed for simplicity
- ❌ `@rolldown/plugin-babel` — Removed for simplicity

---

## Available Skills

This project has access to the following skills in `.agents/skills/` (project-local):

### 1. `frontend-design`
**Location**: `.agents/skills/frontend-design/SKILL.md`

**Use when**: Building or styling ANY web UI component, page, or interface.

**Key principles**:
- Choose a BOLD aesthetic direction (never generic)
- Use distinctive typography (avoid Inter, Roboto, Arial)
- Commit to cohesive color themes with CSS variables
- Use animations and micro-interactions
- Create unexpected layouts (asymmetry, overlap, diagonal flow)
- Add atmospheric backgrounds (textures, gradients, noise)
- NEVER use generic "AI slop" aesthetics

### 2. `tanstack-router-best-practices`
**Location**: `.agents/skills/tanstack-router-best-practices/SKILL.md`

**Use when**: Working with routing, navigation, route guards, or file-based routes.

### 3. `tanstack-query-best-practices`
**Location**: `.agents/skills/tanstack-query-best-practices/SKILL.md`

**Use when**: Working with data fetching, caching, mutations, or server state.

### 4. `find-skills`
**Location**: `.agents/skills/find-skills/SKILL.md`

**Use when**: Need to discover or install additional skills.

---

## Critical Technical Decisions

### 1. SPA (Single Page Application)
This project is intentionally a **pure SPA**, NOT SSR.
- Build output: Static files in `dist/` (no server-side rendering)
- No `@tanstack/react-start` or server functions
- Can be served from any static CDN

### 2. File-Based Routing with TanStack Router
Routes are auto-generated from files in `src/routes/`.
- Route tree is auto-generated via `@tanstack/router-plugin/vite`
- **NEVER** manually edit `src/routeTree.gen.ts` — it is auto-generated
- To regenerate routes: `pnpx @tanstack/router-cli generate`
- `autoCodeSplitting` is on (`vite.config.ts`): each route's component is its own chunk, so a page only downloads its own code (before: one 1.3 MB file for every page). Anything else a route file exports (e.g. `LoginPage` for tests) stays in the main bundle — one more reason to keep rule #2 below.

### 3. Routing Structure
All energy-related routes use the `/energia/` prefix (matching the API response):

| Route | File | Purpose |
|-------|------|---------|
| `/` | `src/routes/index.tsx` | Landing page with module selection card |
| `/energia/login` | `src/routes/energia/login.tsx` | Authentication page |
| `/energia/roles` | `src/routes/energia/roles.tsx` | Elección de perfil tras el login: dos tarjetas, «Mira» (gerencia → Dashboard General) y «Kai» (especialista técnico → Mapa de Red), sobre la misma cuenta |
| `/energia/dashboard/panel` | `src/routes/energia/dashboard/panel.tsx` | Panel Dashboard |
| `/energia/dashboard/general` | `src/routes/energia/dashboard/general.tsx` | Dashboard General: las sedes, luz y agua por año (`consumption-yearly`). Pantalla de llegada tras el login y enlace fijo del sidebar para quien lo tiene (`hasGeneralDashboard`: agua, o luz con el Consumo Tarifario) |
| `/energia/dashboard/home` | `src/routes/energia/dashboard/home.tsx` | Análisis por Indicador |
| `/energia/dashboard/monitoreo` | `src/routes/energia/dashboard/monitoreo.tsx` | Monitoreo de Potencia |
| `/energia/dashboard/desbalance` | `src/routes/energia/dashboard/desbalance.tsx` | Desbalance de Carga |
| `/energia/dashboard/desbalance/alertas` | `src/routes/energia/dashboard/desbalance/alertas.tsx` | Alertas de Desbalance (subtipo `current_unbalance`) |
| `/energia/dashboard/tarifario` | `src/routes/energia/dashboard/tarifario.tsx` | Consumo Tarifario |
| `/energia/dashboard/comparador` | `src/routes/energia/dashboard/comparador.tsx` | Comparación por Día |
| `/energia/dashboard/alertas` | `src/routes/energia/dashboard/alertas.tsx` | Alertas |
| `/energia/dashboard/mapa` | `src/routes/energia/dashboard/mapa.tsx` | Mapa de Red: inicio de energía (topología sede → tableros → puntos con capas de consumo, potencia y desbalance; en las sedes con planos, el edificio). Llegada tras el login solo para quien no tiene el Dashboard General |
| `/energia/dashboard/edificio-3d` | `src/routes/energia/dashboard/edificio-3d.tsx` | Edificio 3D (beta): el edificio de las sedes con planos (piloto: Sanna San Borja; Oechsle Salaverry, sin planos, en esquema) con sus tableros con medidor y los alimentadores conocidos; se gira o se camina por un piso. Enlace fijo "Edificio 3D" en el sidebar de energía (`BUILDING_3D_URL`) solo para quien tiene una de esas sedes |
| `/energia/dashboard/asistente` | `src/routes/energia/dashboard/asistente.tsx` | Asistente IA: chat sobre los datos de la empresa contra `zeia-ia/api_cliente.py` (`VITE_CHAT_API_URL`, ver `src/features/asistente/api/README.md`). Enlace fijo "Asistente IA" en el sidebar de energía (`ASSISTANT_URL`) mientras el backend no envíe el módulo. Dictado por voz (`hooks/use-speech-recognition.ts`, Web Speech API en `es-PE`): botón de micrófono junto a Enviar solo si el navegador lo permite (Chrome/Edge; Safari a medias; en Firefox o en HTTP no aparece y el pie lo avisa). Lo dictado se agrega al final de lo escrito y queda en el input para revisarlo; con `VITE_ASSISTANT_DICTATION_AUTO_SEND=true` se envía solo con el primer resultado final. Se corta en 2000 caracteres y el micrófono se apaga al enviar, con «Nueva conversación», con el 401 y al salir de la página |

**Note**: The old routes `/login`, `/dashboard/*` have been REMOVED.

### 4. Layout Pattern
Each dashboard page wraps itself with `DashboardShell` (NOT using `__layout.tsx`):
```tsx
import { DashboardShell } from '@/features/dashboard/components/shell'

function MyPage() {
  return (
    <DashboardShell>
      {/* page content */}
    </DashboardShell>
  )
}
```

`DashboardShell` renders: Header + Sidebar + Main content area

- `src/routes/energia/dashboard/route.tsx` and `src/routes/energia/water/dashboard/route.tsx` are parent routes **without a component** (they render an `<Outlet />`): they only check the session in `beforeLoad` (see Authentication Flow). The shell stays in each page.
- The shell has a fixed height (`h-dvh`): `<main>` is the scroll container, so `sticky` elements inside a page work (the map's detail panel and compare bar rely on it).
- `showSidebar={false}` hides the sidebar for full-width screens. The Mapa de Red and the Dashboard General use it; both render `ModulesMenu` (`src/features/dashboard/components/modules-menu.tsx`), a "Módulos" dropdown with the same links as the sidebar (`SidebarNav`), so every module stays reachable.

### 5. Authentication Flow
```
User clicks "Acceder al Sistema" on /
  → navigates to /energia/login
  → enters email + password
  → POST to https://api.energy.zeia.com.pe/api/v1/accounts/request-token/
  → on success: saves { token, user } to localStorage (key: 'zeia-auth')
  → redirects to /energia/roles (RolePicker: two cards, «Mira» = gerencia and «Kai» = especialista)
    (if the login URL has ?redirect=, it goes back to that screen instead: see below)
  → choosing a role saves it to localStorage (key: 'zeia-role') and lands on:
    · Gerencia → /energia/dashboard/general if the user has it (hasGeneralDashboard);
      otherwise getDefaultLandingUrl
    · Especialista → /energia/dashboard/mapa if energy is enabled; otherwise getDefaultLandingUrl
    · getDefaultLandingUrl: Dashboard General if available; otherwise Mapa de Red if energy;
      otherwise the first module URL
  → DashboardShell renders with sidebar from user.energy_modules
```

**Enlaces directos sin sesión (p. ej. «Revisar alerta» del correo de alertas):** las pantallas de `/energia/dashboard/*` y `/energia/water/dashboard/*` cuelgan de un `route.tsx` cuyo `beforeLoad` (`requireEnergySession` en `src/features/auth/lib/session-redirect.ts`) revisa la sesión antes de dibujar la página o pedir datos. Sin sesión lleva a `/energia/login?redirect=<la dirección con sus filtros>`; al entrar, el login vuelve a esa dirección con `replace` («Atrás» no vuelve al formulario) y sin pasar por la elección de perfil (el perfil queda sin elegir hasta el próximo login). `getSafeRedirect` solo acepta pantallas de esas dos rutas: un `redirect` a otro sitio se descarta y el login sigue a `/energia/roles`. Solo se revisa que haya un token guardado; un token que el backend rechace (401) se maneja en cada página, como antes. Análisis por Indicador (igual que el Mapa de Red y el Edificio 3D) acepta los ids con o sin comillas (`sede="67"` o `sede=67`, `asParam` en `src/lib/search-params.ts`); el resto de módulos, solo entre comillas, que es como la app escribe sus direcciones.

**Perfiles de uso (roles):** no son cuentas aparte: es la misma cuenta de la empresa con dos perfiles (`Role = 'gerencia' | 'especialista'`, `src/features/auth/hooks/use-role.ts`, `lib/roles.ts`). En pantalla cada perfil se presenta con su avatar: **Mira** («Ve claro.», para la gerencia) y **Kai** («Nunca duerme.», para el especialista técnico); las claves guardadas (`'gerencia'`, `'especialista'`) no cambian. El perfil se elige en `/energia/roles` tras cada login (dos tarjetas, `src/features/auth/components/role-picker.tsx`: «Usar Mira» abre el Dashboard General, «Usar Kai» el Mapa de Red) y se puede cambiar en el header (`RoleSwitcher`, con el avatar mini de cada uno), que lleva al inicio del perfil elegido. Un perfil no disponible para la cuenta (Mira sin Dashboard General; Kai sin energía) aparece deshabilitado. El perfil también ordena el sidebar: especialista ve primero «Mapa de Red»; gerencia, «Dashboard general».

La elección de perfil va dentro del marco de la plataforma: `DashboardShell` sin sidebar ni selectores (`showRoleSwitcher={false}`: ahí el perfil se elige en la página), con el saludo por el nombre del usuario. Sigue la entrega de diseño «Mira y Kai» (medidas y colores de su HTML de referencia; en celular, una tarjeta debajo de la otra). Cada tarjeta, de fondo blanco, lleva el avatar de 152 px (`Mira_en_calma.svg`, `Kai_vigilando.svg`) junto a una miniatura de la pantalla a la que entra (`role-illustrations.tsx`; en pantallas de menos de 360 px queda solo el avatar). El header usa `Mira_mini.svg` y `Kai_mini.svg` a 28 px; el perfil activo va sobre blanco (sobre el celeste no se vería el borde de Mira). Los SVG de diseño están en `public/images/avatars/` y se dibujan en línea (`src/features/auth/components/role-avatar.tsx`, cada avatar con sus propios ids de `useId`, porque los archivos repiten los mismos): en reposo son esos SVG tal cual (no se cambian colores, forma ni expresión; `role-avatar.test.tsx` compara figura por figura con los archivos). En línea, los avatares miran al cursor (`hooks/use-gaze.ts`: una sola escucha de `pointermove` para todos; las capas con `data-gaze` se corren hasta ese máximo, en unidades del viewBox) y, con el hover o el foco del botón que los contiene (tarjeta o botón del encabezado, clase `group`), hacen el gesto de su personaje según la cartilla (clases `mira-*` y `kai-*` en `globals.css`): Mira parpadea, inclina la cabeza y sonríe con el aro verde (la sonrisa y el aro de `Mira_buena_noticia.svg`); Kai, que no sonríe, abre los ojos, mira a un lado y al otro, y se le dibuja el borde verde de `Kai_buena_noticia.svg`. En el mini del encabezado: Mira parpadea e inclina la cabeza; Kai mira a un lado y al otro. Con el dedo no siguen nada (no hay cursor) y con «reducir movimiento» del sistema no se mueven: solo aparecen la sonrisa y el borde. Perfil bloqueado: avatar quieto, en gris y al 55 %, con candado, y el texto en gris. «Mira» va como sujeto («Mira encontró…»), nunca como orden («Mira tu consumo»). Si ya había un perfil guardado (p. ej. al volver con «Atrás»), su tarjeta dice «Perfil actual».

Information goes from summary to detail, and every number has its picture with the same scope: Dashboard General (cost and consumption, for managers) → its links ("Ver dónde se consume" on the Luz card, "Ver en qué tableros se gastó" on the month detail) → Mapa de Red with the same sedes (all sedes → one sede → its building, panels and points, for specialists).

### 6. Dynamic Sidebar from API Response
The sidebar is **dynamic** based on the login API response (with one exception, below).
- `user.energy_modules` contains the navigation structure
- Each module has `name`, `url`, `icon` (base64 SVG), `is_active`, and `children[]`
- The sidebar renders these modules and their children automatically
- Icons are base64 SVG strings decoded and rendered with `dangerouslySetInnerHTML`
- Active state is determined by comparing `currentPath` with each link's `url`
- **Exception:** for the energy resource the sidebar prepends a static "Mapa de Red" link (`ENERGY_HOME_URL`) while the backend does not send `energia/dashboard/mapa` in `energy_modules`. If the backend adds it, the static link is not shown (no duplicates).
- **Exception:** energy users with a sede whose building is loaded (`findBuildingId`, via `useBuildingSedes` in `src/features/building-3d/hooks/`, the same `['headquarters']` query as the modules) get a static "Edificio 3D" link (`BUILDING_3D_URL`, `/energia/dashboard/edificio-3d`) after "Dashboard general" and "Mapa de Red" and before "Asistente IA". It is not shown with the water resource, without such a sede, or if the backend already sends that URL.
- **Exception:** users who have the Dashboard General (`hasGeneralDashboard` in `src/features/auth/lib/modules.ts`: water enabled, or energy with the Consumo Tarifario module, which the backend requires for the yearly energy amounts) get a static "Dashboard general" link (`GENERAL_DASHBOARD_URL`, `/energia/dashboard/general`) at the top of either sidebar, with one resource or both. It is not shown if the backend already sends that URL. Switching resource on that page does not navigate away (`ResourceSwitcher`).
- The link list lives in `SidebarNav` (exported from `sidebar.tsx`); the sidebar and the map's "Módulos" menu both render it.

### 7. Theme System
- **Light mode** is default
- **Dark mode** toggled via `useTheme()` hook (adds/removes `dark` class on `<html>`)
- CSS variables defined in `src/styles/globals.css`
- Tailwind config has custom colors mapped to CSS variables

---

## Project Architecture

```
src/
├── components/ui/              # Reusable UI primitives (Button, Card, Input, Label)
│   ├── button.tsx             # Executive-styled buttons with glow hover
│   ├── card.tsx               # Cards with shadow-soft, rounded-xl
│   ├── input.tsx              # Form inputs with focus ring
│   └── label.tsx              # Uppercase labels with tracking
├── features/
│   ├── consumption-yearly/      # Dashboard General: sedes, luz y agua por año (api/README.md documenta el endpoint)
│   │   ├── api/consumption-yearly.ts   # GET /{headquarter|enterprise}/{id}/{energy|water}/consumption-yearly/
│   │   ├── hooks/                # use-consumption-yearly (sede o empresa), use-yearly-sedes, use-service-choice («Luz | Agua» de cada tarjeta), use-month-network (sin uso en la página por ahora)
│   │   ├── lib/                  # yearly-data (cálculos), yearly-sedes (ubicación), yearly-search (URL), yearly-format, sede-breakdown (TOP de inmuebles, filas de la distribución), findings (hallazgos), month-network (ciclos de cada sede y vista del mapa), water-network (la red de agua con la forma del mapa)
│   │   ├── components/           # year-toolbar (título + filtros), general-filters (ubicación, inmuebles, año), general-hero (inmuebles, año y gasto total), year-kpis (cifras del año), month-bars (gráfica por mes), service-section (tarjeta con «Luz | Agua»), top-ranking (TOP), distribution-table (distribución del año), findings-table (hallazgos), year-loading, year-ui; month-network-breakdown y general-month-detail sin uso por ahora
│   │   ├── pages/                # general-dashboard
│   │   └── fixtures.ts           # respuestas de ejemplo para los tests
│   ├── building-3d/             # Edificio 3D (beta): pisos, tableros con medidor y alimentadores en 3D
│   │   ├── lib/                  # plan-geometry (path de los planos → muros, vacíos y losa), building-scene (pisos apilados, tableros, alimentadores, rutas), scene-view (estado de cada piso, ruta de lo elegido, encuadres, inicio del recorrido), scene-appearance (colores), walk-collision (choque con muros), building-sedes, webgl
│   │   ├── hooks/                # use-building-3d-filters (URL), use-building-sedes (también lo usa el sidebar), use-building-model (planos + escena), use-coarse-pointer
│   │   ├── components/           # building-3d-stage (carga diferida + vuelta al 2D), floor-rail, panel-search, unplaced-panels, building-3d-legend, building-3d-location (sección «Ubicación» del detalle)
│   │   │   └── three/            # SOLO aquí se importa three.js: building-3d-view (Canvas), scene-floors, scene-panels, scene-feeders, camera-rigs (órbita y recorrido), walk-overlay, walk-input
│   │   ├── pages/                # building-3d
│   │   └── fixtures.ts           # tableros de prueba con los nombres de los planos (solo tests)
│   ├── auth/
│   │   ├── types.ts           # AuthResponse, User, Company, EnergyModule, etc.
│   │   ├── api/
│   │   │   └── request-token.ts  # POST login mutation
│   │   └── hooks/
│   │       └── use-auth.ts    # localStorage auth state management
│   └── dashboard/
│       ├── types.ts           # Headquarter, ElectricalPanel, MeasurementPoint, Consumption types
│       ├── api/
│   │   │   ├── headquarters.ts   # GET /user/headquarters/
│   │   │   ├── consumption.ts    # GET /headquarter/{id}/electrical_panel/{id}/consumption-distribution/
│   │   │   └── measurement-points.ts  # GET /headquarter/{id}/measurement-points/
│   │   ├── hooks/
│   │   │   └── use-dashboard-filters.ts  # URL params ↔ state + auto-selection logic
│       ├── components/
│       │   ├── header.tsx     # Top bar with user, theme toggle, logout
│       │   ├── sidebar.tsx    # Dynamic navigation from energy_modules
│       │   ├── filters.tsx    # Sede + Panel + DateRange picker
│       │   └── shell.tsx      # Layout wrapper (Header + Sidebar + Main)
│       └── pages/             # (placeholder for future page components)
├── hooks/
│   └── use-theme.ts           # Dark/light mode toggle, persists to localStorage
├── lib/
│   ├── utils.ts               # cn() helper for conditional Tailwind classes
│   └── api-client.ts          # Base apiFetch with auth header from localStorage
├── routes/                    # TanStack file-based routes
│   ├── __root.tsx             # Root layout with QueryClientProvider
│   ├── index.tsx              # Landing page "Acceder al Sistema"
│   ├── profile.tsx            # (legacy, can be removed)
│   └── energia/
│       ├── login.tsx          # Login page with "Volver a módulos" button
│       └── dashboard/
│           ├── panel.tsx      # Panel Dashboard
│           ├── home.tsx       # Análisis por Indicador
│           ├── monitoreo.tsx  # Monitoreo de Potencia
│           ├── desbalance.tsx # Desbalance de Carga
│           ├── tarifario.tsx  # Consumo Tarifario
│           └── comparador.tsx # Comparación por Día
├── styles/
│   └── globals.css            # Tailwind directives, CSS variables, custom classes
├── main.tsx                   # Entry point, ReactDOM.createRoot
├── router.tsx                 # createRouter with routeTree
└── routeTree.gen.ts           # AUTO-GENERATED by TanStack Router
```

---

## Design System

### Aesthetic Direction: "Executive Energy"
Premium, clean, corporate-futuristic dashboard for industrial energy monitoring.
Mix of Swiss Grid (premium/confiable) + Grid Control (técnico sutil) + Electric Flow (animaciones mínimas).

### Typography
| Role | Font | Weights |
|------|------|---------|
| Body / Headers / UI | `Poppins` | 300, 400, 500, 600, 700 |
| Numbers / KPIs / Monospace | `JetBrains Mono` | 400, 500, 600, 700 |

Google Fonts loaded in `index.html`:
```html
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Poppins:wght@300;400;500;600;700&display=swap" rel="stylesheet">
```

### Colors (Zeia Energy Palette)

**Light Mode:**
| Token | Hex | Usage |
|-------|-----|-------|
| Background | `#FAFAF5` | Page background (warm white) |
| Card | `#FFFFFF` | Cards, panels |
| Text Primary | `#1C1C1E` | Main text (warm black) |
| Text Secondary | `#4D5A63` | Subtitles |
| Text Muted | `#8E8E93` | Labels, hints |
| Primary | `#00B7CA` | Buttons, active states |
| Primary Hover | `#009EAE` | Button hover |
| Primary Light | `#E6F9FB` | Highlights, badges |
| Border | `#E8E8E3` | Borders, dividers |
| Success | `#2EC4B6` | OK status, online |
| Warning | `#FF6B35` | Caution, alerts |
| Danger | `#E71D36` | Errors, critical |
| Info | `#00B7CA` | Information |

**Dark Mode:**
| Token | Hex | Usage |
|-------|-----|-------|
| Background | `#1C1C1E` | Page background |
| Card | `#2C2C2E` | Cards, panels |
| Text Primary | `#F5F5F0` | Main text |
| Text Secondary | `#A1A1AA` | Subtitles |
| Primary | `#5EDFFF` | Brighter cyan for dark |
| Border | `#3A3A3C` | Borders |

### Custom CSS Classes (globals.css)
| Class | Description |
|-------|-------------|
| `.card-executive` | White card, rounded-xl, soft shadow, hover elevation |
| `.input-executive` | Input with border, rounded-lg, focus ring |
| `.btn-executive` | Base button with rounded-lg |
| `.btn-executive-primary` | Primary button with glow hover |
| `.btn-executive-outline` | Outline primary button |
| `.label-executive` | 11px uppercase label with wide tracking |
| `.kpi-value` | 4xl monospace number for KPIs |
| `.section-title` | xl semibold title |

### Shadow Tokens (Tailwind)
| Token | Value |
|-------|-------|
| `shadow-soft` | `0 2px 8px rgba(0,0,0,0.04)` |
| `shadow-medium` | `0 4px 16px rgba(0,0,0,0.06)` |
| `shadow-glow` | `0 0 20px rgba(0,183,202,0.15)` |

### Border Radius
- Default: `0.75rem` (12px)
- Buttons: `0.5rem` (8px)
- Badges: `9999px` (full rounded)

---

## API Integration

### Authentication Endpoint
```
POST https://api.energy.zeia.com.pe/api/v1/accounts/request-token/
```
**Request body:**
```json
{
  "email": "string",
  "password": "string"
}
```

**Response:**
```typescript
interface AuthResponse {
  token: string
  user: {
    id: number
    email: string
    first_name: string
    last_name: string
    companies: Array<{ id: number; name: string; role: string }>
    is_user_energy_monitoring: boolean
    energy_modules: Array<{
      name: string
      url: string | null
      icon: string          // base64 SVG
      is_active: boolean
      children: Array<{
        name: string
        url: string | null
        icon: string        // base64 SVG
      }>
    }>
    is_user_quality_air_auto: boolean
    is_user_thermal_comfort: boolean
  }
}
```

### Auth Storage
- **Key**: `zeia-auth`
- **Format**: `{ token: string, user: User }`
- **Storage**: `localStorage`

## Data Fetching Standards

This project follows a strict pattern for data fetching, query state, loading UI, and URL-driven filters. **All dashboard modules must follow these standards.** The reference implementation is `src/routes/energia/dashboard/panel.tsx`. The Dashboard General (`src/features/consumption-yearly/`) follows the same rules; its page receives the URL search from the route file (`Route.useSearch()` / `Route.useNavigate()`) as props.

### 1. URL as Source of Truth for Filters

Dashboard filters (sede, panel, dates, etc.) are **shared across components** and must live in the URL, NOT in React state.

- Each route defines `validateSearch` to parse and type URL params.
- Both the filter bar and the page content read from `useSearch()`.
- Filter handlers call `navigate({ search: { ... } })` to update the URL.

```tsx
// Route file
export const Route = createFileRoute('/energia/dashboard/panel')({
  component: PanelPage,
  validateSearch: (search) => ({
    sede: typeof search.sede === 'string' ? search.sede : undefined,
    panel: typeof search.panel === 'string' ? search.panel : undefined,
    desde: typeof search.desde === 'string' ? search.desde : undefined,
    hasta: typeof search.hasta === 'string' ? search.hasta : undefined,
  }),
})

// Page component
const search = useSearch({ from: '/energia/dashboard/panel' })
const sedeId = typeof search.sede === 'string' ? Number(search.sede) : null
```

**Never do this:**
```tsx
// ❌ BAD: local useState diverges between components
const [sede, setSede] = useState(67)
```

### 2. Filter Hook Pattern

Each module that needs filters creates its own hook in `features/{module}/hooks/use-{module}-filters.ts`. It:

1. Reads filter values from `useSearch()`
2. Fetches reference data (e.g., headquarters) via `useQuery`
3. Auto-selects defaults on mount if URL params are missing
4. Exposes `isReady` (all required params present)
5. Provides typed handlers that navigate to update the URL
6. Persists/restores the last selection (sede/panel/tubería/punto) so filters survive navigation between modules (see below)

**Filter persistence (cross-module):** The sidebar links navigate to bare URLs (no search params), so when URL params are missing the auto-select fallback chain is: **URL value valid → persisted value valid → first active**. Two helpers from `src/lib/filter-persistence.ts` make this work:

- `getPersistedFilterId(resource, field, candidates)` — reads the last selection from localStorage (key `zeia-filter-selection`, namespaced by resource `'energy' | 'water'`) and returns it only if it exists in the loaded candidates (discards stale ids from other users/sessions).
- `usePersistFilterSelection(resource, { sede, panel, tuberia, punto })` — effect that saves the effective (validated) selection on every change.

Storage ids are per-user-session data; **never** restore a persisted id without validating it against the fetched list. The persistence store is best-effort (localStorage may throw in private mode). If the HQ list changes (different user), the auto-select effect re-validates as before.

**Note:** The auto-selection logic uses `useEffect` + `useRef` to avoid loops. This is the **only** valid exception to the "no setState in useEffect" rule (see Rule #1 in Codebase Rules).

### 3. API Functions

Place pure async functions in `features/{module}/api/*.ts`. They:

- Accept typed arguments (never read from URL or state directly)
- Build query strings and paths
- Delegate the actual fetch to `apiFetch<T>()` from `src/lib/api-client.ts`

```ts
export function fetchConsumptionDistribution(
  headquarterId: number,
  panelId: number,
  dateAfter: string,
  dateBefore: string
): Promise<ConsumptionDistributionResponse> {
  const params = new URLSearchParams({ date_after: dateAfter, date_before: dateBefore })
  return apiFetch<ConsumptionDistributionResponse>(
    `/headquarter/${headquarterId}/electrical_panel/${panelId}/consumption-distribution/?${params.toString()}`
  )
}
```

**Do NOT access `localStorage` directly in feature code.** `apiFetch` handles auth automatically.

### 4. TanStack Query Rules

- **Cache keys must include ALL variables** that affect the response.
- Use `enabled: isReady` to prevent firing requests with missing params.
- Never build `queryKey` or `queryFn` that depend on incomplete state.

```ts
const { data, isLoading } = useQuery({
  queryKey: ['consumption-distribution', sedeId, panelId, dateAfterStr, dateBeforeStr],
  queryFn: () => fetchConsumptionDistribution(sedeId!, panelId!, dateAfterStr, dateBeforeStr),
  enabled: isReady,
})
```

### 5. Loading States & Empty States

Every module must handle three UI states explicitly:

| State | Pattern |
|-------|---------|
| **Loading filters** | Skeleton pulse in filter controls (see `filters.tsx`) |
| **Loading data** | Centered spinner with "Cargando datos..." in the content area |
| **Empty / no selection** | Centered message with icon guiding the user to select filters |
| **Error** | Inline message or toast (do not crash the page) |

KPI cards must show skeleton placeholders while their data is loading:

```tsx
{kpi.isLoading ? (
  <div className="space-y-2">
    <div className="h-8 w-3/4 bg-muted rounded animate-pulse" />
    <div className="h-4 w-1/2 bg-muted rounded animate-pulse" />
  </div>
) : (
  <div className="text-2xl font-bold text-text-primary">{kpi.value}</div>
)}
```

### 6. Extending Filters

The standard supports additional filters beyond sede/panel/dates:

- Add them to `validateSearch` in the route file.
- Add them to the hook's return type and handlers.
- Include them in the `queryKey` array.

> **For specific endpoint details** (URLs, query params, response types), see the `README.md` inside each feature's `api/` folder:
> - `src/features/dashboard/api/README.md`
> - `src/features/auth/api/README.md`
> - `src/features/consumption-yearly/api/README.md`

---

## Protocolo de Comunicación: @Z-MOD / @Z-SEC

Use these keywords to request new dashboard work. After you send the keyword, I will ask the follow-up questions needed to proceed.

### @Z-MOD — Nuevo Módulo Completo

Use when you want a **new full page** with all its sections.

**What happens next:** I will ask for:
1. **Route path** — Where in `/energia/dashboard/...`
2. **Global filters** — Which of the standard filters apply (sede, panel, dates, others)
3. **Page layout** — High-level structure (KPIs row, main chart, side table, etc.)
4. **Sections** — One by one:
   - Position on the page
   - Endpoint (reference the `README.md` in the feature's `api/` folder or provide a new one)
   - What data to render and how
5. **Loading & empty states** — Any custom behavior beyond the standard

### @Z-SEC — Agregar Sección a Módulo Existente

Use when you want to **add a new section** to a page that already exists.

**What happens next:** I will ask for:
1. **Target module** — Which existing route
2. **Position** — Where on the page (above, below, left, right of existing sections)
3. **Endpoint** — Same as above
4. **Data & UI** — What to render
5. **Filters interaction** — Does this section use the same filters or need new ones?

### @Z-LIST — Listar Secciones de un Módulo

Use when you want to know **what sections a module currently has**.

**What happens next:** I will ask for:
1. **Target module** — Which route (e.g., `/energia/dashboard/panel`)

Then I will reply with the list of sections registered for that module.

---

## Dashboard Module Sections Registry

| Module | Route | Sections |
|--------|-------|----------|
| Panel Dashboard | `/energia/dashboard/panel` | Tabs `?vista=` (Todos los tableros = default \| Por tablero). Todos los tableros: `AllPanelsHero` (total kWh sumado + promedio/día + top + conteo, sin metadata), `AllPanelsChart` (barras por tablero, pico en rojo), `AllPanelsDetail` (puntos del tablero con kWh y %) — fan-out de `consumption-distribution` por cada panel activo. Por tablero: Filter Bar, KPI Row, Split View (Chart Section + Data List), Data Table |
| Dashboard General | `/energia/dashboard/general` | La vista de **inmuebles** (sedes; el Panel Dashboard, en cambio, es el detalle de tableros y puntos de monitoreo de una sede), con el diseño «Panel Dashboard General» (término de la página: «inmuebles»). Resumen anual de luz y agua **solo con `consumption-yearly`** (las dos listas de sedes se unen por id): no pide `billing-calculate` ni `consumption-distribution`. Es la pantalla de llegada tras el login (`getDefaultLandingUrl`) para quien lo tiene (`hasGeneralDashboard`: agua, o luz con el Consumo Tarifario; sin ese módulo el backend responde 403 a los montos de luz); con un solo servicio muestra solo ese, sin selectores «Luz | Agua», y los textos no nombran al otro. Sin sidebar (`DashboardShell showSidebar={false}`, menú «Módulos» con `ModulesMenu`). URL: `ubicacion` (departamento o `sin`), `sede`, `anio`, `ver=consumo` (por defecto en S/), `mes` (mes elegido en la gráfica; sin valor, el año completo); `red` se sigue aceptando pero no cuenta. Tipo de calendario: para la cuenta de Oechsle (empresa `oechsle` o `tiendas peruanas`, `canUseTorontoCalendar` en `lib/calendar-access.ts`) aparece `CalendarTypeSwitch` («Tipo de calendario»: Año Perú = ene–dic; Año Toronto = ciclo fiscal nov–oct) bajo las cifras del año y el parámetro de URL es `calendario=toronto`; los demás usuarios siempre ven el año calendario. En Año Toronto los pedidos llevan `year_type=fiscal`, el año se rotula por su cierre («2025/26»), los meses van nov–oct en barras y distribución, y el año fiscal anterior es `year - 1` (comparaciones, gráfica «al año» y TOP de variación). `lib/year-compare.ts` tiene `resolveCalendar`, `monthOrder`, `calendarYearOf`, `yearLabel`, `describeCalendarGap`. URL de la comparación entre años: `anios` (años de la gráfica, `2026,2025,2024`, máx. 6; sin valor, el año que se ve y los dos anteriores) y `medida` (`monto` \| `unitario`; sin valor, consumo). De arriba hacia abajo: **Barra** (`YearToolbar`): «Módulos» + título; junto al título, la **última actualización de los datos** (`LastUpdated`: «Última actualización hace 7 h · 23 dic 2026, 05:30», de `totals_calculated_at` del último mes calculado, con el tiempo relativo refrescándose cada 30 s; la consulta se relee cada 10 min) y, a la derecha, los **filtros** (`GeneralFilters`, con `ZeiaSelect` y el rótulo arriba como en los demás módulos): **Ubicación** (Todas o un departamento; cambiarla suelta el inmueble), **Inmuebles** (Todos los inmuebles o uno de la ubicación) y **Año** (siempre visible). Con un solo inmueble no hay filtros de ubicación ni de inmueble. **Cabecera** (`GeneralHero`, una tarjeta que se lee como una frase, sin controles): a la izquierda, en grande, los **inmuebles** («Todos los inmuebles», la ubicación o el inmueble con su departamento) y el **año**, solo el número (sin la lista de sedes, sin «N de 12 meses facturados» ni el aviso del ciclo abierto); una flecha apunta al total. A la derecha, **Gasto total** con la frase «Lo que gastó Salaverry en 2026» y la cifra, sin rótulo de meses al lado: luz + agua en la moneda principal; los montos en otra moneda van aparte con los suyos («+ S/1,764 (mar–oct) en otra moneda: no se suma al total», `otherCurrencyAmounts`); «≈ por mes» **solo con 3 meses cerrados o más** (`MIN_MONTHS_FOR_AVERAGE`); variación vs los mismos meses del año anterior; con dos servicios, una barra partida con el % del gasto de cada uno. **Cifras del año** (`YearKpis`, tarjetas chicas como en el diseño): consumo total de luz y de agua, monto total de luz y de agua (cada una con su variación vs los mismos meses del año anterior; las cifras van sin rótulo de meses al lado) y **número de inmuebles**; el consumo de luz lleva «Ver dónde se consume» al Mapa de Red con las mismas sedes y `periodo=mes` (el enlace no cambia al elegir un mes). Debajo, dos columnas (en pantallas angostas, una sola en este orden): a la izquierda **Evolución del gasto / del consumo en luz y agua** y la **distribución**, a la derecha el **TOP** y los **hallazgos**. **Evolución** (`MonthBars`): **cada servicio en su gráfica y con su escala, en S/ y en consumo** (ya no apilados), con el selector «S/ | Consumo» (`ver`); cada barra con su valor, % del año y variación vs el mismo mes del año anterior (no en el mes en curso), marca punteada del año anterior, rayas = puede cambiar, «Más alto»; al pasar el mouse, la otra cifra del mes («Febrero 2026: Luz: S/1,050 (1,400 kWh)»); con 3+ meses cerrados, **línea punteada del promedio** (su valor arriba a la derecha de cada gráfica) y las barras bajo el promedio más claras; un mes con ciclo pero sin monto en la moneda principal lleva «en S/» (no es hueco) y una nota en el pie; tramos de 3+ meses sin ciclo rotulados. Clic en un mes = `mes`, otro clic lo suelta. **El ciclo en curso no entra en variaciones ni promedios** (`closedMonths`), pero sí en los totales. Las tarjetas de la derecha y la distribución tienen **su propio selector «Luz | Agua»** (`ServiceSection` + `useServiceChoice`: estado de la tarjeta, no va en la URL; mientras no se elija, sigue al recurso del header). **TOP** (`TopRanking`): con varios inmuebles, «TOP 5 · Inmuebles con mayor gasto (o consumo) · <año o mes>» (`topSedes` con los `periods[]` de la respuesta de empresa: ordena por `ver`, cada barra con su monto y su consumo y la variación vs el año anterior sin el ciclo en curso; la diferencia en una frase con `describeSedeGap`: «A es el 55% del total · gastó 1.2× lo de B»; «Ver los N inmuebles»; clic = `sede` sin perder `mes`); con un inmueble, «TOP 5 · Meses con mayor gasto» (su % del año y «Noviembre es el 69% del año»; con montos en otra moneda, «del total en $»; clic = `mes`). **Distribución de consumo en el año** (`DistributionTable`, `cycleRows` de enero a diciembre): mes, consumo, monto (todas sus monedas; con un inmueble, la tarifa unitaria debajo), periodo del ciclo y % vs el mismo mes del año anterior (según `ver`; el ciclo en curso no se compara y lleva «en curso»); clic en una fila = `mes`; al pie, «Actualizado» y que cada mes suma los ciclos que terminan en él. **Hallazgos detectados** (`FindingsTable`, `detectFindings` en `lib/findings.ts`, solo con meses cerrados): Sede / Inmueble, Servicio y Concepto; la tarjeta lleva la etiqueta «En desarrollo» (se automatizarán con IA). Con varios inmuebles: el de mayor consumo (y su % del total), la mayor alza de un mes al siguiente en S/ («Marzo facturó S/8,300 más que febrero (+57.2%)», solo meses seguidos; enero contra diciembre del año anterior), la mayor alza y la mayor baja vs los mismos meses del año anterior y el de consumo más estable (6+ meses cerrados); con uno: su mes más alto, su mayor alza y su mayor baja de un mes al siguiente y la comparación con el año anterior. Los cambios menores al 3% no son hallazgos. Clic = ese inmueble (o, con uno, ese mes). **Comparación entre años** (`YearCompareChart` + `YearMultiSelect`, `lib/year-compare.ts`; columna izquierda, bajo la evolución): «Consumo de luz/agua al año en kWh/m³», una línea por año (Chart.js) sobre los 12 meses del calendario, con selector «Luz \| Agua», medida «m³ \| S/ \| S/ por m³» (S/ por m³ = monto del mes ÷ consumo del mes, no la tarifa del backend; solo con un inmueble, con varios no se ofrece y `medida=unitario` cae en consumo; su tooltip muestra solo ese precio) y años con casillas; tooltip «Año 2026: 50,000 m³ = S/10,000», punto hueco = ciclo en curso. **TOP 10 · Mayor variación entre 2025/2026** (`sedeVariations`; columna derecha, bajo el TOP; solo con varios inmuebles): diferencia de consumo de cada inmueble vs el año anterior, en el mes elegido (`mes`, también desde su selector «Año completo \| mes») o en los meses con dato en los dos años, sin el ciclo en curso; ordena por la diferencia en valor absoluto (subidas y bajadas), con la diferencia en S/ y el %; clic = `sede`. El Mapa de Red de esta página (`MonthNetworkBreakdown`, `use-month-network`, `lib/month-network.ts`, `lib/water-network.ts`) se quitó por ahora porque tardaba demasiado (un `billing-calculate` por sede y ciclo); el código sigue en el repo. Una sede → `/headquarter/{id}/{energy|water}/consumption-yearly/`; varias → `enterprise_id` leído del pedido de una sede + `/enterprise/{id}/{energy|water}/consumption-yearly/?headquarter_ids=` |
| Análisis por Indicador | `/energia/dashboard/home` | Filter Bar, Split View (Readings Table + Readings Graph) |
| Monitoreo de Potencia | `/energia/dashboard/monitoreo` | (pending) |
| Desbalance de Carga | `/energia/dashboard/desbalance` | Filter Bar (Sede, Panel, Punto, Fechas), Top 3 Cards (Mayor desbalance del día), Corriente/Voltaje Toggle + `UnbalancedCountersGraph`, "Ver alertas" button |
| Alertas de Desbalance | `/energia/dashboard/desbalance/alertas` | Filter Bar (Sede, Panel, Punto, Fechas), Tabla histórica filtrada a subtipo `current_unbalance` con selector de Fase A/B/C |
| Consumo Tarifario | `/energia/dashboard/tarifario` | Filter Bar (solo sede), Tabs `?tab=` (Mensual = default \| Comparador). Tab Mensual: `MonthlyBillingHero` (total gigante + delta vs mes anterior + costo/día + ranking + pico, sin metadata de sede), `MonthlyBillingChart` (barras por ciclo, pico en rojo), `MonthlyBillingDetail` (solo ciclo + cargos con importes grandes). Tab Comparador: Billing Comparison (Split View: Costo total + Distribución de cargos + lista de cargos; selectores de período alimentados por `billing-cycles`, datos por ciclo vía `billing-calculate`), Billing Cycle Table, Billing Detail Table (ciclo `is_current` de `billing-cycles` + `billing-calculate`) |
| Comparación por Día | `/energia/dashboard/comparador` | (pending) |
| Alertas | `/energia/dashboard/alertas` | Filter Bar, Summary Card (panel name + today_count), Alerts Table (indicador, sub indicador, origen, fecha, hora, límite, valor) |
| Mapa de Red (inicio de energía) | `/energia/dashboard/mapa` | Inicio de energía al cambiar a Energía (`getResourceHomeUrl`) y pantalla de llegada tras el login solo para quien no tiene el Dashboard General (`getDefaultLandingUrl`); enlace fijo "Mapa de Red" en el sidebar mientras no venga en `energy_modules`. Sin sidebar (`DashboardShell showSidebar={false}`): una sola barra compacta arriba y sin rellenos de color (`ToolbarSegmented` en `network-map-ui.tsx`, opción elegida en blanco sobre fondo gris) con el menú «Módulos» (`ModulesMenu`), el título, la sede (solo si hay más de una), el período, las capas y «Comparar puntos»; el rango de fechas, la leyenda y la indicación van al pie del lienzo, pequeños y en gris, para que lo que resalte sea el mapa; el detalle (`NetworkMapInspector`) solo aparece al elegir algo en el mapa: sin selección el mapa usa todo el ancho; desde 1160 px el detalle se abre en una columna al lado (sticky) y en pantallas más angostas como panel fijo a la derecha; se cierra con la X, con Esc o con un clic en el fondo del mapa. Todo el estado en la URL: `sede` (id, o `todas` = `ALL_SEDES_PARAM`), `periodo` (Hoy = default \| `7d` \| `mes` \| `ciclo` = ciclo de facturación vigente de `billing-cycles` \| `custom` + `desde`/`hasta`), `capa` (Consumo = default \| `costo`; Potencia y Desbalance no se ofrecen por ahora ni se aceptan en la URL: `NETWORK_LAYER_OPTIONS`, su código sigue en `lib/network-layers.ts`), `tablero` + `punto` (selección; `punto=otras` = otras cargas), `info=sede` (detalle de la sede abierto; sin `tablero` ni `info` no hay nada elegido) y `comparar` (ids, máx. 6). Sin selects: sede en botones (selector si hay más de 6), tablero/punto = clic en el mapa. Secciones: Barra (sede + período + capas + comparar), Diagrama (`NetworkMapDiagram`: de arriba hacia abajo, sede → barra principal → una columna por tablero con sus puntos debajo; geometría en `lib/network-map-layout.ts`, columnas en % del ancho y desplazamiento horizontal si no caben a 208 px cada una; cada capa recalcula cifra, color y grosor vía `buildLayerView` en `lib/network-layers.ts`; botón «Comparar puntos» = modo comparar: un clic en un punto lo agrega o lo quita, casilla y borde con el color del punto, sin atenuar tableros; el modo también se activa si la URL trae `comparar`) + `NetworkCompareTray` (visible durante todo el modo, con la instrucción y «Salir»), Inspector (`NetworkMapInspector`: en sede, tablero y punto, costo de energía bajo los kWh (`EnergyCostLine`) y ficha «Conexión» (`ConnectionInsight` en `network-map-connection.tsx`: de dónde le llega la energía y a dónde va, con la cobertura medido/sin medición del tablero o la sede); sede = consumo, potencia [pico, % contratada, tiempo sobre ella, hora punta 18–23, punto que más aportaba], top 3 de desbalance, ranking; tablero = lo mismo acotado; punto = botones «Comparar días» y «Comparar con otros puntos» arriba, "Ahora" [última lectura de P/V/I vs umbrales, se refresca cada minuto], hoy vs mismo día de las 4 semanas anteriores [`graph-especific` de esos 5 días sueltos, `usePointDayProfiles`] o consumo por día, potencia vs su límite, desbalance [conteos, fases R/S/T del último evento, tira por día], alertas de hoy [5 categorías; se piden solo cuando la sección se ve (`useInView`)], medidor y foto). Detalle a pedido en paneles laterales (`NetworkDrawer`): Lecturas (`ReadingsGraph` + `ReadingsTable`), Curva de potencia (demanda de la sede vs contratada + franja de hora punta), Eventos de desbalance (`UnbalancedCountersGraph` + `ImbalancedEventsTable`), Comparar días (presets + calendario de 5 semanas coloreado por kWh, un pedido por día que se va llenando, hasta 8 días) y Comparar puntos (tabla + curvas). Datos de sede: `consumption-distribution` por tablero, `/measurement-points/`, `powers/graph` (por minuto si es 1 día, por hora hasta 62 días), `most-three-unbalanced`, `billing-cycles`, `billing-calculate` (cargos de energía activa → precio medio del kWh: capa Costo = kWh × precio, la sede muestra los cargos tal cual; ver `lib/network-cost.ts`); umbrales por punto vía `devices/measurement-points/list`. **Carga** (`lib/network-data.ts`): al abrir el mapa solo se piden el consumo de los tableros y `/measurement-points/`; potencia, desbalance y `billing-calculate` esperan a que algo en pantalla los use (su capa, el detalle o un panel lateral; en todas las sedes, la capa Costo o «Comparar sedes»). consumo, potencia y cargos se piden por partes (días anteriores, ayer/anteayer y hoy); las dos primeras se guardan en el navegador (`src/lib/persistent-cache.ts`, IndexedDB, 7 días / 2 h; se borra en `clearSessionCache`) y al día siguiente solo se agrega el día que falta (`composedRangeFetch`). Verificado con la API: la suma de los días de `consumption-distribution` es igual al rango completo. Todos los pedidos del mapa pasan por `lib/map-request-queue.ts`: máx. 4 a la vez por prioridad (diagrama > detalle > lo que espera) y un carril aparte de 2 para las alertas por fase (~40 s en el servidor). **Todas las sedes** (de lo más general a lo más detallado; `lib/network-company.ts`, `hooks/use-company-network.ts`): con más de una sede activa es la entrada del mapa (sin `sede` en la URL o con `sede=todas`; una sede válida en la URL manda) y la primera opción del selector de sede, igual que en el Dashboard General. Mismo `NetworkMapDiagram` un nivel más arriba (`labels={COMPANY_DIAGRAM_LABELS}`, `lib/network-diagram-labels.ts`): la empresa arriba, una columna por sede y sus tableros debajo; capas Consumo (kWh, % del total y % de la sede) y Costo (cada sede, sus cargos de `billing-calculate`; cada tablero, sus kWh × el precio medio de su sede; monedas sin sumar). Mismas query keys que el mapa de cada sede (`consumption-distribution`, `network-energy-charges`): al entrar a una sede ya está cargada. Sin detalle a la derecha: clic en una sede = `openSede` (paso en el historial), en un tablero = esa sede con el tablero elegido (en el edificio si la sede tiene planos), en la empresa = «Comparar sedes». «Ciclo actual» se desactiva (cada sede tiene su ciclo). **Comparar sedes** (botón en la barra con más de una sede activa; desde una sede sube a todas): panel lateral `NetworkSedeComparePanel` (`components/network-sede-compare.tsx`) con la conclusión («X consumió 7.4× lo de Y»), una barra por sede partida en sus tableros, la tabla (consumo, % del total, por día, energía en S/, tableros) y los 5 tableros que más consumen entre todas; cada fila lleva a su sede o tablero. **Vista Edificio** (piloto para Sanna San Borja y Oechsle Salaverry, `findBuildingId` en `lib/building-layout.ts`; los datos de cada edificio en `data/buildings/<edificio>/layout.json`, ver su README): **en las sedes con planos el mapa es el edificio, en una sola vista**: no hay selector «Red · Edificio» ni otra red aparte (`?vista=` ya no cuenta). Capas, «Comparar puntos» y su bandeja funcionan igual que en la red; el detalle de la sede se abre con un clic en la tarjeta del piso, arriba de sus tableros (no hay botón «Resumen de la sede»). `NetworkBuildingView` (`components/network-building.tsx`) muestra el edificio con sus **tableros con medidor** y nada más, sin planos de planta: los tableros sin medidor no se dibujan ni se listan (si el circuito que los alimenta se mide, ya son puntos de monitoreo del tablero que los alimenta). A la izquierda, el **gemelo del edificio** (`BuildingTwin` en `components/network-building-twin.tsx` + `network-building-twin.css`; geometría en `lib/building-twin.ts` sobre `lib/iso-kit.ts`, proyección isométrica adaptada de zeia-copilot-hackcis-2026, licencia MIT, con el aviso en el archivo): los pisos apilados en isométrico en una tarjeta blanca con la paleta de la web (sólidos blancos con caras en grises cálidos, aristas en el gris del texto secundario y la energía en el celeste de la marca; de la azotea al semisótano, este rayado bajo el terreno), cada losa más celeste cuanto más consume (opacidad del celeste de la marca, `heatAlpha`; sin naranja ni rojo, que en la web son advertencia y pico), sus tableros con medidor como gabinetes contra la pared del fondo (hasta 7, el resto como «+N») y el montante en la esquina que baja a la acometida, con pulsos de energía (sin ellos si el sistema pide menos movimiento, `useReducedMotion`). Rótulo de cada piso a la izquierda (nombre, kWh y % de la sede, o «sin medidores»); la lectura (el piso enfocado o el total del edificio) va en el encabezado de la tarjeta y la leyenda en el pie, en gris como la del mapa. Al pasar por un piso (o con el foco del teclado; ↑/↓ cambia de piso) se abre: los de arriba suben (transición CSS) y se ilumina el tramo del montante por el que le llega la energía (`riserSpan`: desde la acometida si alguno de sus tableros no recibe energía de otro con medidor, y hasta los pisos con los que se conecta por tableros con medidor, según los unifilares). Un clic lo abre en el detalle. **Los tableros con medidor que no se pueden poner en un piso se tratan como un piso más, a la vista**: arriba del gemelo, dentro de su tarjeta, la franja `UnplacedStrip` «Sin piso en los planos · N tableros con medidor» con sus nombres, sus kWh y su % de la sede (solo si hay alguno: en Salaverry no hay; en Sanna San Borja, TFC-BAF). Un clic la abre a la derecha como un piso (`NO_LEVEL_ROW`): la tarjeta de arriba «Sin piso en los planos · Tableros con medidor» con lo que suman y sus tableros con sus puntos, y debajo `UnplacedReasons`: que su consumo suma en el total de la sede y, por cada uno, el motivo y qué falta para ubicarlo (`buildingAbsences` y `absenceText` en `lib/building-feeders.ts`: su nombre no coincide con ninguno de los planos, y dice qué código se buscó con `codeTokens`, «buscamos «TFC-BAF» y no está»; está en los planos sin piso; o usa el mismo tablero de los planos que otro ya mostrado). Si uno de ellos está elegido (desde el detalle o la URL), se abre directo. Abierta, la franja tiene borde lleno; cerrada, punteado. El encabezado de la vista dice «N tableros con medidor, en M pisos y K sin piso en los planos». A la derecha (el gemelo ocupa 2/5 del ancho y el piso 3/5), el piso abierto (`BuildingFloorDetail` en `components/network-building-feeders.tsx`), **en una sola tarjeta y a lo ancho, como la red de una sede**: un solo `NetworkMapDiagram` con el piso arriba en lugar de la sede (`FLOOR_DIAGRAM_LABELS`; su cifra sale de `floorRootView` en `lib/building-feeders.ts`: kWh y % de la sede, o con la capa Costo lo que le toca de los cargos de energía; un clic abre el resumen de la sede) y sus tableros con medidor uno al lado del otro, con los puntos de cada uno debajo: no hay que bajar para ver el siguiente tablero (si no entran, el diagrama se desplaza en horizontal). Al pie de cada columna van solo los tableros con medidor que alimenta en el mismo piso («Alimenta a X», con la prop `columnNotes` del diagrama). No hay listas de tableros sin medidor ni de conexiones con otros pisos. Un piso sin tableros con medidor dice «Este piso no tiene tableros con medidor.». Lo elegido en otro piso no atenúa los tableros de este. El piso abierto es el que se tocó, el de lo que se eligió en él o el de lo elegido en otro lado (el detalle, otra sede, la URL); al cerrar el detalle queda el que se veía; sin nada elegido, el que tiene más tableros con medidor (`defaultFloorId`). Es estado local, ajustado en el render cuando cambia lo elegido (sin efectos), y no va en la URL. Qué se muestra sale de `activeDistribution` y `floorSummaries` (`lib/building-feeders.ts`, solo los pisos de los planos): los tableros que mide la plataforma; entre ellos, cuál alimenta a cuál sale de `measuredFeeder` (el `parent` saltando los sin medidor del medio, `feederOf`). El consumo de un piso es la suma de sus tableros con medidor (como el total de la sede). Quién alimenta a quién sale de `resolveFeeds` (`lib/building-layout.ts`): el `parent` de cada tablero, sin ciclos (corta cada ciclo en el tablero que alimenta a más). Como en la red, sin nada elegido no hay detalle a la derecha (el edificio usa todo el ancho); lo que se elige usa `setSelection`, y el detalle se cierra con la X, con Esc o con un clic en el fondo de un tablero. `?vista=`, `?ubicar=` y `?piso=` siguen en la URL pero no cuentan; `setVista`, `selectInBuilding`, `compareInNetwork` (`use-mapa-filters.ts`) y `resolveBuildingFocus` / `defaultBuildingPanel` / `locateInBuilding` (`lib/building-layout.ts`) quedaron sin uso. El cruce prueba el nombre completo y los códigos que trae adentro (`codeCandidates`: «Tablero General TG-RT» → TG-RT). El detalle de tablero y punto suma la sección «Ubicación» (`BuildingLocationInsight`: piso y, solo entre tableros con medidor, quién lo alimenta y a quién alimenta). Datos en `data/buildings/<edificio>/` (ver su README): son públicos, para producción deben venir del backend |
| Edificio 3D (beta) | `/energia/dashboard/edificio-3d` | Módulo aparte (no está dentro del Mapa de Red, que sigue con su vista Edificio isométrica). Sedes: solo las que tienen edificio cargado (`buildingSedes` + `findBuildingId`; sin ninguna, un aviso con el enlace al Mapa de Red). Sin sidebar (`DashboardShell showSidebar={false}` + `ModulesMenu`). URL (`use-building-3d-filters.ts`): `sede`, `periodo` (+ `desde`/`hasta`), `capa` (Consumo \| `costo`), `tablero` + `punto` / `info=sede` (lo elegido, como en el mapa), `comparar`, `piso` (piso aislado; en el recorrido, donde se camina) y `modo=recorrido` (sin él, órbita). **Barra**: «Módulos», título + «Beta», sede y período (`NetworkMapFilters`), capa (`NetworkLayerSwitch`), «Órbita \| Recorrido» y «Ver en el Mapa de Red» (con la misma sede, período, capa y selección). **Lienzo** (alto de la ventana, fondo punteado del mapa): el 3D (`Building3dStage` → `three/building-3d-view.tsx`, React Three Fiber, `frameloop="demand"`: solo dibuja cuando algo cambia). Arriba a la izquierda, la tarjeta de la sede («N tableros en M pisos · K sin piso»), el buscador de tableros (`PanelSearch`, combobox: nombre o código de los planos; si el tablero está en otro piso que el aislado, aísla el suyo) y «Sin piso en los planos» (`UnplacedPanels`: los tableros con medidor que no se pueden ubicar, con sus kWh y el motivo de `absenceText`; un clic abre su detalle). Arriba a la derecha, la lista de pisos (`FloorRail`: de la azotea al sótano, sigla, kWh y % de la sede o el costo, barra del piso que más consume; elegir uno lo aísla; «Todo el edificio» lo suelta; al pasar por uno se resalta en el 3D; en pantallas angostas se abre con «Pisos»). Abajo, la leyenda y cómo moverse (`Building3dLegend`) y los botones de la cámara (acercar, alejar, girar, «Vista general»). **Escena** (`lib/building-scene.ts`, sin three.js): cada piso con plano es la huella de sus muros (`floorFootprint`: grilla de 1 m, se cierran huecos de fachada, se inunda desde afuera; sin los vacíos marcados con una X ni islas sueltas, salvo en el nivel más bajo) en losas de 0,2 m y sus muros levantados 2,6 m (sin trazos de menos de 30 cm, sin los arcos de las puertas ni las X); los planos se apilan con el `offset` de cada uno en `layout.json`; el piso 1 va a nivel del terreno y los sótanos debajo. Tableros con medidor (`activeDistribution`): gabinete de 0,6 × 1,8 m en su `pos` del plano; sin `pos`, en el borde de su losa y marcado «Posición aproximada» (anillo punteado); sin piso, no van en la escena (van en «Sin piso en los planos»). En Salaverry, sin planos: rectángulos iguales apilados y los tableros de cada piso en una grilla (leyenda: «en esquema»). Alimentadores: solo entre tableros con medidor (`feederOf` de `measuredFeeder`, saltando los sin medidor); suben a la bandeja bajo el techo, bajan o suben por un montante en el lugar del alimentado hasta el piso del que lo alimenta y siguen en x y en z; sin alimentador conocido no hay línea de llegada. **Cómo se ve** (`scene-appearance.ts`, `scene-view.ts`): todos los pisos translúcidos (se ve a través del edificio); cada tablero con un marcador del mismo tamaño en pantalla a cualquier distancia, más celeste cuanto más consume y en rojo el de mayor consumo (las cifras de `buildLayerView`, las mismas del mapa); cada losa más celeste cuanto más consume (como el gemelo, más suave). Al elegir un tablero: su piso resalta, los de arriba se apagan, la ruta de la energía (del primer tablero con medidor de su rama hasta él) va en celeste con pulsos que corren hacia él (sin pulsos si el sistema pide menos movimiento) y lo que alimenta en menta, con rótulos. Un piso aislado se ve macizo, como una maqueta blanca con el plano en la tapa de los muros, con el rótulo de cada tablero; los de arriba no se dibujan y los de abajo apenas. **Órbita** (`OrbitRig`, OrbitControls): arrastrar gira, la rueda acerca; teclado con el lienzo enfocado: flechas giran, + y − acercan, Inicio = vista general; la cámara va (con movimiento suave) hacia lo nuevo que se elige o se aísla y se queda donde está al soltarlo. **Recorrido** (`WalkRig`): a 1,6 m de altura por el piso aislado; W/A/S/D o flechas, Mayúsculas para correr, arrastrar para mirar, RePág/AvPág o los botones para cambiar de piso, joystick en pantallas táctiles; los muros detienen el paso (`walk-collision.ts`: círculo de 28 cm contra los muros, en tramos cortos para no atravesarlos, deslizándose a lo largo de ellos); empieza frente al tablero elegido o al más cercano al centro del piso, con paso libre hasta él (`findViewpoint`), y si está encerrado, lo más cerca posible con espacio. **Clics**: en un tablero = su detalle (el mismo `NetworkMapInspector` del mapa, con «Ubicación» de `Building3dLocation`: piso, posición según el plano o aproximada, quién lo alimenta y en qué piso (o «sin medidor», o el texto del unifilar, o «Desconocido: los unifilares no dicen de dónde se alimenta»), inicio de la rama y a quiénes alimenta); en una losa = resumen de la sede (no en el recorrido: ahí la losa es el piso que se pisa); fuera del edificio = nada elegido. Un clic que se arrastró no elige. Los paneles laterales del detalle (lecturas, curva, eventos, comparar días y comparar puntos, con su bandeja) son los del mapa. **Carga**: el 3D (three.js + React Three Fiber + drei, ~262 KB gzip) va en su propio archivo y se descarga solo al abrir este módulo con WebGL; los planos (`building-plans`, una consulta por edificio) solo aquí. Sin WebGL, si el 3D no carga o si se pierde el contexto, se ve el gemelo isométrico del Mapa de Red (`NetworkBuildingView`) con un aviso. Datos: los mismos hooks y caché del Mapa de Red (`useNetworkMap`, potencia, desbalance y cargos solo con el detalle abierto o la capa Costo) |

> **Note:** `(pending)` modules have no sections yet. They will be filled as they are built via `@Z-MOD`.

## Water (Recurso Agua) Module Sections Registry

> Los clientes pueden tener habilitados los recursos Energía (`is_user_energy_monitoring`) y/o Agua (`is_user_water_monitoring`). El switch de recurso vive en el header (`ResourceSwitcher`); el sidebar renderiza `user.energy_modules` o `user.water_modules` según el recurso activo (`useResource()`, persistido en localStorage `zeia-resource`). Las URLs de módulos del API pueden venir relativas (p.ej. `energia/water/dashboard/panel`) — se normalizan con `normalizeModuleUrl()` (src/features/auth/lib/modules.ts).

| Module | Route | Sections |
|--------|-------|----------|
| Panel Dashboard Agua | `/energia/water/dashboard/panel` | Filter Bar (Sede, Tubería, Rango de fechas), KPI Row (Consumo hoy, Consumo mes, Promedio diario), Distribución de Consumo (Split View: donut `WaterConsumptionPieChart` + `WaterDistributionList`), Lecturas (sub-filtros punto/indicador/días/año-mes + gráfica de barras `WaterReadingsChart`) |
| Análisis por Indicador Agua | `/energia/water/dashboard/home` | Filter Bar (Sede, Tubería, Punto, Indicador, Agrupación Día/Hora, Rango de fechas, Formato de Descarga XLSX/CSV), Botón de descarga de reporte (`water-download-report.ts` → `readings/report`), Gráfica de lecturas (`WaterIndicatorGraph`), Tabla de lecturas paginada (`WaterReadingsTable`) |
| Comparación por Día Agua | `/energia/water/dashboard/comparador` | Filter Bar (Sede, Tubería, Punto, Agrupación Día/Hora, Rango de fechas), Gráfica de comparación (`WaterDayComparisonChart` — línea por fecha + perfil `habitual` solo en modo hora, con toggles por fecha) |
| Consumo Tarifario Agua | `/energia/water/dashboard/tarifario` | Filter Bar (solo sede), Tabs `?tab=` (Mensual = default \| Comparador). Tab Mensual: gráfica + desglose lado a lado (`WaterMonthlyBillingChart` con valores + `S/` encima de cada barra + `WaterMonthlyBillingDetail` con línea de factor `×` en alcantarillado y `Sin tarifa configurada` si `details` es null), `WaterMonthlyBillingHero` abajo (total + delta vs mes anterior + costo/día + ranking + pico). Tab Comparador: `WaterBillingComparison` (Split View por ciclo + banner ahorro), `WaterBillingCycleTable` (factor de descarga + días + ciclo + tuberías vía `water/consumption-cycle/detail`), `WaterBillingDetailTable` (ciclo `is_current` de `water/billing-cycles` + `water/billing-calculate`) |

> **Nota:** La ruta del Análisis por Indicador Agua ya existe aunque el backend aún no lo incluye en `water_modules` (se agregará en el endpoint de login). El tipo de `WaterModule` ya soporta `monitoring_type`. La ruta está pensada para el URL `energia/water/dashboard/home`.

> API functions/tipos de agua viven en `src/features/water/` (`api/README.md` documenta los endpoints).

## Ocupacional Module Sections Registry

> Routes are internal-prefixed `/ambiental/*` (frontend) but the backend API uses the `ocupacional` namespace. Feature folder is `src/features/ambiental/`; API functions and types keep the `Ocupacional` prefix to reflect the backend naming.

| Module | Route | Sections |
|--------|-------|----------|
| Rooms | `/ambiental/dashboard/rooms` | Filter Bar (Sede), Rooms Grid + Pagination |
| Monitoreo | `/ambiental/dashboard/monitoreo` | Filter Bar (Indicador), Chart Section (Line Chart + Thresholds) |
| Análisis | `/ambiental/dashboard/analisis` | KPI Row (Sedes, Salas, Salas Activas), Module Grid (Indicadores, Picos Históricos, Estadísticas) |
| Análisis → Indicadores | `/ambiental/dashboard/analisis/indicadores` | Filter Bar, Thresholds Sidebar, Readings Table |
| Análisis → Picos Históricos | `/ambiental/dashboard/analisis/picoshistoricos` | Filter Bar, Picos Grid |
| Análisis → Estadísticas | `/ambiental/dashboard/analisis/estadisticas` | Filter Bar, Estadísticas Chart |
| Alertas | `/ambiental/dashboard/alertas` | Filter Bar (Sala + Indicador + DateRange), Alerts Table (Fecha, Hora, Valor, Unidad, Estado) |

> **Note:** Ocupacional modules render inside `OcupacionalShell` (header + sidebar). The sidebar is hardcoded from `src/features/ambiental/modules.ts` (Rooms, Monitoreo, Análisis con sub-items, Alertas). Auth state lives in `zeia-ocupacional-auth` localStorage key; API client is `src/lib/ocupacional-api-client.ts`. Login lives at `/ambiental/login` (separate from `/energia/login`).

---

## Section Taxonomy (Dashboard UI)

| Section Name | Description | Typical Content |
|--------------|-------------|-----------------|
| **Filter Bar** | Horizontal controls row | Selects, date pickers, toggles |
| **KPI Row** | Horizontal row of metric cards | 2–6 cards with value + label |
| **Chart Section** | Visualization container | Pie, bar, line, area charts |
| **Data List** | Read-only list of items | Rows with labels, values, percentages |
| **Data Table** | Structured table with headers | Sortable columns, pagination |
| **Split View** | Two-column layout inside a card | Chart + List, or two charts |
| **Summary Card** | Large card with context | Descriptions, alerts, summaries |
| **Timeline** | Chronological event list | Logs, readings, notifications |

---

## Component Conventions

### Button Variants
```tsx
<Button variant="default">Primary</Button>
<Button variant="outline">Outline</Button>
<Button variant="ghost">Ghost</Button>
<Button variant="destructive">Danger</Button>
<Button variant="link">Link</Button>
```

### Conditional Classes
Always use `cn()` from `@/lib/utils`:
```tsx
className={cn(
  'base-classes',
  conditional && 'conditional-classes',
  className
)}
```

### Imports
- Use `@/` alias for all `src/` imports
- UI components: `@/components/ui/*`
- Features: `@/features/*/components/*`
- Hooks: `@/hooks/*`
- Utils: `@/lib/*`

---

## Scripts

```bash
pnpm dev      # Start development server
pnpm build    # Production build (tsc + vite)
pnpm test     # Run all tests (Vitest, single pass)
pnpm preview  # Preview production build
pnpm lint     # Run ESLint
```

---

## Testing Strategy

### Philosophy
- **Test real behavior**: Tests must exercise the actual code paths the user will hit
- **NO real API calls**: Tests must NEVER hit real endpoints. Always ask the user for the JSON response and mock at the `apiFetch`/`apiOcupacionalFetch` level with `vi.fn()`
- **No API mocking (MSW)**: This project intentionally does NOT use Mock Service Worker. Mock `fetch`/`vi.fn()` at the unit level only
- **localStorage is mocked globally**: All tests get a fresh `localStorage` mock automatically via `src/test/setup.ts`

### Test Configuration

**File**: `vitest.config.ts`
```typescript
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: 5000,  // 5s default — no real API calls
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
```

**Setup file**: `src/test/setup.ts`
- Auto-imports `@testing-library/jest-dom` matchers
- Provides a fully mocked `localStorage` that is **cleared before each test**
- No need to mock `localStorage` manually in individual test files

### Test File Location & Naming

| Target | Test file location | Naming |
|--------|-------------------|--------|
| Hook (`use-auth.ts`) | Same directory | `use-auth.test.tsx` |
| API function (`request-token.ts`) | Same directory | `request-token.test.ts` |
| Route/Component (`login.tsx`) | Same directory | `login.test.tsx` |

**Rule**: Place the test file in the **same directory** as the file being tested. Do not create a separate `tests/` folder at the root.

**Exception for route files**: If the test lives inside `src/routes/`, prefix the filename with `-` so TanStack Router ignores it (e.g. `-login.test.tsx` instead of `login.test.tsx`).

### Testing Patterns by Layer

#### 1. Hooks (Unit)
Use `renderHook` from `@testing-library/react`. Always wrap in a minimal JSX wrapper if the hook depends on context/providers.

```tsx
import { renderHook, act } from '@testing-library/react'
import { useAuth } from './use-auth'

describe('useAuth', () => {
  it('reads existing auth from localStorage on mount', () => {
    localStorage.setItem('zeia-auth', JSON.stringify({ token: 'abc', user: { ... } }))
    const { result } = renderHook(() => useAuth())
    expect(result.current.isAuthenticated).toBe(true)
  })
})
```

**Key rule**: `localStorage` is pre-mocked. Just call `localStorage.setItem()` / `localStorage.clear()` directly.

#### 2. API Functions (Unit with `vi.fn()` mocks)
Mock `fetch` or the internal `apiFetch` helper with `vi.fn()` to test URL construction, headers, error handling, and response parsing without hitting the real network.

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchHeadquarters } from './headquarters'
import * as apiClient from '@/lib/api-client'

describe('fetchHeadquarters', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('calls apiFetch with correct path', async () => {
    const apiFetchSpy = vi.spyOn(apiClient, 'apiFetch').mockResolvedValue({
      count: 1,
      results: [],
    })

    await fetchHeadquarters()

    expect(apiFetchSpy).toHaveBeenCalledWith('/user/headquarters/')
  })
})
```

**Key rules**:
- Mock at the `apiFetch` level (not global `fetch`) to test the function's contract
- For real endpoint verification, use curl or a one-off script, not unit tests
- Assert on the exact path and query params built by the function

#### 3. Dashboard Filters Hook (Integration)
Test with `renderHook` wrapped in `QueryClientProvider`. Mock `@tanstack/react-router` and the API module.

```tsx
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useDashboardFilters } from './use-dashboard-filters'

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({ sede: '67', panel: '39' }),
}))

vi.mock('../api/headquarters', () => ({
  fetchHeadquarters: vi.fn().mockResolvedValue({
    count: 1,
    results: [{ id: 67, name: 'Salaverry', is_active: true, electrical_panels: [...] }],
  }),
}))

describe('useDashboardFilters', () => {
  it('auto-selects first active headquarter and panel on mount', async () => {
    const { result } = renderHook(() => useDashboardFilters(), {
      wrapper: createQueryClientWrapper(),
    })

    await waitFor(() => {
      expect(result.current.sedeId).toBe(67)
      expect(result.current.panelId).toBe(39)
    })
  })
})
```

**Key rules**:
- Mock router search params to simulate URL state
- Mock API modules (not global fetch) to control data
- Use `waitFor` for async assertions after effects run

#### 4. API Client (Unit)
Test the base `apiFetch` helper: token reading, header construction, error handling.

```ts
import { apiFetch } from '@/lib/api-client'

describe('apiFetch', () => {
  it('includes Authorization header with token from localStorage', async () => {
    localStorage.setItem('zeia-auth', JSON.stringify({ token: 'my-token' }))
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: true }), { status: 200 })
    )

    await apiFetch('/test')

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/test'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'Authorization': 'Token my-token',
        }),
      })
    )
  })
})
```

#### 5. Components / Routes (UI + Integration)
Render with real TanStack Query `QueryClientProvider`. Do NOT mock the router unless absolutely necessary.

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LoginPage } from './login'

function renderWithProviders(ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  )
}

describe('LoginPage', () => {
  it('muestra error al enviar credenciales inválidas', async () => {
    const user = userEvent.setup()
    renderWithProviders(<LoginPage />)

    await user.type(screen.getByPlaceholderText(/usuario@zeia.com.pe/i), 'fake@email.com')
    await user.type(screen.getByPlaceholderText(/••••••••/i), 'wrongpass')
    await user.click(screen.getByRole('button', { name: /iniciar sesión/i }))

    await waitFor(() => {
      expect(screen.getByText('Error al iniciar sesión. Verifique sus credenciales.')).toBeInTheDocument()
    })
  })
})
```

**Key rules**:
- Use `userEvent.setup()` for all interactions (more realistic than `fireEvent`)
- Use `waitFor` when asserting on async UI changes (mutations, API responses)
- Mock `@tanstack/react-router` only at the `vi.mock()` level if the component calls `useRouter()`

### Running Tests

```bash
# Run all tests once (CI mode)
pnpm test --run

# Run tests in watch mode (dev)
pnpm test

# Run a single file
pnpm test --run src/features/auth/hooks/use-auth.test.tsx

# Run with coverage
pnpm test --run --coverage
```

---

## Codebase Rules & Conventions for Future Agents

### 1. NEVER use `useEffect` to sync React state to React state

**Problem:** Calling `setState` inside `useEffect` causes cascading renders and is flagged by ESLint (`react-hooks/set-state-in-effect`).

**Rule:** If you need to derive state from props or URL params, compute it **during render** (use `useMemo` for expensive computations) or use a **reducer pattern** (e.g. `useReducer`, TanStack Store, Zustand). Never use `useEffect` + `setState` to "sync" one piece of state to another.

**Bad (DO NOT DO THIS):**
```tsx
const [x, setX] = useState(props.initialX)

// ❌ ESLint error: setState in effect
useEffect(() => {
  setX(props.initialX)
}, [props.initialX])
```

**Good:**
```tsx
// ✅ Compute directly during render
const x = props.initialX ?? defaultValue

// ✅ Or use useMemo for derived state
const derived = useMemo(() => computeFrom(props), [props])

// ✅ If complex, useReducer + dispatch from event handlers
const [state, dispatch] = useReducer(reducer, initialState)
```

**Exception:** The existing `use-dashboard-filters.ts` intentionally uses `setState` in `useEffect` for URL → state synchronization because TanStack Router search params are external to React. This is the ONLY valid use case. **Do not copy this pattern for new code.**

### 2. TanStack Router file-based routes: Do NOT export non-component code from route files

**Rule:** Every file in `src/routes/` must export ONLY `Route` (from `createFileRoute`) and its component. Exporting extra functions, constants, or hooks triggers `react-refresh/only-export-components` warning.

**Solution:** If a route needs helper functions, place them in a separate file in `src/features/` or `src/lib/`.

**Bad:**
```tsx
// src/routes/energia/dashboard/panel.tsx
export const Route = createFileRoute('/energia/dashboard/panel')({...})

export function PanelPage() { ... }

export function formatDateISO(date: Date) { ... }  // ❌ Extra export
```

**Good:**
```tsx
// src/routes/energia/dashboard/panel.tsx
import { formatDateISO } from '@/lib/date-utils'  // ✅ Imported from lib

export const Route = createFileRoute('/energia/dashboard/panel')({...})

function PanelPage() { ... }
```

### 3. Dashboard Filters: Shared state lives in URL params, NOT in React state

**Rule:** The dashboard filters (sede, panel, dates) are **shared across components** (`filters.tsx` renders controls, `panel.tsx` reads values). The single source of truth is **TanStack Router URL search params**. Both components read from the URL via `useSearch()`.

**Never do this:**
```tsx
// ❌ BAD: Two separate useState hooks
// In filters.tsx:
const [sede, setSede] = useState(67)

// In panel.tsx:
const [sede, setSede] = useState(67)  // Diverges from filters.tsx!
```

**Do this instead:**
```tsx
// ✅ GOOD: Both read from the same URL params
const search = useSearch({ from: '/energia/dashboard/panel' })
const sedeId = typeof search.sede === 'string' ? Number(search.sede) : null
```

### 4. API client: Always read token from localStorage via `apiFetch()`

**Rule:** Never hardcode tokens or access `localStorage` directly in feature code. Use `apiFetch<T>(path)` from `src/lib/api-client.ts` which handles auth automatically.

```ts
import { apiFetch } from '@/lib/api-client'

export function fetchMyData() {
  return apiFetch<MyResponseType>('/my-endpoint/')
}
```

### 5. TanStack Query: Cache keys must include ALL variables

**Rule:** `queryKey` arrays must include every parameter that affects the data. Otherwise stale data is shown.

```ts
// ✅ Correct: includes sede, panel, and dates
const { data } = useQuery({
  queryKey: ['consumption', sedeId, panelId, dateAfterStr, dateBeforeStr],
  queryFn: () => fetchConsumption(sedeId, panelId, dateAfterStr, dateBeforeStr),
  enabled: isReady,
})

// ❌ Wrong: missing date params → stale data when dates change
queryKey: ['consumption', sedeId, panelId]
```

### 6. Custom UI components: Do NOT use empty object interfaces

**Rule:** ESLint (`@typescript-eslint/no-empty-object-type`) flags interfaces that just extend another type with no additions. Use `type` instead.

```ts
// ❌ ESLint error
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

// ✅ Correct
export type InputProps = React.InputHTMLAttributes<HTMLInputElement>
```

### 7. Build, Lint, Test: Must pass before finishing

**Rule:** Every change MUST pass these three commands before considering done:

```bash
pnpm build   # TypeScript + Vite build — must be clean
pnpm lint    # ESLint — 0 errors, 0 warnings
pnpm test --run  # All tests must pass
```

**If ESLint reports errors, fix them.** Do not disable rules blindly. Only disable rules at `eslint.config.js` level if the entire team agrees on the exception (e.g. `react-hooks/set-state-in-effect` for the URL sync pattern).

### 8. No Mock Service Worker (MSW)

**Rule:** This project does NOT use MSW. Tests either:
- Hit real endpoints (for integration tests with real auth tokens)
- Mock `vi.fn()` at the `apiFetch` level (for unit tests testing URL construction, headers, error handling)

### 9. Test files: Same directory, prefixed with `-` for routes

| Target | Location | Naming |
|--------|----------|--------|
| Any file in `src/` except routes | Same directory | `filename.test.ts` or `filename.test.tsx` |
| Route files in `src/routes/` | Same directory | `-filename.test.tsx` (prefix with `-`) |

**Why?** TanStack Router auto-generates routes from files in `src/routes/`. A file named `login.test.tsx` would be registered as a route. Prefixing with `-` makes TanStack Router ignore it.

### 10. SVG Icons from API: Remove fill, force stroke currentColor

**Rule:** Icons from the backend (`user.energy_modules[].icon`) are base64 SVGs. When rendering via `dangerouslySetInnerHTML`, always:
1. Strip any `fill="..."` attributes → replace with `fill="none"`
2. Force `stroke="currentColor"` so the icon inherits the text color

```tsx
<span
  dangerouslySetInnerHTML={{
    __html: svgContent
      .replace(/fill="[^"]*"/g, 'fill="none"')
      .replace(/stroke="[^"]*"/g, 'stroke="currentColor"'),
  }}
/>
```

### 11. Data Display Conventions: Dates, Units, and Status Labels

**Rule:** All user-facing data rendered from the backend MUST be formatted for human readability in Spanish. Never show raw backend values (uppercase slugs, ISO dates, raw units) directly in the UI.

#### Date Formatting
Use the helpers in `src/lib/date-utils.ts`:

| Context | Format | Helper | Example |
|---------|--------|--------|---------|
| **Tables, legends, labels, cards** | Long with weekday | `formatDateReadable(dateStr)` | `Viernes 4 de junio` |
| **Chart X-axis, chart tooltips** | Short without weekday | `formatDateShort(dateStr)` | `4 de junio` |

```tsx
import { formatDateReadable, formatDateShort } from '@/lib/date-utils'

// In a table cell
<td>{formatDateReadable(alert.date)}</td>

// In a chart tooltip or axis label
<span>{formatDateShort(reading.date)}</span>
```

#### Unit Formatting
Units from the backend are uppercase slugs (e.g., `PPM`, `CELSIUS`, `PERCENT`). Always map them to their human-readable symbols:

| Backend | Display |
|---------|---------|
| `PPM` | `ppm` |
| `CELSIUS` | `°C` |
| `PERCENT` / `PERCENTAGE` | `%` |
| `MG_M3` | `mg/m³` |
| `UG_M3` | `μg/m³` |
| `HPA` | `hPa` |
| `LUX` | `lux` |
| `DB` | `dB` |
| `W_M2` | `W/m²` |
| `KWH` | `kWh` |
| `M_S` | `m/s` |
| `KMH` | `km/h` |

Always use a local mapping object (e.g., `UNIT_LABELS`) in the component and a `formatUnit()` helper. Never call `.toLowerCase()` blindly on unit slugs.

```tsx
const UNIT_LABELS: Record<string, string> = {
  PPM: 'ppm',
  CELSIUS: '°C',
  PERCENT: '%',
  // ... etc
}

function formatUnit(unit: string): string {
  return UNIT_LABELS[unit.toUpperCase()] ?? unit.toLowerCase()
}
```

#### Status / Level Label Mapping
Backend sends uppercase slugs for status/level. Always map them to readable Spanish:

| Backend | Display |
|---------|---------|
| `GOOD` | `Bueno` |
| `UNHEALTHY` | `No saludable` |
| `DANGEROUS` | `Peligroso` |
| `MODERATE` | `Moderado` |
| `HUMIDITY_MAX` | `Humedad máxima` |
| `TEMP_MAX` | `Temperatura máxima` |
| `TEMP_MIN` | `Temperatura mínima` |
| `CO2_MAX` | `CO₂ máximo` |
| `OFFLINE` | `Desconectado` |
| `DISABLED` | `Deshabilitado` |

Always use a `LEVEL_STYLES` or `STATUS_LABELS` mapping object in the component. Never display raw slugs.

---

## Regenerating Routes

If you add/modify/delete route files, regenerate the route tree:

```bash
pnpx @tanstack/router-cli generate
```

This updates `src/routeTree.gen.ts` automatically.

---

## Important Notes for Future Agents

1. **NEVER** manually edit `src/routeTree.gen.ts` — it is auto-generated
2. **This is a SPA** — no SSR, no server functions, no `@tanstack/react-start`
3. **Routes must use `/energia/` prefix** — matches the API response URLs
4. **Sidebar is dynamic** — driven by `user.energy_modules` from login response, plus the static "Mapa de Red" link for energy and "Dashboard general" for users who have it (`hasGeneralDashboard`, see section 6)
5. **Use the skills** — Check `.agents/skills/` before implementing UI/routing/data fetching
6. **Dark mode** — Toggle adds/removes `dark` class on `<html>`, CSS variables handle the rest
7. **Authentication** — Check `localStorage.getItem('zeia-auth')` for session state
8. **Build must pass** — Always run `pnpm build` before finishing

---

## Skill Loading Checklist

Before implementing, verify:
- [ ] UI work? → Read `frontend-design` skill
- [ ] Routing? → Read `tanstack-router-best-practices` skill
- [ ] Data fetching? → Read `tanstack-query-best-practices` skill
- [ ] New capability? → Use `find-skills` to search
