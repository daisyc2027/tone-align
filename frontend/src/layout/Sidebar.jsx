import { NavLink } from 'react-router-dom'
import {
  Headphones,
  Brain,
  BarChart2,
  User,
  Bluetooth,
  Waves,
  ChevronRight,
} from 'lucide-react'
import clsx from 'clsx'
import { useUserProfile } from '../context/UserProfileContext.jsx'

const NAV_ITEMS = [
  { to: '/relief',   label: 'Passive Relief', icon: Headphones },
  { to: '/training', label: 'Training',        icon: Brain },
  { to: '/summary',  label: 'Session Summary',icon: BarChart2 },
  { to: '/profile',  label: 'Profile & Settings', icon: User },
  { to: '/device',   label: 'Device Pairing', icon: Bluetooth },
]

export default function Sidebar() {
  const { profile } = useUserProfile()
  const initials = (profile.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  const freqLabel = profile.tinnitusFrequencyHz ? `${(profile.tinnitusFrequencyHz / 1000).toFixed(0)} kHz tinnitus` : ''

  return (
    <aside className="w-64 shrink-0 bg-surface-800 border-r border-surface-600 flex flex-col min-h-screen">
      {/* Logo */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-surface-600">
        <div className="w-9 h-9 rounded-xl bg-brand-500 flex items-center justify-center shrink-0">
          <Waves className="w-5 h-5 text-white" />
        </div>
        <div>
          <p className="font-bold text-white text-sm leading-tight">ToneAlign</p>
          <p className="text-xs text-gray-500 leading-tight">Tinnitus Relief</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-3 space-y-0.5">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/relief' || to === '/summary' || to === '/profile' || to === '/device'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand-500/20 text-brand-300'
                  : 'text-gray-400 hover:text-white hover:bg-surface-700',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="w-4.5 h-4.5 shrink-0" />
                <span className="flex-1">{label}</span>
                {isActive && <ChevronRight className="w-3.5 h-3.5 text-brand-400" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* User chip */}
      <div className="px-4 py-4 border-t border-surface-600">
        <NavLink
          to="/profile"
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-surface-700 transition-colors"
        >
          <div className="w-8 h-8 rounded-full bg-brand-500 flex items-center justify-center text-xs font-bold text-white">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{profile.name || 'User'}</p>
            <p className="text-xs text-gray-500 truncate">{freqLabel}</p>
          </div>
        </NavLink>
      </div>
    </aside>
  )
}
