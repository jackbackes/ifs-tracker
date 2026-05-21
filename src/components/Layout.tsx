import { NavLink } from 'react-router-dom'
import { Home, Users, Activity, BarChart3, Layers, Settings as Cog } from 'lucide-react'
import type { ReactNode } from 'react'

const NAV = [
  { to: '/', label: 'Dashboard', icon: Home, end: true },
  { to: '/parts', label: 'Parts', icon: Users },
  { to: '/checkin', label: 'Check-in', icon: Activity },
  { to: '/insights', label: 'Insights', icon: BarChart3 },
  { to: '/streams', label: 'Streams', icon: Layers },
  { to: '/settings', label: 'Settings', icon: Cog },
]

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex">
      <aside className="w-56 border-r border-stone-200 bg-white flex-shrink-0 flex flex-col">
        <div className="px-4 py-5 border-b border-stone-200">
          <div className="font-serif text-lg leading-tight">IFS Tracker</div>
          <div className="text-xs text-stone-500 mt-0.5">Patient-directed parts work</div>
        </div>
        <nav className="flex-1 p-2 space-y-0.5">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-2 rounded-md text-sm ${
                  isActive ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 text-[10px] text-stone-400 border-t border-stone-200 leading-tight">
          All data stays on this device. This tool is for personal reflection — not a substitute for therapy or diagnosis.
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  )
}
