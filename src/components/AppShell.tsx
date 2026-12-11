import type { ReactNode } from 'react'
import { Briefcase, LogOut, MapPin, Mic, Target, UserCircle2, Users } from 'lucide-react'
import type { AppTab, Perfil } from '../types/database'

interface AppShellProps {
  perfil: Perfil
  activeTab: AppTab
  onSelectTab: (tab: AppTab) => void
  visitasHoy: number
  metaDiariaTotal: number
  onOpenProfile: () => void
  onSignOut: () => void
  children: ReactNode
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof MapPin }[] = [
  { id: 'voz', label: 'Visita', icon: Mic },
  { id: 'ruta', label: 'Ruta', icon: MapPin },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'metas', label: 'Metas', icon: Target },
  { id: 'maleta', label: 'Muestras', icon: Briefcase },
]

export function AppShell({
  perfil,
  activeTab,
  onSelectTab,
  visitasHoy,
  metaDiariaTotal,
  onOpenProfile,
  onSignOut,
  children,
}: AppShellProps) {
  const initials = perfil.nombre_completo
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Header superior */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.webp"
            alt="Voicepharma CRM"
            className="h-9 w-9 rounded-xl object-cover border border-slate-200 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 truncate">
                {perfil.nombre_completo}
              </span>
              {perfil.codigo && (
                <span className="hidden sm:inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-slate-700">
                  {perfil.codigo}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {perfil.zona ?? 'Zona sin asignar'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700 font-mono tabular-nums">
            <span>
              {visitasHoy}/{metaDiariaTotal}
            </span>
            <span className="hidden sm:inline font-sans font-medium">visitas hoy</span>
          </div>

          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 p-1 pr-2.5 transition-colors cursor-pointer"
            title="Editar perfil y punto de inicio"
          >
            <span className="h-7 w-7 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center">
              {initials || <UserCircle2 className="h-4 w-4" />}
            </span>
            <span className="hidden md:inline text-xs font-medium text-slate-700">Perfil</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Desktop/Tablet IconRail lateral izquierdo */}
        <aside className="hidden md:flex w-20 shrink-0 flex-col items-center justify-between bg-white border-r border-slate-200 py-4">
          <nav className="flex flex-col gap-2 w-full px-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2.5 px-1 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>

          <button
            type="button"
            onClick={onOpenProfile}
            className="flex flex-col items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
            title="Perfil"
          >
            <UserCircle2 className="h-5 w-5" />
            <span>Perfil</span>
          </button>
        </aside>

        {/* Área principal */}
        <main className="flex-1 min-w-0 pb-16 md:pb-0">{children}</main>
      </div>

      {/* Móvil (< md): Barra de navegación inferior fija (h-14) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-slate-200 grid grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.25]' : ''}`} />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
