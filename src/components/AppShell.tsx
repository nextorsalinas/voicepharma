import { useRef, useState, type ReactNode } from 'react'
import {
  BriefcaseMedical,
  ChevronLeft,
  ChevronRight,
  LogOut,
  MapPin,
  Mic,
  Target,
  UserCircle2,
  Users,
} from 'lucide-react'
import type { AppTab, Perfil } from '../types/database'

interface AppShellProps {
  perfil: Perfil
  activeTab: AppTab
  onSelectTab: (tab: AppTab) => void
  visitasHoy: number
  metaDiariaTotal: number
  lowStockCount: number
  onOpenProfile: () => void
  onOpenEvals: () => void
  onSignOut: () => void
  children: ReactNode
}

interface NavItem {
  id: AppTab
  label: string
  shortLabel: string
  icon: typeof MapPin
}

const NAV_ITEMS: NavItem[] = [
  { id: 'ruta', label: 'Zona planeada', shortLabel: 'Ruta', icon: MapPin },
  { id: 'voz', label: 'Registrar Visita', shortLabel: 'Visita', icon: Mic },
  { id: 'clientes', label: 'Clientes', shortLabel: 'Clientes', icon: Users },
  { id: 'metas', label: 'Metas', shortLabel: 'Metas', icon: Target },
  { id: 'maleta', label: 'Muestras Visitas', shortLabel: 'Muestras', icon: BriefcaseMedical },
]

function formatNameWithFirstSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= 2) return parts.join(' ')
  const particles = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
  let end = parts.length - 1
  while (end > 2 && particles.has(parts[end - 1].toLowerCase())) {
    end -= 1
  }
  return parts.slice(0, end).join(' ')
}

export function AppShell({
  perfil,
  activeTab,
  onSelectTab,
  visitasHoy,
  metaDiariaTotal,
  lowStockCount,
  onOpenProfile,
  onOpenEvals,
  onSignOut,
  children,
}: AppShellProps) {
  const [expanded, setExpanded] = useState(false)
  const tapCountRef = useRef(0)
  const tapTimerRef = useRef<number | null>(null)

  // 3 toques rápidos sobre la marca abren el panel oculto de Evals
  function handleBrandTap() {
    tapCountRef.current += 1
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current)
    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0
      onOpenEvals()
      return
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0
    }, 1200)
  }

  const displayName = formatNameWithFirstSurname(perfil.nombre_completo)

  function renderRailButton(item: NavItem) {
    const Icon = item.icon
    const isActive = activeTab === item.id
    const badgeText =
      item.id === 'maleta' && lowStockCount > 0
        ? String(lowStockCount)
        : item.id === 'ruta'
          ? `${visitasHoy}/${metaDiariaTotal}`
          : null

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        title={item.label}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`group relative flex items-center rounded-xl transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
          expanded
            ? 'h-11 px-3.5 gap-3 justify-start'
            : 'h-14 w-14 mx-auto flex-col justify-center gap-1'
        } ${
          isActive
            ? 'bg-emerald-50 text-[#00875A] ring-1 ring-inset ring-emerald-200/90'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Icon className="w-5 h-5 shrink-0" strokeWidth={isActive ? 2.25 : 1.9} />
        {expanded ? (
          <span
            className={`text-[13px] whitespace-nowrap truncate flex-1 text-left ${
              isActive ? 'font-semibold' : 'font-medium'
            }`}
          >
            {item.label}
          </span>
        ) : (
          <span
            className={`text-[10px] leading-none tracking-tight whitespace-nowrap ${
              isActive ? 'font-semibold' : 'font-medium'
            }`}
          >
            {item.shortLabel}
          </span>
        )}

        {expanded && badgeText && (
          <span
            className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
              item.id === 'maleta'
                ? 'bg-amber-100 text-amber-800 font-semibold'
                : isActive
                  ? 'bg-emerald-100 text-emerald-800 font-semibold'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            {badgeText}
          </span>
        )}

        {!expanded && item.id === 'maleta' && lowStockCount > 0 && (
          <span
            aria-label={`${lowStockCount} productos con stock bajo`}
            className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white ring-2 ring-white font-mono text-[10px] font-bold leading-4 text-center tabular-nums"
          >
            {lowStockCount}
          </span>
        )}

        {!expanded && (
          <span className="pointer-events-none hidden md:block absolute left-full ml-2.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-xs font-medium text-white whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 shadow-lg z-50">
            {item.label}
          </span>
        )}
      </button>
    )
  }

  function renderBottomButton(item: NavItem) {
    const Icon = item.icon
    const isActive = activeTab === item.id
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        aria-label={item.shortLabel}
        aria-current={isActive ? 'page' : undefined}
        className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
          isActive ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
        }`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-emerald-600"
          />
        )}
        <span className="relative flex items-center justify-center">
          <Icon className="w-[21px] h-[21px]" strokeWidth={isActive ? 2.3 : 1.85} />
          {item.id === 'maleta' && lowStockCount > 0 && (
            <span
              aria-label={`${lowStockCount} productos con stock bajo`}
              className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white ring-2 ring-white font-mono text-[10px] font-bold leading-4 text-center tabular-nums"
            >
              {lowStockCount}
            </span>
          )}
        </span>
        <span
          className={`text-[10px] leading-none tracking-tight whitespace-nowrap ${
            isActive ? 'font-bold text-emerald-700' : 'font-medium'
          }`}
        >
          {item.shortLabel}
        </span>
      </button>
    )
  }

  return (
    <div className="h-dvh bg-slate-50 text-slate-900 flex overflow-hidden">
      {/* Escritorio/Tablet: IconRail lateral expandible */}
      <aside
        aria-label="Navegación principal"
        className={`hidden md:flex shrink-0 bg-white text-slate-600 flex-col justify-between border-r border-slate-200 select-none transition-[width] duration-200 ease-out z-30 ${
          expanded ? 'w-56' : 'w-[72px]'
        }`}
      >
        <div className="flex flex-col">
          <div className="h-14 flex items-center justify-center px-2 border-b border-slate-200">
            <button
              type="button"
              onClick={handleBrandTap}
              aria-label="VoicePharma"
              className={`flex items-center gap-2.5 overflow-hidden rounded-lg hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                expanded ? 'w-full px-1.5 py-1' : 'justify-center p-0.5'
              }`}
            >
              <div className="w-9 h-9 rounded-lg overflow-hidden flex items-center justify-center shrink-0 bg-white">
                <img
                  src="/vp-mark.jpg"
                  alt="VoicePharma"
                  className="w-full h-full object-contain scale-[1.35] mix-blend-multiply select-none pointer-events-none"
                />
              </div>
              {expanded && (
                <span className="font-display font-bold text-sm text-slate-900 tracking-tight whitespace-nowrap truncate">
                  VoicePharma
                </span>
              )}
            </button>
          </div>

          <nav className="flex flex-col gap-2.5 px-2 py-4">{NAV_ITEMS.map(renderRailButton)}</nav>
        </div>

        <div className="p-1.5 pb-3 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Contraer barra lateral' : 'Expandir barra lateral'}
            title={expanded ? 'Contraer menú' : 'Expandir menú'}
            className={`flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              expanded ? 'w-full h-11 px-3 gap-2 justify-start' : 'w-11 h-11 mx-auto'
            }`}
          >
            {expanded ? (
              <>
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span className="text-xs font-medium whitespace-nowrap">Contraer</span>
              </>
            ) : (
              <ChevronRight className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Encabezado superior */}
        <header className="h-[52px] md:h-14 shrink-0 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 z-20">
          <div className="min-w-0 flex items-center gap-1">
            {/* Marca compacta en móvil (también abre Evals con 3 toques) */}
            <button
              type="button"
              onClick={handleBrandTap}
              aria-label="VoicePharma"
              className="md:hidden w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center shrink-0 bg-white cursor-pointer"
            >
              <img
                src="/vp-mark.jpg"
                alt=""
                className="w-full h-full object-contain scale-[1.35] mix-blend-multiply select-none pointer-events-none"
              />
            </button>
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Editar perfil del representante"
              title="Ver o editar mi perfil e inicio de ruta"
              className="min-w-0 flex items-center gap-2 text-left px-1.5 py-1 rounded-xl hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <span className="hidden sm:flex w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 items-center justify-center shrink-0">
                <UserCircle2 className="w-[18px] h-[18px]" />
              </span>
              <div className="min-w-0">
                <div className="font-display font-bold text-sm sm:text-[15px] text-slate-900 leading-tight truncate">
                  {displayName}
                </div>
                <div className="text-[11px] font-medium text-slate-500 leading-tight truncate">
                  {perfil.zona ?? 'Zona sin asignar'}
                  {perfil.codigo && (
                    <span className="hidden sm:inline font-mono text-slate-400"> · {perfil.codigo}</span>
                  )}
                </div>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              title="Visitas realizadas hoy"
              className="md:hidden inline-flex items-center rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 font-mono tabular-nums"
            >
              {visitasHoy}/{metaDiariaTotal}
            </span>
            <button
              type="button"
              onClick={() => onSelectTab('voz')}
              aria-label="Ir a Registrar Visita"
              className="h-9 w-[120px] sm:w-[140px] rounded-xl overflow-hidden flex items-center justify-center hover:bg-slate-50 transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 shrink-0"
            >
              <img
                src="/logo.webp"
                alt="VoicePharma"
                className="w-[122%] max-w-none h-auto object-contain mix-blend-multiply select-none pointer-events-none"
              />
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Cerrar sesión o cambiar representante"
              title="Cerrar sesión / Cambiar representante"
              className="w-9 h-9 rounded-xl border border-slate-200/80 text-slate-500 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center transition-colors active:scale-95 cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Área principal */}
        <main className="flex-1 min-h-0 min-w-0 overflow-y-auto">{children}</main>

        {/* Móvil: barra inferior fija de 5 pestañas */}
        <nav
          aria-label="Navegación móvil"
          className="md:hidden shrink-0 bg-white/95 backdrop-blur-md border-t border-slate-200 z-30 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-[60px] px-1">{NAV_ITEMS.map(renderBottomButton)}</div>
        </nav>
      </div>
    </div>
  )
}
